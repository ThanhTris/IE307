import { friendCodeInInvite } from './inviteLinks';

/** Friend codes are eight characters from an alphabet without look-alikes (migration 0020). */
export const FRIEND_CODE = /^[A-HJ-NP-Z2-9]{8}$/;

/** "XXXX XXXX": two short groups are easier to read out loud and to check by eye. */
export function formatFriendCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

/**
 * The code in a typed or pasted search, or '' when it is not one. The grouped form counts only when it is all capitals or
 * has a digit, so a name such as "Tran Hang" stays a name search.
 */
export function parseFriendCode(value: string): string {
  const linked = friendCodeInInvite(value);
  if (linked) return linked;
  const text = value.trim();
  const grouped = /^[a-z0-9]{4}[ -][a-z0-9]{4}$/i.test(text) && (text === text.toUpperCase() || /\d/.test(text));
  const code = (grouped ? `${text.slice(0, 4)}${text.slice(5)}` : text).toUpperCase();
  return FRIEND_CODE.test(code) ? code : '';
}
