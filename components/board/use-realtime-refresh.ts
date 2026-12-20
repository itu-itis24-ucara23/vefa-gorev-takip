"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { subscribeAuthed } from "@/lib/supabase/realtime";

const TABLES = ["tasks", "task_assignees", "task_tags"] as const;

/**
 * Görevlerde bir değişiklik olunca (başka bir kullanıcı kart taşıdığında vb.) sayfanın
 * sunucu verisini yeniler. Olaylar RLS'e göre süzülür; veri yine sunucudan RLS ile gelir.
 * Arka arkaya gelen olaylar tek bir yenilemede birleştirilir.
 */
export function useRealtimeRefresh(channelName: string) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    const unsubscribe = subscribeAuthed((supabase) => {
      let channel = supabase.channel(channelName);
      for (const table of TABLES) {
        channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
      }
      return channel;
    });

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [router, channelName]);
}
