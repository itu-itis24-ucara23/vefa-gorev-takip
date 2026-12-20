import { Plane } from "lucide-react";
import Link from "next/link";
import { canManageMembers, canManageTags, canSeeDashboard, type CurrentUser } from "@/lib/permissions";
import { t } from "@/lib/i18n/tr";
import { NavLinks, type NavItem } from "./nav-links";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";

export function TopBar({ user }: { user: CurrentUser }) {
  // Kullanıcının erişebildiği sayfalar (asıl kontrol sayfaların kendisinde ve RLS'te)
  const items: NavItem[] = [
    { href: "/board", label: t.nav.board },
    { href: "/my", label: t.nav.my },
  ];
  if (canSeeDashboard(user)) items.push({ href: "/dashboard", label: t.nav.dashboard });
  if (canManageTags(user)) items.push({ href: "/settings/tags", label: t.nav.tags });
  if (canManageMembers(user)) items.push({ href: "/admin/members", label: t.nav.members });

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-screen-2xl items-center gap-4 px-4">
        <Link href="/board" className="flex items-center gap-2 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Plane className="size-4" />
          </span>
          <span className="hidden sm:inline">{t.app.shortName}</span>
        </Link>
        <NavLinks items={items} />
        <div className="ml-auto flex items-center gap-2">
          <NotificationBell userId={user.id} />
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
