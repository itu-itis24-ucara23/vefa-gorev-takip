"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { ChevronDown, Plus } from "lucide-react";
import { WeekLabel } from "./week-picker";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/task/badges";
import { t } from "@/lib/i18n/tr";
import type { TaskStatus } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

export const columnId = (status: TaskStatus) => `column:${status}`;

/** "Tüm haftalar" görünümünde sütun içindeki katlanabilir hafta başlığı */
export function WeekGroupHeader({
  week,
  count,
  collapsed,
  current,
  onToggle,
}: {
  week: string;
  count: number;
  collapsed: boolean;
  current: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      title={collapsed ? t.board.weekGroup.expand : t.board.weekGroup.collapse}
      className="flex w-full items-center gap-1 rounded-md px-1 py-1 text-left text-xs text-muted-foreground outline-none hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <ChevronDown className={cn("size-3.5 shrink-0 transition-transform", collapsed && "-rotate-90")} />
      <span className={cn("truncate", current && "font-medium text-foreground")}>
        <WeekLabel weekStart={week} />
        {current && ` · ${t.board.week.current}`}
      </span>
      <span className="ml-auto tabular-nums">{count}</span>
    </button>
  );
}

export function Column({
  status,
  count,
  taskIds,
  emptyText,
  highlight,
  mobileHidden,
  onQuickAdd,
  children,
}: {
  status: TaskStatus;
  /** 768 px altında yalnızca seçili sekmenin sütunu görünür */
  mobileHidden?: boolean;
  /** Sütundaki toplam kart (katlanmış hafta grupları dahil) */
  count: number;
  /** Ekranda çizilen (sürüklenebilir) kartlar */
  taskIds: string[];
  emptyText: string;
  /** Sürüklenen kart bu sütunun üzerindeyken */
  highlight?: boolean;
  /** Yalnızca görev oluşturabilenlere verilir */
  onQuickAdd?: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef } = useDroppable({ id: columnId(status), data: { status } });

  return (
    <section
      ref={setNodeRef}
      aria-label={t.status[status]}
      className={cn(
        "flex min-h-40 min-w-0 flex-col rounded-xl bg-muted/50 p-2 ring-2 ring-transparent transition-colors",
        highlight && "bg-muted ring-primary/20",
        mobileHidden && "max-md:hidden",
      )}
    >
      {/* Mobilde başlık sekmede yazdığı için gizli */}
      <header className="flex items-center gap-2 px-1 pt-0.5 pb-2 max-md:sr-only">
        <StatusDot status={status} />
        <h2 className="text-sm font-medium">{t.status[status]}</h2>
        <span className="rounded-full bg-background px-1.5 text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      </header>

      <SortableContext id={columnId(status)} items={taskIds} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2">
          {count === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            children
          )}
        </div>
      </SortableContext>

      {onQuickAdd && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 justify-start text-muted-foreground"
          onClick={onQuickAdd}
        >
          <Plus />
          {t.board.quickAdd}
        </Button>
      )}
    </section>
  );
}
