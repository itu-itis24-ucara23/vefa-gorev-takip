/**
 * Arayüz için yetki yardımcıları — veritabanındaki RLS'in aynası.
 * Yalnızca neyin gösterileceğine karar vermek içindir; asıl kontrol RLS'tedir.
 */

export type ProfileStatus = "pending" | "active" | "disabled";
export type TeamRole = "leader" | "member";

export type UserTeam = {
  id: string;
  name: string;
  slug: string;
  color: string;
  role: TeamRole;
};

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
  status: ProfileStatus;
  teams: UserTeam[];
};

export function isActive(user: CurrentUser | null): boolean {
  return user?.status === "active";
}

export function isLeaderOf(user: CurrentUser, teamId: string): boolean {
  return user.teams.some((t) => t.id === teamId && t.role === "leader");
}

export function isMemberOf(user: CurrentUser, teamId: string): boolean {
  return user.teams.some((t) => t.id === teamId);
}

export function leaderTeamIds(user: CurrentUser): string[] {
  return user.teams.filter((t) => t.role === "leader").map((t) => t.id);
}

/** Görev oluşturma/düzenleme/silme, etiket yönetimi, haftayı devretme */
export function canManageTeam(user: CurrentUser, teamId: string): boolean {
  return user.isAdmin || isLeaderOf(user, teamId);
}

/** Özet paneli ve etiket ayarları: admin veya herhangi bir ekipte lider */
export function canSeeDashboard(user: CurrentUser): boolean {
  return user.isAdmin || leaderTeamIds(user).length > 0;
}

export const canManageTags = canSeeDashboard;

export function canManageMembers(user: CurrentUser): boolean {
  return user.isAdmin;
}

export function displayName(p: { fullName?: string | null; email: string }): string {
  return p.fullName?.trim() || p.email.split("@")[0];
}

export function initials(p: { fullName?: string | null; email: string }): string {
  const name = displayName(p);
  const parts = name.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2);
  return letters.toLocaleUpperCase("tr-TR");
}
