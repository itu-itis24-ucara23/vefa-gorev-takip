import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { getCurrentUser } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import type { Metadata } from "next";
import { safeNext } from "@/lib/safe-next";
import { DevLoginForm } from "./dev-login-form";
import { GoogleSignInButton } from "./google-sign-in-button";

export const metadata: Metadata = { title: t.auth.signInTitle };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const hasError = params.error === "auth";

  const user = await getCurrentUser();
  if (user) redirect(user.status === "active" ? next : "/pending");

  const showDevLogin = process.env.NODE_ENV !== "production";

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl">{t.auth.signInTitle}</CardTitle>
        <CardDescription>{t.auth.signInSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasError && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t.auth.signInError}
          </p>
        )}
        <GoogleSignInButton next={next} />

        {showDevLogin && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />
              {t.auth.devLoginTitle}
              <Separator className="flex-1" />
            </div>
            <DevLoginForm next={next} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
