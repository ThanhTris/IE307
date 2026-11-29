import type { ReadResult } from '../../../data/api/contracts';
import { mapErrorHelper } from '../../../data/api/client/helpers';

const contractVersion = 'dish-catalogue/roadmap-v2/GM-18.2';
const dishIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type DishImageCredit = { dishId: string; name: string; attribution: string | null };
export type DishImageCreditReader = () => Promise<ReadResult<DishImageCredit[]>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readCredits(data: unknown): DishImageCredit[] | null {
  if (!isRecord(data) || data.contractVersion !== contractVersion || data.projectionVersion !== 'GM18.2'
    || data.previewOnly !== false || data.mealSlot !== null || !Array.isArray(data.dishes)
    || data.dishes.length > 1000 || data.available !== data.dishes.length) return null;

  const credits: DishImageCredit[] = [];
  const ids = new Set<string>();
  for (const dish of data.dishes) {
    if (!isRecord(dish) || typeof dish.dishId !== 'string' || !dishIdPattern.test(dish.dishId)
      || typeof dish.name !== 'string' || !dish.name.trim()) return null;
    const dishId = dish.dishId.toLowerCase();
    if (ids.has(dishId)) return null;
    ids.add(dishId);
    if (dish.artwork === null) continue;
    if (!isRecord(dish.artwork) || typeof dish.artwork.uri !== 'string' || !dish.artwork.uri.trim()
      || typeof dish.artwork.altText !== 'string' || !dish.artwork.altText.trim()
      || (dish.artwork.attribution !== null && typeof dish.artwork.attribution !== 'string')) return null;
    credits.push({ dishId, name: dish.name, attribution: dish.artwork.attribution?.trim() || null });
  }
  return credits.sort((left, right) => left.name.localeCompare(right.name, 'vi') || left.dishId.localeCompare(right.dishId));
}

export function createDishImageCreditReader(callRpc: (name: string, params: Record<string, unknown>) => Promise<unknown>): DishImageCreditReader {
  return async () => {
    try {
      const raw = await callRpc('get_dish_catalogue', { payload: { contractVersion } });
      if (isRecord(raw) && raw.ok === false) return { ok: false, error: mapErrorHelper(raw) };
      const credits = isRecord(raw) && raw.ok === true ? readCredits(raw.data) : null;
      return credits === null
        ? { ok: false, error: { messageKey: 'MALFORMED_RESPONSE' } }
        : { ok: true, data: credits };
    } catch (error) {
      return { ok: false, error: mapErrorHelper(error) };
    }
  };
}
