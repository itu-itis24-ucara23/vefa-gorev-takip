"use client";

import {
  ExternalLink,
  Hourglass,
  Link as LinkIcon,
  Link2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { DoneDialog, type OutputValues } from "@/components/board/done-dialog";
import { WaitingDialog, type WaitingValues } from "@/components/board/waiting-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { canManageTeam, displayName, type CurrentUser } from "@/lib/permissions";
import { deleteTask, updateTaskProgress, type ProgressInput } from "@/lib/tasks/actions";
import {
  STATUSES,
  type Person,
  type TaskDetail as TaskDetailData,
  type TaskHistory,
  type TaskStatus,
  type TeamOptions,
} from "@/lib/tasks/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatDateTime, formatLongDate, formatWeekRange, isoWeekNumber } from "@/lib/week";
import { DueDate, StatusBadge, StatusDot, TagBadge, TeamBadge } from "./badges";
import { emptyTaskValues, TaskFormDialog } from "./task-form";
import { TaskHistoryList } from "./task-history";

type Props = {
  task: TaskDetailData;
  people: Person[];
  history: TaskHistory;
  options: TeamOptions;
  viewer: CurrentUser;
  /** Başlığı sheet/dialog başlığı olarak çizmek için */
  renderTitle?: (title: string) => React.ReactNode;
  /** Board'daki drawer'da "Tam sayfada aç" bağlantısı gösterilir */
  showOpenFull?: boolean;
  onDeleted: () => void;
};

export function TaskDetail({
  task,
  people,
  history,
  options,
  viewer,
  renderTitle,
  showOpenFull,
  onDeleted,
}: Props) {
  const [dialog, setDialog] = useState<null | "waiting" | "done" | "output" | "edit" | "delete">(null);
  const [pending, startTransition] = useTransition();

  const canManage = canManageTeam(viewer, task.teamId);
  const canProgress = canManage || task.assigneeIds.includes(viewer.id);

  const team = options.teams.find((tm) => tm.id === task.teamId);
  const tagMap = new Map((options.tagsByTeam[task.teamId] ?? []).map((tg) => [tg.id, tg]));
  const tags = task.tagIds.flatMap((id) => tagMap.get(id) ?? []);
  const manageableTeams = options.teams.filter((tm) => canManageTeam(viewer, tm.id));
  const isDone = task.status === "done";
  const hasOutput = !!task.outputNote?.trim() || task.outputLinks.length > 0;

  async function saveProgress(overrides: Partial<ProgressInput>): Promise<string | null> {
    const res = await updateTaskProgress(task.id, {
      status: task.status,
      waitingNote: task.waitingNote ?? "",
      blockedByTaskId: task.blockedBy?.id ?? null,
      outputNote: task.outputNote ?? "",
      outputLinks: task.outputLinks,
      ...overrides,
    });
    if (res.error) {
      toast.error(res.error);
      return res.error;
    }
    toast.success(t.task.saved);
    return null;
  }

  function changeStatus(status: TaskStatus) {
    if (status === task.status) return;
    if (status === "waiting") return setDialog("waiting");
    if (status === "done") return setDialog("done");
    startTransition(async () => {
      await saveProgress({ status });
    });
  }

  function remove() {
    startTransition(async () => {
      const res = await deleteTask(task.id);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(t.task.deleted);
      setDialog(null);
      onDeleted();
    });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tasks/${task.id}`);
      toast.success(t.task.linkCopied);
    } catch {
      toast.error(t.common.error);
    }
  }

  const statusItems = STATUSES.map((s) => ({ value: s, label: t.status[s] }));
  const waitingInitial: WaitingValues = {
    waitingNote: task.waitingNote ?? "",
    blockedByTaskId: task.blockedBy?.id ?? null,
  };
  const outputInitial: OutputValues = {
    outputNote: task.outputNote ?? "",
    outputLinks: task.outputLinks,
  };

  return (
    <div className="space-y-5" aria-busy={pending}>
      {/* Başlık */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 pr-8">
          {team && <TeamBadge team={team} />}
          <div className="ml-auto flex items-center gap-1">
            {showOpenFull && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.task.openFull}
                title={t.task.openFull}
                nativeButton={false}
                render={<Link href={`/tasks/${task.id}`} />}
              >
                <ExternalLink />
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon-sm" aria-label={t.members.actions} />}
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={copyLink}>
                  <LinkIcon />
                  {t.task.copyLink}
                </DropdownMenuItem>
                {canManage && (
                  <>
                    <DropdownMenuItem onClick={() => setDialog("edit")}>
                      <Pencil />
                      {t.task.edit}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDialog("delete")}>
                      <Trash2 />
                      {t.task.deleteTitle}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {renderTitle ? (
          renderTitle(task.title)
        ) : (
          <h1 className="text-xl font-semibold break-words">{task.title}</h1>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {canProgress ? (
            <Select
              items={statusItems}
              value={task.status}
              disabled={pending}
              onValueChange={(value) => value && changeStatus(value as TaskStatus)}
            >
              <SelectTrigger size="sm" aria-label={t.task.fields.status}>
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
          ) : (
            <StatusBadge status={task.status} />
          )}
          {canManage && (
            <Button variant="outline" size="sm" onClick={() => setDialog("edit")}>
              <Pencil />
              {t.task.edit}
            </Button>
          )}
        </div>
        {!canProgress && <p className="text-xs text-muted-foreground">{t.task.readOnlyHint}</p>}
      </div>

      {/* Bekleme bölümü */}
      {task.status === "waiting" && (
        <section className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-center gap-2">
            <Hourglass className="size-4 text-amber-700" />
            <h3 className="text-sm font-medium text-amber-900">{t.task.waitingBox}</h3>
            {canProgress && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="ml-auto"
                aria-label={t.task.editWaiting}
                title={t.task.editWaiting}
                onClick={() => setDialog("waiting")}
              >
                <Pencil />
              </Button>
            )}
          </div>
          <p className="text-sm whitespace-pre-wrap text-amber-950">{task.waitingNote}</p>
          {task.blockedBy && (
            <p className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-amber-800">{t.task.blockedByLabel}:</span>
              <Link href={`/tasks/${task.blockedBy.id}`} className="font-medium underline underline-offset-2">
                {task.blockedBy.title}
              </Link>
              <StatusBadge status={task.blockedBy.status} />
            </p>
          )}
        </section>
      )}

      {/* Çıktı bölümü */}
      <section
        className={cn(
          "space-y-2 rounded-lg border p-3",
          isDone && hasOutput ? "border-green-300 bg-green-50" : "bg-muted/30",
        )}
      >
        <div className="flex items-center gap-2">
          <Paperclip className={cn("size-4", isDone && hasOutput ? "text-green-700" : "text-muted-foreground")} />
          <h3 className="text-sm font-medium">{t.task.outputBox}</h3>
          {canProgress && (
            <Button
              variant="ghost"
              size="xs"
              className="ml-auto"
              onClick={() => setDialog("output")}
            >
              <Pencil />
              {hasOutput ? t.task.editOutput : t.task.addOutput}
            </Button>
          )}
        </div>
        {hasOutput ? (
          <>
            {task.outputNote && <p className="text-sm whitespace-pre-wrap">{task.outputNote}</p>}
            {task.outputLinks.length > 0 && (
              <ul className="space-y-1">
                {task.outputLinks.map((link) => (
                  <li key={link} className="flex min-w-0 items-center gap-1.5 text-sm">
                    <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-blue-700 underline underline-offset-2"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t.task.noOutput}</p>
        )}
      </section>

      <Tabs defaultValue="details">
        <TabsList variant="line" className="w-full justify-start border-b pb-0">
          <TabsTrigger value="details" className="flex-none px-3">
            {t.history.detailsTab}
          </TabsTrigger>
          <TabsTrigger value="history" className="flex-none px-3">
            {t.history.tab}
            <span className="text-xs text-muted-foreground tabular-nums">{history.events.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="space-y-5 pt-3">
          {/* Alanlar */}
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">{t.task.fields.assignees}</dt>
            <dd>
              {people.length === 0 ? (
                <span className="text-muted-foreground">{t.task.unassigned}</span>
              ) : (
                <ul className="flex flex-wrap gap-x-3 gap-y-1.5">
                  {people.map((p) => (
                    <li key={p.id} className="flex items-center gap-1.5">
                      <UserAvatar user={p} size="sm" />
                      {displayName(p)}
                    </li>
                  ))}
                </ul>
              )}
            </dd>

            <dt className="text-muted-foreground">{t.task.fields.tags}</dt>
            <dd>
              {tags.length === 0 ? (
                <span className="text-muted-foreground">{t.common.none}</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {tags.map((tag) => (
                    <TagBadge key={tag.id} tag={tag} />
                  ))}
                </div>
              )}
            </dd>

            <dt className="text-muted-foreground">{t.task.fields.dueDate}</dt>
            <dd>
              {task.dueDate ? (
                <span className="flex flex-wrap items-center gap-x-2">
                  <DueDate date={task.dueDate} done={isDone} long className="shrink-0 text-sm whitespace-nowrap" />
                  <span className="text-muted-foreground">({formatLongDate(task.dueDate)})</span>
                </span>
              ) : (
                <span className="text-muted-foreground">{t.task.noDueDate}</span>
              )}
            </dd>

            <dt className="text-muted-foreground">{t.task.fields.week}</dt>
            <dd>
              {formatWeekRange(task.weekStart)}{" "}
              <span className="text-muted-foreground">({t.board.week.number(isoWeekNumber(task.weekStart))})</span>
            </dd>

            <dt className="text-muted-foreground">{t.task.fields.createdBy}</dt>
            <dd className="flex flex-wrap items-center gap-x-2">
              {task.createdBy ? displayName(task.createdBy) : t.common.none}
              <span className="text-xs text-muted-foreground">{formatDateTime(task.createdAt)}</span>
            </dd>

            {task.completedAt && (
              <>
                <dt className="text-muted-foreground">{t.task.fields.completedAt}</dt>
                <dd>{formatDateTime(task.completedAt)}</dd>
              </>
            )}
          </dl>

          {/* Açıklama */}
          <section className="space-y-1.5">
            <h3 className="text-sm font-medium">{t.task.fields.description}</h3>
            {task.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{task.description}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t.task.noDescription}</p>
            )}
          </section>
        </TabsContent>

        <TabsContent value="history" className="pt-3">
          <TaskHistoryList history={history} />
        </TabsContent>
      </Tabs>

      {/* Dialoglar */}
      <WaitingDialog
        open={dialog === "waiting"}
        onOpenChange={(open) => !open && setDialog(null)}
        taskId={task.id}
        initial={waitingInitial}
        currentBlockedBy={task.blockedBy}
        submitLabel={task.status === "waiting" ? t.task.waitingDialog.save : t.task.waitingDialog.submit}
        onSubmit={(values) => saveProgress({ status: "waiting", ...values })}
      />
      <DoneDialog
        open={dialog === "done" || dialog === "output"}
        onOpenChange={(open) => !open && setDialog(null)}
        initial={outputInitial}
        required={dialog === "done" || isDone}
        submitLabel={dialog === "done" ? t.task.doneDialog.submit : t.task.doneDialog.save}
        onSubmit={(values) =>
          saveProgress(dialog === "done" ? { status: "done", ...values } : values)
        }
      />
      {canManage && (
        <TaskFormDialog
          open={dialog === "edit"}
          onOpenChange={(open) => !open && setDialog(null)}
          options={options}
          manageableTeams={manageableTeams}
          taskId={task.id}
          initial={emptyTaskValues({
            teamId: task.teamId,
            title: task.title,
            description: task.description ?? "",
            assigneeIds: task.assigneeIds,
            tagIds: task.tagIds,
            dueDate: task.dueDate ?? "",
            weekStart: task.weekStart,
            status: task.status,
          })}
        />
      )}
      <Dialog open={dialog === "delete"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.task.deleteTitle}</DialogTitle>
            <DialogDescription>{t.task.deleteConfirm}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setDialog(null)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" disabled={pending} onClick={remove}>
              {t.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
