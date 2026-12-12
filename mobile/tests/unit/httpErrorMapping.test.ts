import { mapErrorHelper } from '../../src/data/api/client/helpers';

describe('mapErrorHelper HTTP status', () => {
  it.each([500, 502, 503, 504])('reads %i as the server being unreachable, like the auth transport', status => {
    expect(mapErrorHelper({ status, body: 'Service Unavailable' }).messageKey).toBe('NETWORK_ERROR');
  });

  it('keeps the business code when a server error body carries one', () => {
    expect(mapErrorHelper({ status: 500, body: { code: 'P0001', message: 'ROOM_FULL' } }).messageKey).toBe('ROOM_FULL');
  });

  it('leaves an unrecognised client error unknown', () => {
    expect(mapErrorHelper({ status: 418, body: null }).messageKey).toBe('UNKNOWN_ERROR');
  });
});

describe('mapErrorHelper messages the phone itself produces', () => {
  it.each([
    'The request timed out.',
    'The network connection was lost.',
    'The Internet connection appears to be offline.',
    'Load failed',
    'Network request failed',
    'Connection reset by peer',
    'Could not connect: not connected to the internet',
  ])('reads "%s" as a connection problem, so the app retries instead of reporting an unknown error', message => {
    expect(mapErrorHelper(new Error(message)).messageKey).toBe('NETWORK_ERROR');
  });

  it('keeps a message that is not about the connection unknown', () => {
    expect(mapErrorHelper(new Error('Unexpected token < in JSON')).messageKey).toBe('UNKNOWN_ERROR');
  });
});
