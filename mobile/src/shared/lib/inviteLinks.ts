/**
 * Invite links open a small web page (docs/legal/join.html, friend.html on GitHub Pages): chat apps make an https link
 * tappable and draw a preview card, which they do not do for gi-cung-duoc://. The page then opens the app.
 * The code sits after "#", so it is never sent to the web server.
 */
const INVITE_SITE = 'https://thanhtris.github.io/IE307';

export const roomInviteLink = (code: string): string => `${INVITE_SITE}/join/#${code}`;

export const friendInviteLink = (code: string): string => `${INVITE_SITE}/friend/#${code}`;
