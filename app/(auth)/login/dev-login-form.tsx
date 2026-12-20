"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { devSignIn, type DevSignInState } from "@/app/auth/actions";
import { t } from "@/lib/i18n/tr";

export function DevLoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<DevSignInState, FormData>(devSignIn, {});

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <Label htmlFor="email">{t.auth.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" placeholder="kaptan@vefa.dev" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">{t.auth.password}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" variant="secondary" className="w-full" disabled={pending}>
        {t.auth.devLoginButton}
      </Button>
      <p className="text-xs text-muted-foreground">{t.auth.devLoginHint}</p>
    </form>
  );
}
