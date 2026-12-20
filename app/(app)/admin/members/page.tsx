import { requireAdmin } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import type { ProfileStatus, TeamRole } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { sortTeams } from "@/lib/teams";
import { MemberRow, type Member, type TeamOption } from "./member-row";

export const metadata: Metadata = { title: t.members.title };

export default async function MembersPage() {
  const me = await requireAdmin();
  const supabase = await createClient();

  const [profilesRes, teamsRes, membershipsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, is_admin, status, created_at")
      .order("created_at", { ascending: true }),
    supabase.from("teams").select("id, name, slug, color"),
    supabase.from("team_members").select("team_id, user_id, role"),
  ]);

  if (profilesRes.error || teamsRes.error || membershipsRes.error) {
    throw new Error(t.common.error);
  }

  const teams: TeamOption[] = sortTeams(teamsRes.data);
  const rolesByUser = new Map<string, Record<string, TeamRole>>();
  for (const m of membershipsRes.data) {
    const roles = rolesByUser.get(m.user_id) ?? {};
    roles[m.team_id] = m.role as TeamRole;
    rolesByUser.set(m.user_id, roles);
  }

  const members: Member[] = profilesRes.data.map((p) => ({
    id: p.id,
    email: p.email,
    fullName: p.full_name,
    avatarUrl: p.avatar_url,
    isAdmin: p.is_admin,
    status: p.status as ProfileStatus,
    createdAt: p.created_at,
    roles: rolesByUser.get(p.id) ?? {},
  }));

  const byName = (a: Member, b: Member) =>
    (a.fullName ?? a.email).localeCompare(b.fullName ?? b.email, "tr");
  const pending = members.filter((m) => m.status === "pending");
  const active = members.filter((m) => m.status === "active").sort(byName);
  const disabled = members.filter((m) => m.status === "disabled").sort(byName);

  const section = (title: string, list: Member[], empty?: string) => (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">
        {title} <span className="tabular-nums">({list.length})</span>
      </h2>
      {list.length === 0 ? (
        empty && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {list.map((m) => (
            <MemberRow key={m.id} member={m} teams={teams} isSelf={m.id === me.id} />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-xl font-semibold">{t.members.title}</h1>
        <p className="text-sm text-muted-foreground">{t.members.subtitle}</p>
      </div>
      {section(t.members.pendingSection, pending, t.members.emptyPending)}
      {section(t.members.activeSection, active)}
      {section(t.members.disabledSection, disabled, t.members.emptyDisabled)}
    </main>
  );
}
