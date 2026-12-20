import { Ban, Hourglass } from "lucide-react";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { signOut } from "@/app/auth/actions";
import { requireUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";

export const metadata: Metadata = { title: t.auth.pendingTitle };

export default async function PendingPage() {
  const user = await requireUser();
  if (user.status === "active") redirect("/board");

  const disabled = user.status === "disabled";
  const Icon = disabled ? Ban : Hourglass;

  return (
    <Card>
      <CardHeader className="items-center text-center">
        <span className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <Icon className="size-6" />
        </span>
        <CardTitle className="text-lg">
          {disabled ? t.auth.disabledTitle : t.auth.pendingTitle}
        </CardTitle>
        <CardDescription>{disabled ? t.auth.disabledBody : t.auth.pendingBody}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-center text-sm text-muted-foreground">
          {t.auth.signedInAs} <span className="font-medium text-foreground">{user.email}</span>
        </p>
        <div className="flex gap-2">
          {!disabled && (
            // Tam sayfa yenileme: onay durumu sunucudan tekrar okunur
            <Button variant="outline" className="flex-1" nativeButton={false} render={<a href="/pending" />}>
              {t.auth.checkAgain}
            </Button>
          )}
          <form action={signOut} className="flex-1">
            <Button type="submit" variant="ghost" className="w-full">
              {t.nav.signOut}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
