"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { TagBadge } from "@/components/task/badges";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/lib/i18n/tr";
import type { TeamInfo } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { createTag, deleteTag, updateTag, type TagActionResult } from "./actions";

export type ManagedTag = { id: string; name: string; color: string | null; usage: number };

/** Etiket renk paleti (seed etiketleriyle aynı aile) */
const PALETTE = [
  "#6366f1", "#0ea5e9", "#14b8a6", "#84cc16", "#f59e0b", "#ef4444",
  "#ec4899", "#a855f7", "#64748b", "#2563eb", "#16a34a", "#ea580c",
];

async function run(action: () => Promise<TagActionResult>, success: string): Promise<boolean> {
  try {
    const res = await action();
    if (res.error) {
      toast.error(res.error);
      return false;
    }
    toast.success(success);
    return true;
  } catch {
    toast.error(t.errors.offline);
    return false;
  }
}

export function TeamTags({ team, tags }: { team: TeamInfo; tags: ManagedTag[] }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string | null>(PALETTE[0]);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ManagedTag | null>(null);

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error(t.tags.errors.nameRequired);
    startTransition(async () => {
      if (await run(() => createTag(team.id, name, color), t.tags.added)) setName("");
    });
  }

  function remove() {
    const tag = deleting;
    if (!tag) return;
    startTransition(async () => {
      if (await run(() => deleteTag(tag.id), t.tags.deleted)) setDeleting(null);
    });
  }

  return (
    <section aria-labelledby={`team-${team.id}`} className="space-y-3 rounded-lg border bg-card p-4">
      <h2 id={`team-${team.id}`} className="flex items-center gap-2 font-semibold">
        <span className="size-2.5 rounded-full" style={{ backgroundColor: team.color }} aria-hidden />
        {team.name}
        <span className="text-sm font-normal text-muted-foreground tabular-nums">({tags.length})</span>
      </h2>

      {tags.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground">{t.tags.empty}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {tags.map((tag) =>
            editing === tag.id ? (
              <EditRow key={tag.id} tag={tag} onDone={() => setEditing(null)} />
            ) : (
              <li key={tag.id} className="flex items-center gap-2 px-3 py-2">
                <TagBadge tag={tag} />
                <span className="text-xs text-muted-foreground">{t.tags.usage(tag.usage)}</span>
                <div className="ml-auto flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.tags.rename(tag.name)}
                    title={t.tags.edit}
                    onClick={() => setEditing(tag.id)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    aria-label={t.tags.remove(tag.name)}
                    title={t.common.delete}
                    onClick={() => setDeleting(tag)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}

      <form onSubmit={add} className="flex items-center gap-2">
        <ColorPicker value={color} onChange={setColor} />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.tags.namePlaceholder}
          aria-label={`${team.name}: ${t.tags.namePlaceholder}`}
          maxLength={40}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={pending}>
          <Plus />
          {t.tags.add}
        </Button>
      </form>

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.tags.deleteTitle}</DialogTitle>
            <DialogDescription>
              {deleting && t.tags.deleteConfirm(deleting.name, deleting.usage)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setDeleting(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" disabled={pending} onClick={remove}>
              {t.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EditRow({ tag, onDone }: { tag: ManagedTag; onDone: () => void }) {
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState<string | null>(tag.color);
  const [pending, startTransition] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error(t.tags.errors.nameRequired);
    startTransition(async () => {
      if (await run(() => updateTag(tag.id, name, color), t.tags.saved)) onDone();
    });
  }

  return (
    <li className="px-3 py-2">
      <form onSubmit={save} className="flex items-center gap-2">
        <ColorPicker value={color} onChange={setColor} />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label={t.tags.rename(tag.name)}
          maxLength={40}
          autoFocus
          className="h-8 min-w-0 flex-1"
          onKeyDown={(e) => e.key === "Escape" && onDone()}
        />
        <Button type="submit" size="icon-sm" disabled={pending} aria-label={t.tags.save} title={t.tags.save}>
          <Check />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={pending}
          aria-label={t.common.cancel}
          title={t.common.cancel}
          onClick={onDone}
        >
          <X />
        </Button>
      </form>
    </li>
  );
}

function ColorPicker({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="outline" size="icon-sm" aria-label={t.tags.color} title={t.tags.color} />}
      >
        <span
          className={cn("size-4 rounded-full border", !value && "bg-muted")}
          style={value ? { backgroundColor: value } : undefined}
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto">
        <div className="grid grid-cols-6 gap-1.5">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={value === c}
              onClick={() => {
                onChange(c);
                setOpen(false);
              }}
              className={cn(
                "size-6 rounded-full outline-none ring-offset-2 ring-offset-popover focus-visible:ring-2 focus-visible:ring-ring",
                value === c && "ring-2 ring-foreground",
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="justify-start"
          onClick={() => {
            onChange(null);
            setOpen(false);
          }}
        >
          {t.tags.noColor}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
