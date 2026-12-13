import { serverClockSkew } from '../../src/features/voting/services/votingRules';

const remaining = (deadline: string, skew: number, now: number) => Math.ceil((Date.parse(deadline) - (now + skew)) / 1000);

describe('server clock offset for the waiting countdown', () => {
  const serverTime = '2026-12-13T05:55:00.000Z';
  const deadline = '2026-12-13T05:55:43.000Z';
  const readAt = Date.parse(serverTime) + 1_500;

  test('a fresh snapshot calibrates against the server', () => {
    const skew = serverClockSkew(0, serverTime, false, readAt);
    expect(skew).toBe(-1_500);
    expect(remaining(deadline, skew, readAt)).toBe(43);
  });

  test('re-reading the cached snapshot while offline keeps the countdown running', () => {
    const skew = serverClockSkew(0, serverTime, false, readAt);
    const later = readAt + 20_000;
    const offline = serverClockSkew(skew, serverTime, true, later);
    expect(offline).toBe(skew);
    expect(remaining(deadline, offline, later)).toBe(23);
  });

  test('a missing or unreadable server time changes nothing', () => {
    expect(serverClockSkew(250, undefined, false, readAt)).toBe(250);
    expect(serverClockSkew(250, 'not a time', false, readAt)).toBe(250);
  });
});
