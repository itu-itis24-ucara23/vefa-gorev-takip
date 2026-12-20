/** Spec'teki ekip sırası: Yazılım, Elektronik, Mekanik. Bilinmeyen ekipler sona, ada göre. */
const TEAM_ORDER = ["yazilim", "elektronik", "mekanik"];

export function sortTeams<T extends { slug: string; name: string }>(teams: T[]): T[] {
  return [...teams].sort((a, b) => {
    const ia = TEAM_ORDER.indexOf(a.slug);
    const ib = TEAM_ORDER.indexOf(b.slug);
    if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.name.localeCompare(b.name, "tr");
  });
}
