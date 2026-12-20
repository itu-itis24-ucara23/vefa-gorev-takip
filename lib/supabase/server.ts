import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";

/**
 * Server Component, Server Action ve Route Handler'larda kullanılan Supabase istemcisi.
 * Her istek için yeniden oluşturulmalı (istekler arasında paylaşılmaz).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component içinden çağrıldıysa cookie yazılamaz; oturum
            // yenilemesi proxy.ts tarafından yapıldığı için güvenle yok sayılır.
          }
        },
      },
    },
  );
}
