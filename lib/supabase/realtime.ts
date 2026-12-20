import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "./client";

type Client = ReturnType<typeof createClient>;

/**
 * Realtime kanalına kullanıcının oturum anahtarıyla abone olur.
 * Tarayıcı istemcisi oturumu yüklemeden kanala katılırsa abonelik anonim rolle açılır:
 * RLS olayları süzer ve filtreli abonelikler ("user_id=eq.…") reddedilir. Bu yüzden
 * önce oturum anahtarı Realtime bağlantısına verilir, sonra kanal kurulur.
 * Dönen fonksiyon aboneliği kapatır.
 */
export function subscribeAuthed(
  build: (supabase: Client) => RealtimeChannel,
): () => void {
  const supabase = createClient();
  let channel: RealtimeChannel | null = null;
  let cancelled = false;

  supabase.auth
    .getSession()
    .then(async ({ data }) => {
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
    })
    .catch(() => {})
    .finally(() => {
      if (cancelled) return;
      channel = build(supabase).subscribe();
    });

  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}
