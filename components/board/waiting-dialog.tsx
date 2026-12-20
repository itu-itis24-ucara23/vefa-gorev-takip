"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n/tr";
import { listBlockCandidates } from "@/lib/tasks/actions";
import type { TaskRef } from "@/lib/tasks/types";

export type WaitingValues = { waitingNote: string; blockedByTaskId: string | null };

const NONE = "__none";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
  initial: WaitingValues;
  /** Mevcut bağlı görev (aday listesinde olmasa da seçili görünsün) */
  currentBlockedBy?: TaskRef | null;
  submitLabel: string;
  /** Hata mesajı döndürürse dialog açık kalır */
  onSubmit: (values: WaitingValues) => Promise<string | null>;
};

/** "Bu görev neyi bekliyor?" — zorunlu not + isteğe bağlı bağlı görev */
export function WaitingDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.open && <WaitingForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function WaitingForm({ onOpenChange, taskId, initial, currentBlockedBy, submitLabel, onSubmit }: Props) {
  const [note, setNote] = useState(initial.waitingNote);
  const [blockedBy, setBlockedBy] = useState<string>(initial.blockedByTaskId ?? NONE);
  const [candidates, setCandidates] = useState<TaskRef[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    listBlockCandidates(taskId).then((list) => {
      if (!cancelled) setCandidates(list);
    });
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  const options = [...(candidates ?? [])];
  if (currentBlockedBy && !options.some((c) => c.id === currentBlockedBy.id)) {
    options.unshift(currentBlockedBy);
  }
  const items = [
    { value: NONE, label: t.task.noBlockedBy },
    ...options.map((c) => ({ value: c.id, label: c.title })),
  ];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return setError(t.task.errors.waitingNoteRequired);
    setError(null);
    startTransition(async () => {
      const err = await onSubmit({
        waitingNote: note,
        blockedByTaskId: blockedBy === NONE ? null : blockedBy,
      });
      if (err) setError(err);
      else onOpenChange(false);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{t.task.waitingDialog.title}</DialogTitle>
        <DialogDescription>{t.task.waitingDialog.description}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="waiting-note" className="sr-only">
          {t.task.fields.waitingNote}
        </Label>
        <Textarea
          id="waiting-note"
          autoFocus
          rows={3}
          value={note}
          placeholder={t.task.placeholders.waitingNote}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label>{t.task.fields.blockedBy}</Label>
        <Select items={items} value={blockedBy} onValueChange={(v) => setBlockedBy(v ?? NONE)}>
          <SelectTrigger className="w-full" aria-label={t.task.fields.blockedBy}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <span className="truncate">{item.label}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t.common.loading : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
