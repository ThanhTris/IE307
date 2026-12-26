import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { router, type Href } from 'expo-router';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from '../shared/ui/forms/ScaledText';
import * as SecureStore from 'expo-secure-store';
import { createAuthenticatedApiClient, createSecureSessionStorage, type AccountService } from '../data/auth';
import type { SessionIssue, SessionSnapshot, SessionStatus } from '../features/rooms/services/sessionState';
import type { ApiError, SessionUser } from '../data/api/contracts';
import { getDurableOutbox } from '../data/local/outbox';
import { createAccountDeletion, type AccountDeletion } from '../features/account/services/accountDeletion';
import { clearPrivateHistoryCache } from '../features/history/services/historyRepository';
import { clearVoteSession } from '../features/voting/services/voteSessionState';
import { createNativePushService, forgetConfirmedRegistrations } from '../features/inbox/services/nativePush';
import { clearPushRegistrationSecrets, getActivePushDriver, getPushDeviceId } from '../features/inbox/services/expoPushDriver';
import { createActiveRoomReader } from '../features/rooms/services/activeRoom';
import { forgetPendingRoom } from '../features/rooms/services/pendingRoom';
import { createRoomSubscription } from '../features/rooms/services/roomRealtime';
import { RoomUpdatesContext } from '../features/rooms/hooks/useRoomUpdates';
import {
  LiveRoomRepository,
  createDurableRequestId,
  type RoomRepository,
} from '../features/rooms/services/roomRepository';

export interface RoomRepositoryContextValue {
  repository: RoomRepository;
  account?: AccountService;
  accountDeletion?: AccountDeletion;
  status: SessionStatus;
  issue: SessionIssue;
  user: SessionUser | null;
  lastKnownGuest?: boolean;
  /** Always 'real': the app has no mock mode. Kept so callers can assert the live path. */
  mode: 'real';
  isInitializing: boolean;
  restoreSession: () => Promise<boolean>;
  /** Called only from an explicit user action; never creates after a restore/network failure. */
  ensureSession: (displayName: string) => Promise<boolean>;
  /** Same action, but says why it failed so the screen can tell the person what to do. */
  ensureSessionDetailed?: (displayName: string) => Promise<EnsureSessionResult>;
  logout: () => Promise<boolean>;
}

export type EnsureSessionResult = { ok: true } | { ok: false; error?: ApiError };

const RoomRepositoryContext = createContext<RoomRepositoryContextValue | null>(null);

/** While the saved session cannot be confirmed for lack of network. */
const OFFLINE_RETRY_MS = 10_000;
const PRIVATE_CACHE_KEY = 'gcd.room.private_cache.v1';

export interface RoomRepositoryProviderProps extends PropsWithChildren {
  repository?: RoomRepository;
  baseUrl?: string;
  publicKey?: string;
}

/** The app always talks to the backend. Without configuration it shows a setup error instead of fake data. */
export function RoomRepositoryProvider(props: RoomRepositoryProviderProps) {
  const publicKey = props.publicKey ?? process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!props.repository && !publicKey) return <MissingBackendConfig />;
  return <ConfiguredRoomRepositoryProvider {...props} publicKey={publicKey} />;
}

function MissingBackendConfig() {
  return (
    <View style={missingStyles.root}>
      <Text accessibilityRole="header" style={missingStyles.title}>Chưa cấu hình máy chủ</Text>
      <Text style={missingStyles.body}>Thiếu EXPO_PUBLIC_SUPABASE_URL hoặc EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY trong mobile/.env.local. Xem mobile/README.md để dựng backend local.</Text>
    </View>
  );
}

const missingStyles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: '#FFFDF5' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: '#1F2A1F' },
  body: { fontSize: 15, lineHeight: 22, color: '#1F2A1F' },
});

function ConfiguredRoomRepositoryProvider({
  children,
  repository: customRepository,
  baseUrl: customBaseUrl,
  publicKey = '',
}: RoomRepositoryProviderProps) {
  const baseUrl = customBaseUrl ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';

  const { repository, account, accountDeletion } = useMemo<{
    repository: RoomRepository; account?: AccountService; accountDeletion?: AccountDeletion;
  }>(() => {
    if (customRepository) return { repository: customRepository };
    const storage = createSecureSessionStorage();
    const { session, client, auth, account } = createAuthenticatedApiClient({
      baseUrl,
      publicKey,
      storage,
      onAccountSessionChange: (user, previous, deletionStatus) => {
        if (!deletionStatus && previous && previous.id !== user?.id) clearVoteSession(previous.id);
        liveRepository.publishAccountSession(user, deletionStatus);
      },
      clearPrivateData: async () => {
        clearPrivateHistoryCache();
        await forgetPendingRoom();
        try {
          await SecureStore.deleteItemAsync(PRIVATE_CACHE_KEY);
        } catch {
          // SecureStore may be unavailable in test environments without native modules.
        }
      },
    });
    const liveRepository = new LiveRoomRepository({ client, session, sessionStorage: storage, requestIdGenerator: createDurableRequestId });
    const repository = Object.assign(liveRepository, createActiveRoomReader(client.callRpc.bind(client)));
    const accountDeletion = createAccountDeletion({
      baseUrl, publicKey, session, auth,
      clearDeletedData: async userId => {
        clearVoteSession(userId, false);
        const results = await Promise.allSettled([
          getDurableOutbox().clearIdentity(userId),
          clearPushRegistrationSecrets(),
          SecureStore.deleteItemAsync(PRIVATE_CACHE_KEY),
          forgetPendingRoom(),
        ]);
        if (results.some(result => result.status === 'rejected')) throw new Error('ACCOUNT_DATA_CLEANUP_FAILED');
      },
    });
    return { repository, account, accountDeletion };
  }, [customRepository, baseUrl, publicKey]);

  const subscribe = useCallback((listener: () => void) => repository.subscribeSession(listener), [repository]);
  const getSnapshot = useCallback((): SessionSnapshot => repository.getSessionSnapshot(), [repository]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [restoredRepository, setRestoredRepository] = useState<RoomRepository>();
  const isInitializing = restoredRepository !== repository;

  const restoreSession = useCallback(async (): Promise<boolean> => {
    const result = await repository.restoreSession();
    return result.ok;
  }, [repository]);

  const ensureSessionDetailed = useCallback(async (displayName: string): Promise<EnsureSessionResult> => {
    let current = repository.getSessionSnapshot();
    if (current.status === 'active' && current.user) return { ok: true };
    if (current.status === 'blocked' || current.status === 'lost') return { ok: false };

    if (current.issue !== 'no-session') {
      const restored = await repository.restoreSession();
      if (restored.ok) return { ok: true };
      current = repository.getSessionSnapshot();
      if (current.issue !== 'no-session') return { ok: false, error: restored.error };
    }

    const created = await repository.createGuestSession(displayName);
    return created.ok ? { ok: true } : { ok: false, error: created.error };
  }, [repository]);
  const ensureSession = useCallback(
    async (displayName: string) => (await ensureSessionDetailed(displayName)).ok, [ensureSessionDetailed]);

  const logout = useCallback(async (): Promise<boolean> => {
    const identityId = repository.getSessionSnapshot().user?.id;
    let pushCleanupComplete = false;
    try {
      const deviceId = await getPushDeviceId();
      if (deviceId) {
        const push = createNativePushService({
          driver: getActivePushDriver(),
          client: repository.getApiClient(),
          identityId: repository.getCurrentUser()?.id,
          refreshInbox: async () => undefined,
        });
        // Queue unregister behind token refresh when possible; network failure must not block local logout.
        const result = await push.unregister(deviceId).catch(() => undefined);
        pushCleanupComplete = result?.ok === true;
      } else pushCleanupComplete = true;
    } catch {
      // Local session cleanup must work when secure storage or the network is unavailable.
    }
    // Offline, the server keeps the registration: give up the token here so this phone stops receiving.
    if (!pushCleanupComplete) await getActivePushDriver().dropPushToken?.().catch(() => undefined);
    const result = await repository.logout();
    if (result.ok && identityId) clearVoteSession(identityId);
    // Keep the device handle/token when remote unregister did not ACK, so a
    // later login/logout can retry cleanup for this same installation.
    if (result.ok && pushCleanupComplete) await clearPushRegistrationSecrets().catch(() => undefined);
    return result.ok;
  }, [repository]);

  useEffect(() => {
    if (snapshot.status !== 'active') forgetConfirmedRegistrations();
  }, [snapshot.status]);

  useEffect(() => {
    let mounted = true;
    void repository.restoreSession().catch(() => undefined).finally(() => {
      if (mounted) setRestoredRepository(repository);
    });
    return () => { mounted = false; };
  }, [repository]);

  // A launch without network leaves the saved session unconfirmed: try again whenever the app comes back,
  // so reconnecting does not require the person to find a retry button or restart the app.
  useEffect(() => {
    if (snapshot.issue !== 'restore-unavailable' && snapshot.issue !== 'session-recovery-required') return;
    const retry = () => { void repository.restoreSession().catch(() => undefined); };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') retry();
    });
    // The network can also come back while the app stays open, which raises no app-state event.
    const timer = setInterval(() => { if (AppState.currentState !== 'background') retry(); }, OFFLINE_RETRY_MS);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [repository, snapshot.issue]);

  useEffect(() => {
    // Guests are never registered for push.
    if (snapshot.status !== 'active' || !snapshot.user?.id || snapshot.user.isGuest) return;
    let mounted = true;
    const userId = snapshot.user.id;
    const inFlight = new Set<string>();
    const isSameUser = () => mounted && repository.getSessionStatus() === 'active'
      && repository.getCurrentUser()?.id === userId;
    const routeInbox = (eventId: string, notificationStatus?: 'retry' | 'unavailable') => {
      const params = new URLSearchParams();
      if (eventId) params.set('openEventId', eventId);
      if (notificationStatus) params.set('notificationStatus', notificationStatus);
      router.replace(`/inbox${params.size ? `?${params.toString()}` : ''}` as Href);
    };
    const service = createNativePushService({
      driver: getActivePushDriver(),
      client: repository.getApiClient(),
      identityId: userId,
      isIdentityCurrent: isSameUser,
      refreshInbox: async eventId => {
        if (!isSameUser() || inFlight.has(eventId)) return false;
        inFlight.add(eventId);
        try {
          const sessionGeneration = repository.getSessionApi()?.getGeneration();
          const isCurrent = () => isSameUser()
            && (sessionGeneration === undefined || repository.getSessionApi()?.getGeneration() === sessionGeneration);
          if (!isCurrent()) return false;
          // Keep the event ID on the route; InboxScreen resolves it from the
          // server and can retry this exact lookup after a temporary failure.
          routeInbox(eventId);
          return true;
        } catch {
          if (isSameUser()) routeInbox(eventId, 'retry');
          return false;
        } finally {
          inFlight.delete(eventId);
        }
      },
    });
    const unsubscribe = service.subscribe();
    return () => { mounted = false; unsubscribe(); };
  }, [repository, snapshot.status, snapshot.user?.id, snapshot.user?.isGuest]);

  const value = useMemo<RoomRepositoryContextValue>(() => ({
    repository,
    account,
    accountDeletion,
    status: snapshot.status,
    issue: snapshot.issue,
    user: snapshot.user,
    lastKnownGuest: snapshot.lastKnownGuest,
    mode: 'real',
    isInitializing,
    restoreSession,
    ensureSession,
    ensureSessionDetailed,
    logout,
  }), [repository, account, accountDeletion, snapshot, isInitializing, restoreSession, ensureSession, ensureSessionDetailed, logout]);

  const roomUpdates = useMemo(() => createRoomSubscription({
    baseUrl,
    apiKey: publicKey,
    getAccessToken: async () => {
      const userId = snapshot.user?.id;
      const auth = repository.getSessionApi();
      const generation = auth?.getGeneration();
      if (!auth || !userId || snapshot.status !== 'active') return { ok: false, error: { messageKey: 'AUTH_REQUIRED' } };
      const token = await auth.getAccessToken();
      if (auth.getGeneration() !== generation
          || repository.getCurrentUser()?.id !== userId || repository.getSessionStatus() !== 'active') {
        return { ok: false, error: { messageKey: 'AUTH_REQUIRED' } };
      }
      return token;
    },
  }), [baseUrl, publicKey, repository, snapshot.user?.id, snapshot.status]);

  return <RoomRepositoryContext.Provider value={value}>
    <RoomUpdatesContext.Provider value={roomUpdates}>{children}</RoomUpdatesContext.Provider>
  </RoomRepositoryContext.Provider>;
}

export function useRoomRepository(): RoomRepositoryContextValue {
  const context = useContext(RoomRepositoryContext);
  if (!context) throw new Error('useRoomRepository must be used within RoomRepositoryProvider');
  return context;
}
