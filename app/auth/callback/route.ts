import { NextResponse, type NextRequest } from "next/server";
import { promoteInitialAdmin } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

/** Google OAuth dönüşü: kodu oturuma çevirir, ilk admini yükseltir, yönlendirir. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await promoteInitialAdmin(data.user.id, data.user.email);
      return NextResponse.redirect(`${origin}${next}`);
    }
    console.error("OAuth callback hatası:", error?.message);
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
