/**
 * Sütun içi sıralama (fractional indexing): yeni konum komşu iki kartın ortası.
 * En üste/alta bırakılırsa komşudan bir adım uzağa konur.
 */
export const POSITION_STEP = 1000;

export function positionBetween(before?: number, after?: number): number {
  if (before === undefined && after === undefined) return POSITION_STEP;
  if (before === undefined) return after! - POSITION_STEP;
  if (after === undefined) return before + POSITION_STEP;
  return (before + after) / 2;
}
