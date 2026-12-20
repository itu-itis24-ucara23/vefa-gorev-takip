"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ALL_WEEKS } from "@/lib/board-filters";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n/tr";
import { addWeeks, currentWeekStart, formatWeekRange, isoWeekNumber } from "@/lib/week";

export function WeekLabel({ weekStart }: { weekStart: string }) {
  return (
    <>
      {formatWeekRange(weekStart)}{" "}
      <span className="text-muted-foreground">({t.board.week.number(isoWeekNumber(weekStart))})</span>
    </>
  );
}

/**
 * ‹ 15–21 Aralık 2026 (Hafta 51) › + "Bu hafta" (+ isteğe bağlı "Tüm haftalar").
 * `allowAll` ile değer "all" olabilir; o durumda oklar bu haftadan başlar.
 */
export function WeekPicker({
  value,
  onChange,
  showThisWeek = true,
  allowAll = false,
  disabled,
  className,
}: {
  value: string;
  onChange: (weekStart: string) => void;
  showThisWeek?: boolean;
  allowAll?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const thisWeek = currentWeekStart();
  const isAll = value === ALL_WEEKS;
  const base = isAll ? thisWeek : value;

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t.board.week.previous}
        disabled={disabled}
        onClick={() => onChange(addWeeks(base, -1))}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-0 text-center text-sm whitespace-nowrap tabular-nums">
        {isAll ? t.board.week.allWeeks : <WeekLabel weekStart={value} />}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t.board.week.next}
        disabled={disabled}
        onClick={() => onChange(addWeeks(base, 1))}
      >
        <ChevronRight />
      </Button>
      {showThisWeek && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || value === thisWeek}
          onClick={() => onChange(thisWeek)}
        >
          {t.board.week.thisWeek}
        </Button>
      )}
      {allowAll && (
        <Button
          type="button"
          variant={isAll ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={isAll}
          disabled={disabled}
          onClick={() => onChange(isAll ? thisWeek : ALL_WEEKS)}
        >
          {t.board.week.allWeeks}
        </Button>
      )}
    </div>
  );
}
