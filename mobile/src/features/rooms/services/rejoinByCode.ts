import type { ReadResult } from '../../../data/api/contracts';
import type { ActiveRoom } from './activeRoom';

type Repository<P> = {
  previewJoin(code: string): Promise<ReadResult<P>>;
  getActiveRoom?: () => Promise<ReadResult<ActiveRoom | null>>;
};

/**
 * Looks a room code up for joining. A member typing or opening their own room's code after round 1 gets ROOM_LOCKED
 * from the server; they go straight back in instead (ADR-027), but only while the join screen is still in front.
 */
export async function previewOrRejoin<P>(
  repository: Repository<P>, code: string, stillHere: () => boolean, rejoin: (room: ActiveRoom) => void,
): Promise<ReadResult<P>> {
  const checked = await repository.previewJoin(code);
  if (!checked.ok && checked.error.messageKey === 'ROOM_LOCKED') {
    const mine = await repository.getActiveRoom?.().catch(() => undefined);
    if (stillHere() && mine?.ok && mine.data?.code === code) rejoin(mine.data);
  }
  return checked;
}
