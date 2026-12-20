"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { WeekPicker } from "@/components/board/week-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { displayName } from "@/lib/permissions";
import { createTask, updateTask } from "@/lib/tasks/actions";
import { STATUSES, type TaskStatus, type TeamInfo, type TeamOptions } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { currentWeekStart } from "@/lib/week";
import { StatusDot, TagBadge } from "./badges";
import { LinksEditor } from "./links-editor";

export type TaskFormValues = {
  teamId: string;
  title: string;
  description: string;
  assigneeIds: string[];
  tagIds: string[];
  dueDate: string;
  weekStart: string;
  status: TaskStatus;
  waitingNote: string;
  outputNote: string;
  outputLinks: string[];
};

export function emptyTaskValues(partial: Partial<TaskFormValues> = {}): TaskFormValues {
  return {
    teamId: "",
    title: "",
    description: "",
    assigneeIds: [],
    tagIds: [],
    dueDate: "",
    weekStart: currentWeekStart(),
    status: "not_started",
    waitingNote: "",
    outputNote: "",
    outputLinks: [],
    ...partial,
  };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: TeamOptions;
  /** Kullanıcının görev açıp düzenleyebildiği ekipler (admin: hepsi, lider: liderliğini yaptıkları) */
  manageableTeams: TeamInfo[];
  initial: TaskFormValues;
  /** Verilirse düzenleme modu */
  taskId?: string;
  onSaved?: (taskId: string) => void;
};

export function TaskFormDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        {/* Dialog her açıldığında form durumunu sıfırdan başlatır */}
        {props.open && <TaskFormBody {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function TaskFormBody({ onOpenChange, options, manageableTeams, initial, taskId, onSaved }: Props) {
  const isEdit = !!taskId;
  const [values, setValues] = useState<TaskFormValues>(() => ({
    ...initial,
    teamId: initial.teamId || (manageableTeams.length === 1 ? manageableTeams[0].id : ""),
  }));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const members = (options.membersByTeam[values.teamId] ?? []).filter(
    (m) => m.active || values.assigneeIds.includes(m.id),
  );
  const tags = options.tagsByTeam[values.teamId] ?? [];

  function set<K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function setTeam(teamId: string) {
    const memberIds = new Set((options.membersByTeam[teamId] ?? []).map((m) => m.id));
    const tagIds = new Set((options.tagsByTeam[teamId] ?? []).map((tg) => tg.id));
    setValues((v) => ({
      ...v,
      teamId,
      // Atananlar ve etiketler yalnızca seçili ekibe ait olabilir
      assigneeIds: v.assigneeIds.filter((id) => memberIds.has(id)),
      tagIds: v.tagIds.filter((id) => tagIds.has(id)),
    }));
  }

  function toggle(key: "assigneeIds" | "tagIds", id: string, on: boolean) {
    setValues((v) => ({
      ...v,
      [key]: on ? [...v[key], id] : v[key].filter((x) => x !== id),
    }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!values.title.trim()) return setError(t.task.errors.titleRequired);
    if (!values.teamId) return setError(t.task.errors.teamRequired);
    if (!isEdit && values.status === "waiting" && !values.waitingNote.trim()) {
      return setError(t.task.errors.waitingNoteRequired);
    }
    if (
      !isEdit &&
      values.status === "done" &&
      !values.outputNote.trim() &&
      !values.outputLinks.some((l) => l.trim())
    ) {
      return setError(t.task.errors.outputRequired);
    }

    const base = {
      teamId: values.teamId,
      title: values.title,
      description: values.description,
      assigneeIds: values.assigneeIds,
      tagIds: values.tagIds,
      dueDate: values.dueDate || null,
      weekStart: values.weekStart,
    };

    startTransition(async () => {
      const res = isEdit
        ? await updateTask(taskId, base)
        : await createTask({
            ...base,
            status: values.status,
            waitingNote: values.waitingNote,
            outputNote: values.outputNote,
            outputLinks: values.outputLinks,
          });
      if (res.error) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(isEdit ? t.task.updated : t.task.created);
      onOpenChange(false);
      if (res.id) onSaved?.(res.id);
    });
  }

  const teamItems = manageableTeams.map((tm) => ({ value: tm.id, label: tm.name }));
  const statusItems = STATUSES.map((s) => ({ value: s, label: t.status[s] }));

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{isEdit ? t.task.editTitle : t.task.newTitle}</DialogTitle>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="task-title">{t.task.fields.title} *</Label>
        <Input
          id="task-title"
          autoFocus
          required
          maxLength={200}
          value={values.title}
          placeholder={t.task.placeholders.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="task-description">{t.task.fields.description}</Label>
        <Textarea
          id="task-description"
          rows={3}
          value={values.description}
          placeholder={t.task.placeholders.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>{t.task.fields.team} *</Label>
          <Select
            items={teamItems}
            value={values.teamId || null}
            onValueChange={(value) => value && setTeam(value)}
          >
            <SelectTrigger className="w-full" aria-label={t.task.fields.team}>
              <SelectValue placeholder={t.common.select} />
            </SelectTrigger>
            <SelectContent>
              {manageableTeams.map((tm) => (
                <SelectItem key={tm.id} value={tm.id}>
                  <span className="size-2 rounded-full" style={{ backgroundColor: tm.color }} />
                  {tm.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="task-due">{t.task.fields.dueDate}</Label>
          <Input
            id="task-due"
            type="date"
            value={values.dueDate}
            onChange={(e) => set("dueDate", e.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label>{t.task.fields.week}</Label>
        <WeekPicker
          value={values.weekStart}
          onChange={(w) => set("weekStart", w)}
          className="w-fit rounded-lg border px-1 py-0.5"
        />
      </div>

      {values.teamId && (
        <>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{t.task.fields.assignees}</legend>
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.task.noMembers}</p>
            ) : (
              <div className="grid max-h-44 gap-0.5 overflow-y-auto rounded-lg border p-1 sm:grid-cols-2">
                {members.map((m) => (
                  <label
                    key={m.id}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted"
                  >
                    <Checkbox
                      checked={values.assigneeIds.includes(m.id)}
                      onCheckedChange={(checked) => toggle("assigneeIds", m.id, checked)}
                    />
                    <UserAvatar user={m} size="sm" />
                    <span className="truncate text-sm">{displayName(m)}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{t.task.fields.tags}</legend>
            {tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.task.noTags}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const on = values.tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle("tagIds", tag.id, !on)}
                      className={cn(
                        "flex items-center gap-1 rounded-md p-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        on ? "ring-2 ring-primary" : "opacity-60 hover:opacity-100",
                      )}
                    >
                      <TagBadge tag={tag} />
                      {on && <Check className="mr-0.5 size-3" />}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        </>
      )}

      {!isEdit && (
        <>
          <div className="grid gap-1.5">
            <Label>{t.task.fields.initialStatus}</Label>
            <Select
              items={statusItems}
              value={values.status}
              onValueChange={(value) => value && set("status", value as TaskStatus)}
            >
              <SelectTrigger className="w-full sm:w-56" aria-label={t.task.fields.initialStatus}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    <StatusDot status={s} />
                    {t.status[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {values.status === "waiting" && (
            <div className="grid gap-1.5">
              <Label htmlFor="task-waiting">{t.task.fields.waitingNote} *</Label>
              <Textarea
                id="task-waiting"
                rows={2}
                value={values.waitingNote}
                placeholder={t.task.placeholders.waitingNote}
                onChange={(e) => set("waitingNote", e.target.value)}
              />
            </div>
          )}

          {values.status === "done" && (
            <div className="grid gap-3 rounded-lg border border-green-200 bg-green-50/50 p-3">
              <p className="text-xs text-muted-foreground">{t.task.doneDialog.description}</p>
              <div className="grid gap-1.5">
                <Label htmlFor="task-output">{t.task.fields.outputNote}</Label>
                <Textarea
                  id="task-output"
                  rows={2}
                  value={values.outputNote}
                  placeholder={t.task.placeholders.outputNote}
                  onChange={(e) => set("outputNote", e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>{t.task.fields.outputLinks}</Label>
                <LinksEditor value={values.outputLinks} onChange={(l) => set("outputLinks", l)} />
              </div>
            </div>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t.common.loading : isEdit ? t.common.save : t.task.create}
        </Button>
      </DialogFooter>
    </form>
  );
}
