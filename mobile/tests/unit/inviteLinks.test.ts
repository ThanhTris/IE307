import { friendInviteLink, roomCodeInInvite, roomInviteLink } from '../../src/shared/lib/inviteLinks';
import { parseFriendCode } from '../../src/shared/lib/friendCode';
import { createJoinRoomShareMessage } from '../../src/features/rooms/services/joinLinks';

describe('invite links', () => {
  test('the room code is read back from the link and from the whole shared message', () => {
    expect(roomCodeInInvite(roomInviteLink('ABC234'))).toBe('ABC234');
    expect(roomCodeInInvite(createJoinRoomShareMessage('abc234'))).toBe('ABC234');
    expect(roomCodeInInvite('gi-cung-duoc:///room/join?code=abc234')).toBe('ABC234');
  });

  test('text without a whole invite link yields no code', () => {
    for (const text of ['ABC234', 'https://thanhtris.github.io/IE307/privacy/', `${roomInviteLink('ABC234')}X`, '']) {
      expect(roomCodeInInvite(text)).toBe('');
    }
  });

  test('friend search accepts the pasted friend invite', () => {
    expect(parseFriendCode(`Kết bạn với mình nhé\n${friendInviteLink('ABCD2345')}`)).toBe('ABCD2345');
    expect(parseFriendCode('abcd 2345')).toBe('ABCD2345');
    expect(parseFriendCode('Tran Hang')).toBe('');
  });
});
