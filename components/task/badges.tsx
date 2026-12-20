import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/tr";
import type { TagInfo, TaskStatus, TeamInfo } from "@/lib/tasks/types";
import { dueState, formatShortDate } from "@/lib/week";

/** Durum renkleri: gri / mavi / sarı / yeşil */
export const STATUS_STYLE: Record<TaskStatus, { dot: string; badge: string }> = {
  not_started: { dot: "bg-slate-400", badge: "bg-slate-100 text-slate-700" },
  in_progress: { dot: "bg-blue-500", badge: "bg-blue-100 text-blue-700" },
  waiting: { dot: "bg-amber-500", badge: "bg-amber-100 text-amber-800" },
  done: { dot: "bg-green-600", badge: "bg-green-100 text-green-800" },
};

export function StatusDot({ status, className }: { status: TaskStatus; className?: string }) {
  return <span className={cn("size-2 shrink-0 rounded-full", STATUS_STYLE[status].dot, className)} />;
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-xs font-medium",
        STATUS_STYLE[status].badge,
      )}
    >
      <StatusDot status={status} />
      {t.status[status]}
    </span>
  );
}

export function TeamBadge({ team, className }: { team: Pick<TeamInfo, "name" | "color">; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full border px-1.5 text-[11px] font-medium",
        className,
      )}
      style={{
        color: `color-mix(in srgb, ${team.color} 80%, black)`,
        borderColor: `color-mix(in srgb, ${team.color} 35%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${team.color} 8%, transparent)`,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: team.color }} />
      {team.name}
    </span>
  );
}

export function TagBadge({ tag, className }: { tag: Pick<TagInfo, "name" | "color">; className?: string }) {
  const color = tag.color ?? "#64748b";
  return (
    <span
      className={cn(
        "inline-flex h-5 max-w-full items-center truncate rounded px-1.5 text-[11px] font-medium",
        className,
      )}
      style={{
        color: `color-mix(in srgb, ${color} 75%, black)`,
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
      }}
    >
      {tag.name}
    </span>
  );
}

/** Teslim tarihi: geçmişse kırmızı, 2 gün veya daha az kaldıysa turuncu (bitmiş görevlerde renksiz). */
export function DueDate({
  date,
  done,
  className,
  long,
}: {
  date: string;
  done?: boolean;
  className?: string;
  long?: boolean;
}) {
  const state = done ? "normal" : dueState(date);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs tabular-nums",
        state === "overdue" && "font-medium text-red-600",
        state === "soon" && "font-medium text-orange-600",
        state === "normal" && "text-muted-foreground",
        className,
      )}
      title={state === "overdue" ? t.board.card.overdue : t.board.card.due}
    >
      <CalendarDays className="size-3.5" />
      {formatShortDate(date)}
      {long && state === "overdue" && <span>· {t.board.card.overdue}</span>}
    </span>
  );
}
