"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useRealtimeRefresh } from "@/components/board/use-realtime-refresh";
import { WeekPicker } from "@/components/board/week-picker";

/** Özet panelinin hafta seçicisi (URL'de ?week=) + Realtime ile canlı yenileme. */
export function DashboardWeekPicker({ week }: { week: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useRealtimeRefresh("dashboard");

  return (
    <WeekPicker
      value={week}
      disabled={pending}
      className="rounded-lg border bg-background px-1 py-0.5"
      onChange={(next) => startTransition(() => router.push(`/dashboard?week=${next}`))}
    />
  );
}
