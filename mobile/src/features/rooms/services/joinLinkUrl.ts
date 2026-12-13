import * as Linking from 'expo-linking';
import { createJoinRoomDeepLink } from './joinLinks';
import { normalizeRoomCode } from './roomEntry';

/**
 * Link that opens this running app on the join screen with the code filled in.
 * Expo Go → exp://<dev-server>/--/room/join?code=…; installed build → gi-cung-duoc://room/join?code=….
 * Falls back to the app scheme when no Expo manifest is available (tests, unusual hosts).
 * Used by the in-room QR code, which the in-app scanner reads; messages use the https page (createJoinRoomWebLink).
 */
export function createJoinRoomOpenLink(code: string): string {
  const normalized = normalizeRoomCode(code);
  try {
    return Linking.createURL('/room/join', { queryParams: { code: normalized } });
  } catch {
    return createJoinRoomDeepLink(normalized);
  }
}
