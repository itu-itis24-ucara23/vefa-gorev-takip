"use client";

import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/lib/i18n/tr";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { cn } from "@/lib/utils";
import { formatDateTime, formatRelative } from "@/lib/week";

type Notification = {
  id: number;
  task_id: string | null;
  message: string;
  read_at: string | null;
  created_at: string;
};

const LIMIT = 30;

/**
 * Üst çubuktaki bildirim zili. Liste ve okunmamış sayısı doğrudan veritabanından
 * (RLS: yalnızca kendi bildirimleri) okunur; Realtime ile anında güncellenir.
 */
export function NotificationBell({ userId }: { userId: string }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const supabase = createClient();
    const [list, count] = await Promise.all([
      supabase
        .from("notifications")
        .select("id, task_id, message, read_at, created_at")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(LIMIT),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null),
    ]);
    if (list.data) setItems(list.data);
    if (count.count !== null) setUnread(count.count);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 200);
    };

    // İlk yükleme ve sonraki her değişiklikte yeniden okunur.
    refresh();
    const unsubscribe = subscribeAuthed((supabase) =>
      supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          refresh,
        ),
    );

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [userId, load]);

  async function markRead(ids: number[]) {
    if (ids.length === 0) return;
    const readAt = new Date().toISOString();
    setItems((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read_at: n.read_at ?? readAt } : n)));
    setUnread((c) => Math.max(0, c - ids.length));
    const { error } = await createClient()
      .from("notifications")
      .update({ read_at: readAt })
      .in("id", ids)
      .is("read_at", null);
    if (error) {
      toast.error(t.common.error);
      load();
    }
  }

  async function markAllRead() {
    const readAt = new Date().toISOString();
    setItems((list) => list.map((n) => ({ ...n, read_at: n.read_at ?? readAt })));
    setUnread(0);
    const { error } = await createClient()
      .from("notifications")
      .update({ read_at: readAt })
      .eq("user_id", userId)
      .is("read_at", null);
    if (error) {
      toast.error(t.common.error);
      load();
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setNow(new Date());
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={unread > 0 ? `${t.notifications.bell} — ${t.notifications.unread(unread)}` : t.notifications.bell}
          />
        }
      >
        <Bell />
        {unread > 0 && (
          <span
            className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-semibold text-white tabular-nums"
            aria-hidden
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <h2 className="text-sm font-semibold">{t.notifications.title}</h2>
          {unread > 0 && (
            <Button variant="ghost" size="xs" className="ml-auto" onClick={markAllRead}>
              <CheckCheck />
              {t.notifications.markAllRead}
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t.notifications.empty}</p>
        ) : (
          <ul className="max-h-[min(28rem,70vh)] overflow-y-auto py-1">
            {items.map((n) => {
              const isUnread = !n.read_at;
              const body = (
                <>
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      isUnread ? "bg-blue-600" : "bg-transparent",
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span
                      className={cn(
                        "block break-words",
                        isUnread ? "font-semibold text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {n.message}
                    </span>
                    <time
                      dateTime={n.created_at}
                      title={formatDateTime(n.created_at)}
                      className="block text-xs text-muted-foreground"
                    >
                      {formatRelative(n.created_at, now)}
                    </time>
                  </span>
                </>
              );
              const rowClass =
                "flex w-full gap-2 px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted";
              return (
                <li key={n.id}>
                  {n.task_id ? (
                    <Link
                      href={`/tasks/${n.task_id}`}
                      className={rowClass}
                      onClick={() => {
                        if (isUnread) markRead([n.id]);
                        setOpen(false);
                      }}
                    >
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className={rowClass}
                      onClick={() => isUnread && markRead([n.id])}
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
