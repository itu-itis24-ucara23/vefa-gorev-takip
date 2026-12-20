"use server";

import { redirect } from "next/navigation";
import { promoteInitialAdmin } from "@/lib/auth";
import { t } from "@/lib/i18n/tr";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export type DevSignInState = { error?: string };

/**
 * Yalnızca geliştirme ortamında: seed kullanıcılarıyla e-posta/şifre girişi.
 * Canlı ortamda (NODE_ENV=production) her zaman reddedilir.
 */
export async function devSignIn(
  _prev: DevSignInState,
  formData: FormData,
): Promise<DevSignInState> {
  if (process.env.NODE_ENV === "production") {
    return { error: t.auth.devLoginDisabled };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: t.auth.devLoginError };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: t.auth.devLoginError };

  await promoteInitialAdmin(data.user.id, data.user.email);
  redirect(safeNext(String(formData.get("next") ?? "")));
}
