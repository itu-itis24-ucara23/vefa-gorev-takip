import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Her istekte Supabase oturumunu yeniler (token refresh) ve cookie'leri
 * yanıta yazar. proxy.ts tarafından çağrılır.
 *
 * Not: Bu yalnızca oturum tazeleme içindir. Yetki kontrolleri veritabanında
 * RLS ile yapılır; sayfa bazlı yönlendirmeler Aşama 3'te eklenecek.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // createServerClient ile bu çağrı arasına kod koyma: getClaims() token'ı
  // doğrular ve gerekirse yeniler.
  const { data } = await supabase.auth.getClaims();

  return { response, claims: data?.claims ?? null };
}
