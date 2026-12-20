"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { displayName, type CurrentUser } from "@/lib/permissions";

export function UserMenu({ user }: { user: CurrentUser }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t.nav.profileMenu}
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <UserAvatar user={user} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="space-y-1 py-2">
            <div className="text-sm font-medium text-foreground">{displayName(user)}</div>
            <div className="truncate text-xs">{user.email}</div>
            <div className="flex flex-wrap gap-1 pt-1">
              {user.isAdmin && <Badge>{t.roles.admin}</Badge>}
              {user.teams.map((team) => (
                <Badge key={team.id} variant="outline" className="gap-1">
                  <span className="size-2 rounded-full" style={{ backgroundColor: team.color }} />
                  {team.name}
                  {team.role === "leader" && ` · ${t.roles.leader}`}
                </Badge>
              ))}
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => signOut()}>
          <LogOut />
          {t.nav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
