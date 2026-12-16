import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';
import type { ErrorCode } from '../../../data/api/contracts';
import { useRoomRepository } from '../../../bootstrap/RoomRepositoryProvider';
import { destinationFor, type FailureExit } from '../../../shared/errors/failure';
import { recordLastFailure } from '../../../shared/errors/incident';
import { httpStatusOf } from '../../../shared/errors/errorReport';
import { DishResultFlow } from './DishResultFlow';
import {
  type ResultActionReply,
  type ResultActionTarget,
  type ResultCompanion,
  type ResultExternalAction,
  type ResultInput,
  type ResultReadState,
} from '../services/resultPresentation';
import {
  createLiveResultRepository,
  mapSnapshotMembersToCompanions,
  type ResultRepository,
} from '../services/resultRepository';
import { openExternalAction } from '../services/externalLinks';
import { forgetPendingRoom } from '../../rooms/services/pendingRoom';

export interface LiveDishResultScreenProps {
  roomId: string;
  resultId?: string;
  repository?: ResultRepository;
  onHome: () => void;
  onExit?: (exit: FailureExit) => void;
  onNewSession: () => void;
  onOtherScreen?: () => void;
  artworkSources?: Readonly<Record<string, ImageSourcePropType>>;
  pollIntervalMs?: number;
}

export function LiveDishResultScreen({
  roomId,
  resultId,
  repository: customRepository,
  onHome,
  onExit,
  onNewSession,
  onOtherScreen,
  artworkSources,
  pollIntervalMs,
}: LiveDishResultScreenProps) {
  const live = useRoomRepository();
  // Held in a ref: routes pass a new arrow every render, which must not restart the fetch and its bounded polling.
  const onExitRef = useRef(onExit);
  useEffect(() => { onExitRef.current = onExit; });
  const repository = useMemo<ResultRepository>(() => {
    if (customRepository) return customRepository;
    const getCurrentIdentity = () =>
      live.user?.id ??
      (live.repository && typeof live.repository.getCurrentUser === 'function'
        ? live.repository.getCurrentUser()?.id
        : null) ??
      null;

    return createLiveResultRepository({
      roomRepository: live.repository,
      getCurrentIdentity,
    });
  }, [customRepository, live.repository, live.user?.id]);

  const [currentRoomId, setCurrentRoomId] = useState(roomId);
  const [currentResultId, setCurrentResultId] = useState(resultId);
  const [input, setInput] = useState<ResultInput | null>(null);
  const [readState, setReadState] = useState<ResultReadState>(roomId ? 'loading' : 'error');
  const [errorCode, setErrorCode] = useState<ErrorCode>();
  const [retryCount, setRetryCount] = useState(0);
  const [members, setMembers] = useState<readonly ResultCompanion[]>([]);
  const [roster, setRoster] = useState<{ roomId: string; count: number }>();
  const [refreshIndex, setRefreshIndex] = useState(0);

  const isContextChanged = roomId !== currentRoomId || (resultId !== undefined && resultId !== currentResultId);
  const effectiveInput = isContextChanged ? null : input;
  const effectiveReadState = isContextChanged ? (roomId ? 'loading' : 'error') : readState;
  const effectiveErrorCode = isContextChanged ? undefined : errorCode;
  const effectiveRetryCount = isContextChanged ? 0 : retryCount;
  const effectiveMembers = isContextChanged ? [] : members;

  const activeRoomIdRef = useRef(roomId);
  const fetchSeqRef = useRef(0);

  // Lifecycle cleanup: dispose the internally-created repository on unmount.
  useEffect(() => {
    return () => {
      if (!customRepository && repository && typeof repository.dispose === 'function') {
        repository.dispose();
      }
    };
  }, [customRepository, repository]);

  useEffect(() => {
    activeRoomIdRef.current = roomId;
    const currentSeq = ++fetchSeqRef.current;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let pollAttempts = 0;
    const maxPollAttempts = 10;
    let cancelled = false;

    if (!roomId) return;

    // Concurrently load room snapshot for companions if available
    if (repository.getSnapshot) {
      void repository.getSnapshot(roomId).then(snapRes => {
        if (!cancelled && activeRoomIdRef.current === roomId && currentSeq === fetchSeqRef.current && snapRes.ok && snapRes.data?.members) {
          setMembers(mapSnapshotMembersToCompanions(snapRes.data.members));
          const count = snapRes.data.memberCount;
          setRoster(typeof count === 'number' ? { roomId, count } : undefined);
        }
      }).catch(() => {
        // Non-blocking companion fetch
      });
    }

    const executeFetch = () => {
      void repository.getResult(roomId).then(res => {
        if (cancelled || activeRoomIdRef.current !== roomId || currentSeq !== fetchSeqRef.current) return;

        if (res.ok) {
          // If expected resultId was requested, ensure it matches (guard for both scored-v4 and legacy-unscored-v1)
          if (resultId && res.data.result.resultId !== resultId) {
            setCurrentRoomId(roomId);
            setCurrentResultId(resultId);
            setErrorCode('CONTRACT_MISMATCH');
            setReadState('error');
            recordLastFailure({ errorCode: 'CONTRACT_MISMATCH', screen: 'room/result', action: 'verify_result_id', occurredAt: new Date().toISOString() });
            return;
          }

          setCurrentRoomId(roomId);
          setCurrentResultId(resultId);
          setErrorCode(undefined);
          setInput(res.data);
          setReadState('ready');
        } else {
          setCurrentRoomId(roomId);
          setCurrentResultId(resultId);
          const code = res.error?.messageKey ?? 'UNKNOWN_ERROR';
          if (code === 'NOT_READY') {
            setReadState('finalizing');
            if (pollAttempts < maxPollAttempts) {
              pollAttempts++;
              const delay = pollIntervalMs ?? Math.min(1500 + pollAttempts * 500, 5000);
              pollTimer = setTimeout(() => {
                if (!cancelled && activeRoomIdRef.current === roomId && currentSeq === fetchSeqRef.current) {
                  executeFetch();
                }
              }, delay);
            } else {
              setErrorCode('TIMEOUT');
              setReadState('error');
              recordLastFailure({ errorCode: 'TIMEOUT', screen: 'room/result', action: 'poll_result', occurredAt: new Date().toISOString() });
            }
          } else {
            const destination = destinationFor(code, 'result', { isGuest: live.user?.isGuest === true });
            const exit = onExitRef.current;
            if (exit && (destination === 'home' || destination === 'signIn')) {
              exit({ code });
              return;
            }
            setErrorCode(code);
            setReadState('error');
            recordLastFailure({ errorCode: code, httpStatus: httpStatusOf(res.error), screen: 'room/result', action: 'get_result', occurredAt: new Date().toISOString() });
          }
        }
      }).catch(() => {
        if (!cancelled && activeRoomIdRef.current === roomId && currentSeq === fetchSeqRef.current) {
          setCurrentRoomId(roomId);
          setErrorCode('NETWORK_ERROR');
          setReadState('error');
          recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'room/result', action: 'get_result', occurredAt: new Date().toISOString() });
        }
      });
    };

    executeFetch();

    return () => {
      cancelled = true;
      if (pollTimer) {
        clearTimeout(pollTimer);
      }
    };
  }, [roomId, resultId, repository, refreshIndex, pollIntervalMs, live.user?.isGuest]);

  // The result is on screen: nothing is left to announce for this room.
  useEffect(() => {
    if (readState === 'ready' && currentRoomId) void forgetPendingRoom(currentRoomId);
  }, [readState, currentRoomId]);

  const handleRetryResult = useCallback(() => {
    setRetryCount(prev => prev + 1);
    setErrorCode(undefined);
    setReadState('loading');
    setRefreshIndex(prev => prev + 1);
  }, []);

  const handleExternalAction = useCallback(async (action: ResultExternalAction, target: ResultActionTarget): Promise<ResultActionReply> => {
    return openExternalAction(action, target);
  }, []);

  return (
    <DishResultFlow
      input={effectiveInput}
      readState={effectiveReadState}
      errorCode={effectiveErrorCode}
      retryCount={effectiveRetryCount}
      members={effectiveMembers}
      memberCount={roster?.roomId === roomId ? roster.count : undefined}
      artworkSources={artworkSources}
      onHome={onHome}
      onNewSession={onNewSession}
      onRetryResult={handleRetryResult}
      onExternalAction={handleExternalAction}
    />
  );
}
