import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import { canManageTags, leaderTeamIds } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { sortTeams } from "@/lib/teams";
import { TeamTags, type ManagedTag } from "./team-tags";

export const metadata: Metadata = { title: t.tags.title };

export default async function TagsPage() {
  const user = await requireActiveUser();
  if (!canManageTags(user)) redirect("/board");

  const supabase = await createClient();
  const [teamsRes, tagsRes] = await Promise.all([
    supabase.from("teams").select("id, name, slug, color"),
    supabase.from("tags").select("id, team_id, name, color, task_tags(count)").order("name"),
  ]);
  if (teamsRes.error || tagsRes.error) throw new Error(t.common.error);

  // Admin tüm ekipleri, lider yalnızca liderliğini yaptığı ekipleri yönetir.
  const led = new Set(leaderTeamIds(user));
  const teams = sortTeams(teamsRes.data).filter((tm) => user.isAdmin || led.has(tm.id));

  const tagsByTeam = new Map<string, ManagedTag[]>();
  for (const row of tagsRes.data) {
    const usage = (row.task_tags as unknown as { count: number }[])[0]?.count ?? 0;
    const list = tagsByTeam.get(row.team_id) ?? [];
    list.push({ id: row.id, name: row.name, color: row.color, usage });
    tagsByTeam.set(row.team_id, list);
  }
  for (const list of tagsByTeam.values()) list.sort((a, b) => a.name.localeCompare(b.name, "tr"));

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-xl font-semibold">{t.tags.title}</h1>
        <p className="text-sm text-muted-foreground">{t.tags.subtitle}</p>
      </div>
      {teams.map((team) => (
        <TeamTags key={team.id} team={team} tags={tagsByTeam.get(team.id) ?? []} />
      ))}
    </main>
  );
}
