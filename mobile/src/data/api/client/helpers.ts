import {
  ApiError,
  ErrorCode,
  ReadResult,
  RoomState,
} from '../contracts';
import {
  ResponseGuard,
  isRecord,
  isNonEmptyString,
  isVersion,
  isRoomState,
  isVoidPayload,
} from '../responseGuards';

export interface RpcCallerContext {
  generateRequestId(): string;
  mapError(err: unknown): ApiError;
  callRpc<T>(rpcName: string, params: Record<string, unknown>): Promise<T>;
  normalizeWriteResponse<T>(
    raw: unknown,
    fallbackRequestId: string,
    guard: ResponseGuard<T>,
    roomId?: string
  ):
    | { ok: true; data: T; requestId: string; roomId?: string; version?: number; state?: RoomState | string }
    | { ok: false; requestId: string; roomId?: string; error: ApiError };
  normalizeReadResponse<T>(raw: unknown, guard: ResponseGuard<T>): ReadResult<T>;
}

/** Keyed by the contract type, so a new error code cannot be left out and silently read as UNKNOWN_ERROR. */
const KNOWN_ERROR_CODES: Record<ErrorCode, true> = {
  AUTH_REQUIRED: true, NOT_MEMBER: true, NOT_HOST: true, NOT_READY: true, NOT_PARTNER: true, NOT_RECIPIENT: true, CONSENT_REQUIRED: true,
  INVALID_INPUT: true, INVALID_DISH: true, INCOMPLETE_BALLOT: true,
  ROOM_NOT_FOUND: true, ROOM_FULL: true, ROOM_LOCKED: true, ROOM_EXPIRED: true, ROOM_TERMINAL: true, NOT_ENOUGH_MEMBERS: true,
  MEMBERS_NOT_READY: true, INVALID_ROOM_STATE: true, CONTEXT_CHANGED: true,
  ALREADY_SUBMITTED: true, VERSION_CONFLICT: true, REQUEST_ID_REUSED: true, REMOVE_LIMIT: true,
  OUT_OF_COVERAGE: true, NO_ELIGIBLE_FOOD: true, AVAILABILITY_UNKNOWN: true, DESIRED_TIME_PASSED: true,
  INSUFFICIENT_DISHES: true, CONTRACT_MISMATCH: true, UNSUPPORTED_FIELD: true,
  INVITE_EXPIRED: true, INVITE_REJECTED: true, INVITE_CANCELLED: true, RATE_LIMITED: true, NETWORK_ERROR: true, TIMEOUT: true,
  MALFORMED_RESPONSE: true, UNKNOWN_ERROR: true,
};

export function isValidErrorCode(key: string): key is ErrorCode {
  return Object.prototype.hasOwnProperty.call(KNOWN_ERROR_CODES, key);
}

export function generateRequestIdHelper(): string {
  return 'req_' + Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

export function mapErrorHelper(err: unknown): ApiError {
  if (!err || typeof err !== 'object') {
    return { messageKey: 'UNKNOWN_ERROR', message: 'An unknown error occurred' };
  }

  const errObj = err as Record<string, unknown>;

  if (errObj.name === 'AbortError' || errObj.message === 'Timeout' || errObj.message === 'TIMEOUT') {
    return { messageKey: 'TIMEOUT', message: 'Request timed out' };
  }

  const candidatePayloads: unknown[] = [];
  if (errObj.body && typeof errObj.body === 'object') {
    const body = errObj.body as Record<string, unknown>;
    if (body.error && typeof body.error === 'object') {
      candidatePayloads.push(body.error);
    }
    candidatePayloads.push(body);
  }
  if (errObj.error && typeof errObj.error === 'object') {
    candidatePayloads.push(errObj.error);
  }
  candidatePayloads.push(errObj);

  const httpStatus = typeof errObj.status === 'number' && Number.isInteger(errObj.status) && errObj.status >= 100 && errObj.status <= 599
    ? errObj.status
    : undefined;
  const withHttpStatus = (details?: Record<string, unknown>) => (
    httpStatus !== undefined ? { ...(details ?? {}), httpStatus } : details
  );

  for (const candidate of candidatePayloads) {
    if (!candidate || typeof candidate !== 'object') continue;
    const c = candidate as Record<string, unknown>;
    if (typeof c.messageKey === 'string' && isValidErrorCode(c.messageKey)) {
      return {
        messageKey: c.messageKey as ErrorCode,
        message: typeof c.message === 'string' ? c.message : undefined,
        details: withHttpStatus(c.details as Record<string, unknown> | undefined),
      };
    }
    if (typeof c.code === 'string') {
      if (c.code === 'P0001' && typeof c.message === 'string') {
        const match = c.message.match(/^[A-Z_]+/);
        if (match && isValidErrorCode(match[0])) {
          return {
            messageKey: match[0] as ErrorCode,
            message: c.message,
            details: withHttpStatus(c.details as Record<string, unknown> | undefined),
          };
        }
      } else if (isValidErrorCode(c.code)) {
        return {
          messageKey: c.code as ErrorCode,
          message: typeof c.message === 'string' ? c.message : undefined,
          details: withHttpStatus(c.details as Record<string, unknown> | undefined),
        };
      }
    }
  }

  if (httpStatus !== undefined) {
    if (httpStatus === 401 || httpStatus === 403) {
      return { messageKey: 'AUTH_REQUIRED', message: 'Authentication required', details: { httpStatus } };
    }
    if (httpStatus === 404) {
      return { messageKey: 'ROOM_NOT_FOUND', message: 'Resource not found', details: { httpStatus } };
    }
    if (httpStatus === 409) {
      return { messageKey: 'VERSION_CONFLICT', message: 'Resource version conflict', details: { httpStatus } };
    }
    if (httpStatus === 429) {
      return { messageKey: 'RATE_LIMITED', message: 'Too many requests', details: { httpStatus } };
    }
    // Same meaning as in the auth transport: the server did not serve the request, and its outcome is unknown.
    if (httpStatus >= 500) {
      return { messageKey: 'NETWORK_ERROR', message: 'Server unavailable', details: { httpStatus } };
    }
  }

  if (errObj.message && typeof errObj.message === 'string'
    && /network|failed to fetch|fetch failed|load failed|econnrefused|enotfound|etimedout|err_network|offline|internet|timed out|connection (was )?(lost|reset|closed|aborted)|not connected|socket hang up/i.test(errObj.message)) {
    return { messageKey: 'NETWORK_ERROR', message: 'Network connection error' };
  }

  return { messageKey: 'UNKNOWN_ERROR', message: 'Operation failed' };
}

export function normalizeWriteResponseHelper<T>(
  raw: unknown,
  fallbackRequestId: string,
  guard: ResponseGuard<T>,
  roomId?: string
):
  | { ok: true; data: T; requestId: string; roomId?: string; version?: number; state?: RoomState | string }
  | { ok: false; requestId: string; roomId?: string; error: ApiError } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      requestId: fallbackRequestId,
      roomId,
      error: { messageKey: 'MALFORMED_RESPONSE', message: 'RPC write returned non-object response' },
    };
  }

  const env = raw as Record<string, unknown>;
  if (typeof env.ok !== 'boolean') {
    return {
      ok: false,
      requestId: fallbackRequestId,
      roomId,
      error: { messageKey: 'MALFORMED_RESPONSE', message: 'RPC write response missing boolean ok field' },
    };
  }

  const resRequestId = typeof env.requestId === 'string' ? env.requestId : fallbackRequestId;
  const resRoomId = typeof env.roomId === 'string' ? env.roomId : roomId;

  if (env.ok === false) {
    const errObj = (typeof env.error === 'object' && env.error !== null) ? (env.error as Record<string, unknown>) : {};
    let messageKey: ErrorCode = 'UNKNOWN_ERROR';
    if (typeof errObj.messageKey === 'string' && isValidErrorCode(errObj.messageKey)) {
      messageKey = errObj.messageKey;
    } else if (typeof env.messageKey === 'string' && isValidErrorCode(env.messageKey)) {
      messageKey = env.messageKey as ErrorCode;
    }
    return {
      ok: false,
      requestId: resRequestId,
      roomId: resRoomId,
      error: {
        messageKey,
        message: typeof errObj.message === 'string' ? errObj.message : (typeof env.message === 'string' ? env.message : 'Operation failed'),
        details: (typeof errObj.details === 'object' && errObj.details !== null) ? (errObj.details as Record<string, unknown>) : undefined,
      },
    };
  }

  const payload = Object.prototype.hasOwnProperty.call(env, 'data')
    ? (env.data === null ? undefined : env.data)
    : (guard === isVoidPayload ? undefined : env);
  const metadataValid = (env.requestId === undefined || isNonEmptyString(env.requestId))
    && (env.roomId === undefined || isNonEmptyString(env.roomId))
    && (env.version === undefined || isVersion(env.version))
    && (env.state === undefined || isRoomState(env.state));
  const payloadRecord = isRecord(payload) ? payload : undefined;
  const receipt = isRecord(payloadRecord?.receipt) ? payloadRecord.receipt : undefined;
  const payloadVersion = payloadRecord?.version ?? payloadRecord?.roomVersion;
  const identifiersMatch = (roomId === undefined || env.roomId === undefined || env.roomId === roomId)
    && (payloadRecord?.roomId === undefined || resRoomId === undefined || payloadRecord.roomId === resRoomId)
    && (env.version === undefined || payloadVersion === undefined || env.version === payloadVersion)
    && (payloadRecord?.requestId === undefined || payloadRecord.requestId === resRequestId)
    && (receipt === undefined || receipt.requestId === resRequestId);
  if (!metadataValid || !guard(payload) || !identifiersMatch) {
    return {
      ok: false, requestId: resRequestId, roomId,
      error: { messageKey: 'MALFORMED_RESPONSE', message: 'RPC write response does not match endpoint contract' },
    };
  }
  const version = isVersion(env.version) ? env.version : undefined;
  const state = isRoomState(env.state) ? env.state : undefined;

  return {
    ok: true,
    data: payload,
    requestId: resRequestId,
    roomId: resRoomId,
    version,
    state,
  };
}

export function normalizeReadResponseHelper<T>(raw: unknown, guard: ResponseGuard<T>): ReadResult<T> {
  if (raw === null || raw === undefined) {
    return {
      ok: false,
      error: { messageKey: 'MALFORMED_RESPONSE', message: 'Read RPC returned empty response' },
    };
  }

  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const env = raw as Record<string, unknown>;
    if (env.ok === false || (env.error && typeof env.error === 'object')) {
      const errObj = (env.error && typeof env.error === 'object') ? (env.error as Record<string, unknown>) : {};
      let messageKey: ErrorCode = 'UNKNOWN_ERROR';
      if (typeof errObj.messageKey === 'string' && isValidErrorCode(errObj.messageKey)) {
        messageKey = errObj.messageKey;
      } else if (typeof env.messageKey === 'string' && isValidErrorCode(env.messageKey)) {
        messageKey = env.messageKey as ErrorCode;
      }
      return {
        ok: false,
        error: {
          messageKey,
          message: typeof errObj.message === 'string' ? errObj.message : 'Read operation failed',
        },
      };
    }
    if ('ok' in env) {
      if (env.ok === true && guard(env.data)) return { ok: true, data: env.data };
      return { ok: false, error: { messageKey: 'MALFORMED_RESPONSE', message: 'Read RPC returned invalid envelope or data' } };
    }
  }

  return guard(raw) ? { ok: true, data: raw }
    : { ok: false, error: { messageKey: 'MALFORMED_RESPONSE', message: 'Read RPC returned invalid data' } };
}
