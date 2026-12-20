"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, Hourglass, MoreHorizontal, Paperclip } from "lucide-react";
import { DueDate, StatusDot, TagBadge, TeamBadge } from "@/components/task/badges";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { STATUSES, type BoardTask, type Person, type TagInfo, type TaskStatus, type TeamInfo } from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

const MAX_AVATARS = 3;

type CardProps = {
  task: BoardTask;
  /** Yalnızca "Tüm ekipler" görünümünde verilir */
  team?: TeamInfo;
  tagsById: Map<string, TagInfo>;
  peopleById: Map<string, Person>;
  onOpen?: (taskId: string) => void;
};

/** Sürüklenebilir kart. Yetkisi olmayan kullanıcıda sürükleme kapalı, tutma imleci yok. */
export function SortableTaskCard({
  canDrag,
  onChangeStatus,
  ...props
}: CardProps & {
  canDrag: boolean;
  /** Durumu değiştirme yetkisi varsa verilir: kartta "Durumu değiştir" menüsü çıkar */
  onChangeStatus?: (status: TaskStatus) => void;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: props.task.id,
    data: { status: props.task.status },
    disabled: !canDrag,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "opacity-40")}
    >
      <TaskCard
        {...props}
        dndProps={canDrag ? { ...attributes, ...listeners, role: undefined } : undefined}
        className={cn(canDrag && "cursor-grab active:cursor-grabbing md:touch-none")}
        menuSpace={!!onChangeStatus}
      />
      {onChangeStatus && (
        <StatusMenu title={props.task.title} status={props.task.status} onSelect={onChangeStatus} />
      )}
    </div>
  );
}

/** Kartın sağ üstündeki "Durumu değiştir" menüsü (mobilde sürüklemenin yerine, masaüstünde erişilebilirlik için) */
function StatusMenu({
  title,
  status,
  onSelect,
}: {
  title: string;
  status: TaskStatus;
  onSelect: (status: TaskStatus) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            className="absolute top-1.5 right-1.5 text-muted-foreground"
            aria-label={t.board.changeStatusOf(title)}
            title={t.board.changeStatus}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t.board.changeStatus}</DropdownMenuLabel>
          {STATUSES.map((s) => (
            <DropdownMenuItem key={s} disabled={s === status} onClick={() => onSelect(s)}>
              <StatusDot status={s} />
              {t.status[s]}
              {s === status && <Check className="ml-auto" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TaskCard({
  task,
  team,
  tagsById,
  peopleById,
  onOpen,
  dndProps,
  className,
  overlay,
  menuSpace,
}: CardProps & {
  dndProps?: Record<string, unknown>;
  className?: string;
  /** Sağ üstte "Durumu değiştir" düğmesi var: ilk satır onun altına girmesin */
  menuSpace?: boolean;
  /** Sürüklenirken imlecin altında gösterilen kopya */
  overlay?: boolean;
}) {
  const tags = task.tagIds.flatMap((id) => tagsById.get(id) ?? []);
  const assignees = task.assigneeIds.map(
    (id) => peopleById.get(id) ?? { id, email: t.board.card.unknownPerson, fullName: null, avatarUrl: null },
  );
  const extra = assignees.length - MAX_AVATARS;
  const waitingLine = task.status === "waiting" ? task.waitingNote?.split("\n")[0]?.trim() : null;

  return (
    <a
      {...dndProps}
      href={`/tasks/${task.id}`}
      draggable={false}
      onClick={(e) => {
        // Yeni sekmede açma vb. tarayıcı davranışlarını koru
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !onOpen) return;
        e.preventDefault();
        onOpen(task.id);
      }}
      className={cn(
        "block space-y-2 rounded-lg border bg-card p-2.5 text-sm shadow-xs transition-colors outline-none select-none",
        "hover:border-foreground/20 focus-visible:ring-3 focus-visible:ring-ring/50",
        overlay && "rotate-1 cursor-grabbing shadow-lg ring-1 ring-foreground/10",
        className,
      )}
    >
      {team && <TeamBadge team={team} />}

      <p className={cn("leading-snug font-medium break-words", menuSpace && !team && "pr-6")}>{task.title}</p>

      {waitingLine && (
        <p className="flex items-start gap-1 text-xs text-amber-700">
          <Hourglass className="mt-0.5 size-3 shrink-0" />
          <span className="line-clamp-2">{waitingLine}</span>
        </p>
      )}

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <TagBadge key={tag.id} tag={tag} />
          ))}
        </div>
      )}

      {(task.dueDate || assignees.length > 0 || (task.status === "done" && task.hasOutput)) && (
        <div className="flex items-center gap-2">
          {task.dueDate && <DueDate date={task.dueDate} done={task.status === "done"} />}
          {task.status === "done" && task.hasOutput && (
            <span className="text-green-700" title={t.board.card.hasOutput}>
              <Paperclip className="size-3.5" />
              <span className="sr-only">{t.board.card.hasOutput}</span>
            </span>
          )}
          {assignees.length > 0 && (
            <div className="ml-auto flex -space-x-1">
              {assignees.slice(0, MAX_AVATARS).map((p) => (
                <UserAvatar key={p.id} user={p} size="sm" className="ring-2 ring-card" />
              ))}
              {extra > 0 && (
                <span className="z-10 flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-medium ring-2 ring-card">
                  {t.board.card.moreAssignees(extra)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </a>
  );
}
