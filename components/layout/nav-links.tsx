"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { t } from "@/lib/i18n/tr";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string };

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const isActive = (item: NavItem) => pathname === item.href || pathname.startsWith(item.href + "/");
  const current = items.find(isActive);

  return (
    <>
      {/* Masaüstü: yan yana linkler */}
      <nav className="flex items-center gap-1 text-sm max-md:hidden">
        {items.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1.5 whitespace-nowrap text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                active && "bg-muted font-medium text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Mobil: geçerli sayfa adı + açılır menü */}
      <nav className="md:hidden" aria-label={t.nav.menu}>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1 px-2" />}>
            {current?.label ?? t.nav.menu}
            <ChevronDown className="text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            {items.map((item) => (
              <DropdownMenuItem
                key={item.href}
                render={<Link href={item.href} aria-current={isActive(item) ? "page" : undefined} />}
                className={cn(isActive(item) && "font-medium")}
              >
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </>
  );
}
