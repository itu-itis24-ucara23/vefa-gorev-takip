/**
 * Board filtreleri URL query string'inde tutulur ki link paylaşılabilsin:
 *   ?team=yazilim&week=2026-12-14&tags=<id>,<id>&person=me&task=<id>
 *   team:   "all" (görebildiğim tüm ekipler) veya ekip slug'ı
 *   week:   Pazartesi tarihi (yyyy-MM-dd) veya "all" (Tüm haftalar)
 *   tags:   virgülle ayrılmış etiket id'leri (herhangi biri eşleşen görevler)
 *   person: "me", "none" (atanmamış) veya kullanıcı id'si
 *   task:   açık görev detayı
 */
import { currentWeekStart, isWeekStart } from "@/lib/week";

export const ALL_WEEKS = "all";

export type BoardFilters = {
  team: string;
  week: string;
  tags: string[];
  person: string | null;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Varsayılanlar: tek ekipteki kullanıcı → o ekip, aksi halde "all"
 * (admin için "Tüm ekipler", diğerleri için "Üyesi olduğum tüm ekipler"). Hafta: bu hafta.
 */
export function parseBoardFilters(
  params: RawSearchParams,
  ctx: { teamSlugs: string[]; isAdmin: boolean },
): BoardFilters {
  const defaultTeam = !ctx.isAdmin && ctx.teamSlugs.length === 1 ? ctx.teamSlugs[0] : "all";
  const teamParam = first(params.team);
  const team = teamParam && (teamParam === "all" || ctx.teamSlugs.includes(teamParam))
    ? teamParam
    : defaultTeam;

  const weekParam = first(params.week);
  const week = weekParam === ALL_WEEKS || isWeekStart(weekParam) ? weekParam : currentWeekStart();

  const tags = (first(params.tags) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const person = first(params.person) || null;

  return { team, week, tags, person };
}

/** Filtreleri query string'e çevirir; `task` gibi ek parametreler de eklenebilir. */
export function boardQuery(filters: BoardFilters, extra: Record<string, string | null> = {}) {
  const sp = new URLSearchParams();
  sp.set("team", filters.team);
  sp.set("week", filters.week);
  if (filters.tags.length) sp.set("tags", filters.tags.join(","));
  if (filters.person) sp.set("person", filters.person);
  for (const [k, v] of Object.entries(extra)) {
    if (v) sp.set(k, v);
  }
  return sp.toString();
}
