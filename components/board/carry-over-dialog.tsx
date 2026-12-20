"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { StatusBadge, TeamBadge } from "@/components/task/badges";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/lib/i18n/tr";
import { moveTasksToNextWeek } from "@/lib/tasks/actions";
import type { BoardTask, TeamInfo } from "@/lib/tasks/types";
import { addWeeks, formatWeekRange } from "@/lib/week";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  week: string;
  /** O haftanın, kullanıcının yönettiği ekiplerdeki bitmemiş görevleri */
  tasks: BoardTask[];
  teamsById: Map<string, TeamInfo>;
  showTeam: boolean;
};

/** Onay ekranı: bitmemiş görevler listelenir, seçilenler sonraki haftaya alınır. */
export function CarryOverDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        {props.open && <CarryOverForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function CarryOverForm({ onOpenChange, week, tasks, teamsById, showTeam }: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(tasks.map((x) => x.id)));
  const [pending, startTransition] = useTransition();
  const nextWeek = addWeeks(week, 1);

  function toggle(id: string, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function submit() {
    startTransition(async () => {
      const res = await moveTasksToNextWeek([...selected], week);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(t.board.carryOver.moved(res.count ?? 0));
      onOpenChange(false);
    });
  }

  const allSelected = selected.size === tasks.length;

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{t.board.carryOver.title}</DialogTitle>
        <DialogDescription>
          {t.board.carryOver.description(formatWeekRange(week), formatWeekRange(nextWeek))}
        </DialogDescription>
      </DialogHeader>

      {tasks.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          {t.board.carryOver.none}
        </p>
      ) : (
        <div className="grid gap-1">
          <label className="flex cursor-pointer items-center gap-2 border-b px-1.5 pb-2 text-sm font-medium">
            <Checkbox
              checked={allSelected}
              indeterminate={!allSelected && selected.size > 0}
              onCheckedChange={(on) => setSelected(on ? new Set(tasks.map((x) => x.id)) : new Set())}
            />
            {t.board.carryOver.selectAll}
          </label>
          <ul className="max-h-80 overflow-y-auto">
            {tasks.map((task) => {
              const team = teamsById.get(task.teamId);
              return (
                <li key={task.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 hover:bg-muted">
                    <Checkbox
                      checked={selected.has(task.id)}
                      onCheckedChange={(on) => toggle(task.id, on)}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{task.title}</span>
                    {showTeam && team && <TeamBadge team={team} />}
                    <StatusBadge status={task.status} />
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">{t.board.carryOver.onlyManageable}</p>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
          {t.common.cancel}
        </Button>
        <Button disabled={pending || selected.size === 0} onClick={submit}>
          {pending ? t.common.loading : t.board.carryOver.submit(selected.size)}
        </Button>
      </DialogFooter>
    </div>
  );
}
