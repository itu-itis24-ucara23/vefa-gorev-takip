"use client";

import { useState, useTransition } from "react";
import { LinksEditor } from "@/components/task/links-editor";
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
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n/tr";

export type OutputValues = { outputNote: string; outputLinks: string[] };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Görevde zaten çıktı varsa önceden dolu gelir */
  initial: OutputValues;
  submitLabel: string;
  /** false ise çıktı boş bırakılabilir (tamamlanmamış görevde çıktı düzenleme) */
  required?: boolean;
  /** Hata mesajı döndürürse dialog açık kalır */
  onSubmit: (values: OutputValues) => Promise<string | null>;
};

/** Çıktı / sonuç notu + linkler. "Tamamlandı" için en az biri zorunlu. */
export function DoneDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.open && <DoneForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function DoneForm({ onOpenChange, initial, submitLabel, required = true, onSubmit }: Props) {
  const [note, setNote] = useState(initial.outputNote);
  const [links, setLinks] = useState<string[]>(initial.outputLinks);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanLinks = links.map((l) => l.trim()).filter(Boolean);
    if (required && !note.trim() && cleanLinks.length === 0) {
      return setError(t.task.errors.outputRequired);
    }
    setError(null);
    startTransition(async () => {
      const err = await onSubmit({ outputNote: note, outputLinks: cleanLinks });
      if (err) setError(err);
      else onOpenChange(false);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{t.task.doneDialog.title}</DialogTitle>
        <DialogDescription>{t.task.doneDialog.description}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="output-note">{t.task.fields.outputNote}</Label>
        <Textarea
          id="output-note"
          autoFocus
          rows={3}
          value={note}
          placeholder={t.task.placeholders.outputNote}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label>{t.task.fields.outputLinks}</Label>
        <LinksEditor value={links} onChange={setLinks} disabled={pending} />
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
