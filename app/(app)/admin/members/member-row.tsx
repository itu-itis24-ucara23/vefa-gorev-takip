"use client";

import { MoreHorizontal } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { displayName, type ProfileStatus, type TeamRole } from "@/lib/permissions";
import { setAdmin, setMemberStatus, setTeamRole, type ActionResult } from "./actions";

export type TeamOption = { id: string; name: string; slug: string; color: string };

export type Member = {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
  status: ProfileStatus;
  createdAt: string;
  roles: Record<string, TeamRole>;
};

type RoleValue = TeamRole | "none";
const ROLE_ITEMS: { value: RoleValue; label: string }[] = [
  { value: "none", label: t.roles.none },
  { value: "member", label: t.roles.member },
  { value: "leader", label: t.roles.leader },
];

export function MemberRow({
  member,
  teams,
  isSelf,
}: {
  member: Member;
  teams: TeamOption[];
  isSelf: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, successMessage?: string) {
    startTransition(async () => {
      const res = await action();
      if (res.error) toast.error(res.error);
      else if (successMessage) toast.success(successMessage);
    });
  }

  const hasTeam = Object.keys(member.roles).length > 0;

  return (
    <li
      className="flex flex-col gap-3 p-3 md:flex-row md:items-center"
      aria-busy={pending}
      data-pending={pending || undefined}
    >
      {/* Kişi */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar user={member} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-medium">{displayName(member)}</span>
            {isSelf && <span className="text-xs text-muted-foreground">({t.members.you})</span>}
            {member.isAdmin && <Badge>{t.roles.admin}</Badge>}
          </div>
          <div className="truncate text-xs text-muted-foreground">{member.email}</div>
          {member.status === "active" && !hasTeam && !member.isAdmin && (
            <div className="text-xs text-amber-600">{t.members.noTeamHint}</div>
          )}
        </div>
      </div>

      {/* Ekip rolleri */}
      {member.status !== "disabled" && (
        <div className="flex flex-wrap gap-2">
          {teams.map((team) => (
            <label key={team.id} className="flex items-center gap-1.5 text-xs">
              <span className="flex items-center gap-1 text-muted-foreground">
                <span className="size-2 rounded-full" style={{ backgroundColor: team.color }} />
                {team.name}
              </span>
              <Select<RoleValue>
                items={ROLE_ITEMS}
                value={member.roles[team.id] ?? "none"}
                disabled={pending}
                onValueChange={(value) => {
                  if (!value) return;
                  run(
                    () => setTeamRole(member.id, team.id, value === "none" ? null : value),
                    t.members.teamUpdated,
                  );
                }}
              >
                <SelectTrigger size="sm" className="w-20" aria-label={`${team.name} rolü`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          ))}
        </div>
      )}

      {/* İşlemler */}
      <div className="flex items-center gap-2 md:justify-end">
        {member.status === "pending" && (
          <>
            <Button
              size="sm"
              disabled={pending}
              title={!hasTeam ? t.members.approveWithoutTeam : undefined}
              onClick={() => run(() => setMemberStatus(member.id, "active"), t.members.approved)}
            >
              {t.members.approve}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => setMemberStatus(member.id, "disabled"), t.members.disabled)}
            >
              {t.members.reject}
            </Button>
          </>
        )}

        {member.status === "disabled" && (
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => setMemberStatus(member.id, "active"), t.members.reactivated)}
          >
            {t.members.reactivate}
          </Button>
        )}

        {member.status === "active" && !isSelf && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button size="icon-sm" variant="ghost" aria-label={t.members.actions} />}
              disabled={pending}
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onClick={() =>
                  run(() => setAdmin(member.id, !member.isAdmin), t.members.adminUpdated)
                }
              >
                {member.isAdmin ? t.members.removeAdmin : t.members.makeAdmin}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => run(() => setMemberStatus(member.id, "disabled"), t.members.disabled)}
              >
                {t.members.disable}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
