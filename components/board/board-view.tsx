"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  type CollisionDetection,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CalendarArrowUp, Plus, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { emptyTaskValues, TaskFormDialog, type TaskFormValues } from "@/components/task/task-form";
import { TaskDetail } from "@/components/task/task-detail";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/task/badges";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ALL_WEEKS, boardQuery, type BoardFilters } from "@/lib/board-filters";
import { MOBILE_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { currentWeekStart, isoWeekNumber } from "@/lib/week";
import { t } from "@/lib/i18n/tr";
import { canManageTeam, type CurrentUser } from "@/lib/permissions";
import { moveTask, type MoveInput } from "@/lib/tasks/actions";
import { positionBetween } from "@/lib/tasks/position";
import {
  isStatus,
  STATUSES,
  type BoardTask,
  type Person,
  type TagInfo,
  type TaskDetail as TaskDetailData,
  type TaskHistory,
  type TaskStatus,
  type TeamOptions,
} from "@/lib/tasks/types";
import { cn } from "@/lib/utils";
import { CarryOverDialog } from "./carry-over-dialog";
import { Column, WeekGroupHeader } from "./column";
import { DoneDialog, type OutputValues } from "./done-dialog";
import { FilterBar } from "./filter-bar";
import { SortableTaskCard, TaskCard } from "./task-card";
import { useRealtimeRefresh } from "./use-realtime-refresh";
import { WaitingDialog, type WaitingValues } from "./waiting-dialog";

export type DetailBundle = { task: TaskDetailData; people: Person[]; history: TaskHistory };

type Move = { taskId: string } & MoveInput;

/** Bekliyor / Tamamlandı'ya bırakılan ve dialog cevabı beklenen kart */
type PendingDrop = { move: Move; kind: "waiting" | "done"; task: BoardTask; announce?: boolean };

/** Etiket (herhangi biri) ve kişi filtrelerini uygular. Ekip ve hafta sunucuda filtrelenir. */
export function applyFilters(tasks: BoardTask[], filters: BoardFilters, viewerId: string) {
  return tasks.filter((task) => {
    if (filters.tags.length && !task.tagIds.some((id) => filters.tags.includes(id))) return false;
    if (filters.person === "me") return task.assigneeIds.includes(viewerId);
    if (filters.person === "none") return task.assigneeIds.length === 0;
    if (filters.person) return task.assigneeIds.includes(filters.person);
    return true;
  });
}

function applyMove(tasks: BoardTask[], move: Move): BoardTask[] {
  return tasks.map((task) => {
    if (task.id !== move.taskId) return task;
    const next: BoardTask = { ...task, status: move.status, position: move.position };
    if (move.waiting) {
      next.waitingNote = move.waiting.waitingNote.trim();
      next.blockedByTaskId = move.waiting.blockedByTaskId;
    }
    if (move.output) {
      next.outputNote = move.output.outputNote.trim() || null;
      next.outputLinks = move.output.outputLinks;
      next.hasOutput = !!next.outputNote || next.outputLinks.length > 0;
    }
    return next;
  });
}

/** Haftaya göre sıralı listeyi [hafta, görevler] gruplarına böler. */
function groupByWeek(tasks: BoardTask[]): [string, BoardTask[]][] {
  const groups: [string, BoardTask[]][] = [];
  for (const task of tasks) {
    const last = groups[groups.length - 1];
    if (last && last[0] === task.weekStart) last[1].push(task);
    else groups.push([task.weekStart, [task]]);
  }
  return groups;
}

function toInput(move: Move): MoveInput {
  const { status, position, waiting, output } = move;
  return { status, position, waiting, output };
}

/**
 * Önce imlecin altındaki hedef (kart, yoksa sütun); klavyeyle sürüklemede imleç
 * olmadığı için en yakın köşeler.
 */
const collisionDetection: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  if (underPointer.length > 0) {
    const cards = underPointer.filter((c) => !String(c.id).startsWith("column:"));
    return cards.length > 0 ? cards : underPointer;
  }
  return closestCorners(args);
};

const statusOf = (id: UniqueIdentifier | undefined, tasks: BoardTask[]): TaskStatus | null => {
  if (id === undefined) return null;
  const s = String(id);
  if (s.startsWith("column:")) {
    const status = s.slice("column:".length);
    return isStatus(status) ? status : null;
  }
  return tasks.find((task) => task.id === s)?.status ?? null;
};

export function BoardView({
  viewer,
  filters,
  tasks,
  options,
  openTaskId,
  detail,
}: {
  viewer: CurrentUser;
  filters: BoardFilters;
  tasks: BoardTask[];
  options: TeamOptions;
  /** URL'deki ?task= değeri */
  openTaskId: string | null;
  detail: DetailBundle | null;
}) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [, startMove] = useTransition();
  useRealtimeRefresh("board");

  // --- Optimistik taşıma ---
  // Sunucu cevabı gelene kadar kart yeni yerinde görünür; hata olursa eski yerine döner.
  const [optimisticTasks, addOptimisticMove] = useOptimistic(tasks, applyMove);
  const [pendingDrop, setPendingDrop] = useState<PendingDrop | null>(null);
  const displayTasks = pendingDrop ? applyMove(optimisticTasks, pendingDrop.move) : optimisticTasks;

  // --- Detay drawer'ı ---
  // Sunucudan detay gelmeden hemen açılsın diye yerel durum tutulur
  const [localOpen, setLocalOpen] = useState<string | null>(openTaskId);
  const [prevOpenParam, setPrevOpenParam] = useState(openTaskId);
  if (prevOpenParam !== openTaskId) {
    setPrevOpenParam(openTaskId);
    setLocalOpen(openTaskId);
  }

  const [form, setForm] = useState<{ open: boolean; initial: TaskFormValues }>({
    open: false,
    initial: emptyTaskValues(),
  });

  const selectedTeams =
    filters.team === "all" ? options.teams : options.teams.filter((tm) => tm.slug === filters.team);
  const showTeamBadge = selectedTeams.length > 1;
  const manageableTeams = options.teams.filter((tm) => canManageTeam(viewer, tm.id));

  const { teamsById, tagsById, peopleById, filterPeople } = useMemo(() => {
    const teamsById = new Map(options.teams.map((tm) => [tm.id, tm]));
    const tagsById = new Map<string, TagInfo>();
    for (const list of Object.values(options.tagsByTeam)) for (const tag of list) tagsById.set(tag.id, tag);
    const peopleById = new Map<string, Person>();
    for (const list of Object.values(options.membersByTeam)) for (const p of list) peopleById.set(p.id, p);

    const seen = new Set<string>();
    const filterPeople: Person[] = [];
    for (const team of selectedTeams) {
      for (const p of options.membersByTeam[team.id] ?? []) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          filterPeople.push(p);
        }
      }
    }
    filterPeople.sort((a, b) => (a.fullName ?? a.email).localeCompare(b.fullName ?? b.email, "tr"));
    return { teamsById, tagsById, peopleById, filterPeople };
  }, [options, selectedTeams]);

  const visibleTasks = useMemo(
    () => applyFilters(displayTasks, filters, viewer.id),
    [displayTasks, filters, viewer.id],
  );
  const byStatus = useMemo(() => {
    const groups: Record<TaskStatus, BoardTask[]> = {
      not_started: [],
      in_progress: [],
      waiting: [],
      done: [],
    };
    for (const task of visibleTasks) groups[task.status].push(task);
    // Tüm haftalar: en yeni hafta üstte, hafta içinde sıraya göre
    for (const list of Object.values(groups)) {
      list.sort((a, b) =>
        a.weekStart !== b.weekStart ? b.weekStart.localeCompare(a.weekStart) : a.position - b.position,
      );
    }
    return groups;
  }, [visibleTasks]);

  const allWeeks = filters.week === ALL_WEEKS;
  const thisWeek = currentWeekStart();
  const [collapsedWeeks, setCollapsedWeeks] = useState<Set<string>>(() => new Set());
  function toggleWeek(week: string) {
    setCollapsedWeeks((s) => {
      const next = new Set(s);
      if (next.has(week)) next.delete(week);
      else next.add(week);
      return next;
    });
  }
  /** Ekranda çizilen kartlar (katlanmış haftalar hariç) */
  const renderedIds = (status: TaskStatus) =>
    byStatus[status]
      .filter((task) => !allWeeks || !collapsedWeeks.has(task.weekStart))
      .map((task) => task.id);

  // Haftayı devretme adayları: bu haftanın, yönetilen ekiplerdeki bitmemiş görevleri
  const [carryOverOpen, setCarryOverOpen] = useState(false);
  const canCarryOver = !allWeeks && selectedTeams.some((tm) => canManageTeam(viewer, tm.id));
  const carryOverTasks = allWeeks
    ? []
    : optimisticTasks
        .filter(
          (task) =>
            task.status !== "done" &&
            task.weekStart === filters.week &&
            canManageTeam(viewer, task.teamId),
        )
        .sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.position - b.position);

  const filtered = filters.tags.length > 0 || !!filters.person;
  const activeFilterCount = filters.tags.length + (filters.person ? 1 : 0);
  const filterSummary = [
    filters.team === "all"
      ? viewer.isAdmin
        ? t.teams.all
        : t.teams.mine
      : (options.teams.find((tm) => tm.slug === filters.team)?.name ?? ""),
    allWeeks ? t.board.week.allWeeks : t.board.week.number(isoWeekNumber(filters.week)),
  ].join(" · ");

  /** Admin/lider ekibindeki tüm kartları, üye yalnızca kendisine atanmış kartları taşır */
  const canMove = (task: BoardTask) =>
    canManageTeam(viewer, task.teamId) || task.assigneeIds.includes(viewer.id);
  // Mobilde sürükle-bırak yok; kart üzerindeki "Durumu değiştir" menüsü kullanılır.
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const canDrag = (task: BoardTask) => !isMobile && canMove(task);
  const [mobileStatus, setMobileStatus] = useState<TaskStatus>("not_started");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // --- Sürükle-bırak ---
  const sensors = useSensors(
    // Küçük bir eşik: tıklama kartı açar, sürükleme taşır
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null);
  const activeTask = activeId ? visibleTasks.find((task) => task.id === activeId) : undefined;

  const titleOf = (id: UniqueIdentifier) =>
    visibleTasks.find((task) => task.id === String(id))?.title ?? "";
  const announcements: Announcements = {
    onDragStart: ({ active }) => t.board.dnd.picked(titleOf(active.id)),
    onDragOver: ({ active, over }) => {
      const status = statusOf(over?.id, visibleTasks);
      return status ? t.board.dnd.over(titleOf(active.id), t.status[status]) : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const status = statusOf(over?.id, visibleTasks);
      return status
        ? t.board.dnd.dropped(titleOf(active.id), t.status[status])
        : t.board.dnd.cancelled(titleOf(active.id));
    },
    onDragCancel: ({ active }) => t.board.dnd.cancelled(titleOf(active.id)),
  };

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
  }

  function onDragOver({ over }: DragOverEvent) {
    setOverStatus(statusOf(over?.id, visibleTasks));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    setOverStatus(null);
    if (!over) return;

    const task = visibleTasks.find((x) => x.id === String(active.id));
    const targetStatus = statusOf(over.id, visibleTasks);
    if (!task || !targetStatus) return;

    // Hedef sütundaki sıra (taşınan kart hariç) ve bırakılan indeks.
    // Tüm haftalar görünümünde kart kendi haftasında kalır; sıra yalnızca o hafta içinde.
    const sameGroup = (x: BoardTask) => !allWeeks || x.weekStart === task.weekStart;
    const list = byStatus[targetStatus].filter((x) => x.id !== task.id && sameGroup(x));
    let index = list.length;
    const overIndex = list.findIndex((x) => x.id === String(over.id));
    if (overIndex !== -1) {
      const activeRect = active.rect.current.translated;
      const below = activeRect ? activeRect.top > over.rect.top + over.rect.height / 2 : false;
      index = overIndex + (below ? 1 : 0);
    }

    const before = list[index - 1];
    const after = list[index];
    if (targetStatus === task.status) {
      // Aynı yere bırakıldıysa bir şey yapma
      const original = byStatus[task.status].filter(sameGroup);
      const i = original.findIndex((x) => x.id === task.id);
      if (original[i - 1]?.id === before?.id && original[i + 1]?.id === after?.id) return;
    }

    const move: Move = {
      taskId: task.id,
      status: targetStatus,
      position: positionBetween(before?.position, after?.position),
    };

    if (targetStatus === "waiting" && task.status !== "waiting") {
      setPendingDrop({ move, kind: "waiting", task });
    } else if (targetStatus === "done" && task.status !== "done") {
      setPendingDrop({ move, kind: "done", task });
    } else {
      commitMove(move);
    }
  }

  /** Sunucuya gönderir; ağ hatası da kullanıcıya hata olarak döner. */
  async function sendMove(move: Move): Promise<string | null> {
    try {
      const res = await moveTask(move.taskId, toInput(move));
      return res.error ?? null;
    } catch {
      return t.common.error;
    }
  }

  /** `announce`: menüden yapılan değişikliklerde başarı bildirimi (kart başka sekmeye geçebilir) */
  function commitMove(move: Move, announce = false) {
    startMove(async () => {
      addOptimisticMove(move);
      const error = await sendMove(move);
      if (error) toast.error(error);
      else if (announce) toast.success(t.board.movedTo(t.status[move.status]));
    });
  }

  /**
   * "Durumu değiştir" menüsü: kart hedef durumun sonuna eklenir (tüm haftalar görünümünde
   * kendi haftasının sonuna). Bekliyor / Tamamlandı için sürüklemedeki dialoglar açılır.
   */
  function changeStatus(task: BoardTask, status: TaskStatus) {
    if (status === task.status) return;
    const list = byStatus[status].filter(
      (x) => x.id !== task.id && (!allWeeks || x.weekStart === task.weekStart),
    );
    const last = list[list.length - 1];
    const move: Move = { taskId: task.id, status, position: positionBetween(last?.position, undefined) };
    if (status === "waiting" || status === "done") {
      setPendingDrop({ move, kind: status, task, announce: true });
    } else {
      commitMove(move, true);
    }
  }

  /** Dialog onaylanınca: kart optimistik olarak yerinde kalır, hata olursa dialog açık kalır */
  function submitDrop(extra: Pick<MoveInput, "waiting" | "output">): Promise<string | null> {
    const drop = pendingDrop;
    if (!drop) return Promise.resolve(null);
    const move: Move = { ...drop.move, ...extra };
    return new Promise((resolve) => {
      startMove(async () => {
        addOptimisticMove(move);
        const error = await sendMove(move);
        if (error) toast.error(error);
        else if (drop.announce) toast.success(t.board.movedTo(t.status[move.status]));
        resolve(error);
      });
    });
  }

  // --- Gezinme ---
  function navigate(next: BoardFilters, extra: Record<string, string | null> = {}, replace = false) {
    const url = `/board?${boardQuery(next, extra)}`;
    startNavigation(() => {
      if (replace) router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    });
  }

  function openTask(id: string) {
    setLocalOpen(id);
    navigate(filters, { task: id });
  }

  function closeTask() {
    setLocalOpen(null);
    navigate(filters, {}, true);
  }

  function openNewTask(status: TaskStatus = "not_started") {
    const filteredTeam = selectedTeams.length === 1 ? selectedTeams[0] : null;
    const teamId =
      filteredTeam && canManageTeam(viewer, filteredTeam.id)
        ? filteredTeam.id
        : manageableTeams.length === 1
          ? manageableTeams[0].id
          : "";
    const weekStart = allWeeks ? currentWeekStart() : filters.week;
    setForm({ open: true, initial: emptyTaskValues({ teamId, weekStart, status }) });
  }

  const renderCard = (task: BoardTask) => (
    <SortableTaskCard
      key={task.id}
      task={task}
      canDrag={canDrag(task)}
      onChangeStatus={canMove(task) ? (status) => changeStatus(task, status) : undefined}
      team={showTeamBadge ? teamsById.get(task.teamId) : undefined}
      tagsById={tagsById}
      peopleById={peopleById}
      onOpen={openTask}
    />
  );

  const canCreate = manageableTeams.length > 0;
  const detailReady = detail && detail.task.id === localOpen;
  const detailLoading = !!localOpen && !detailReady && (openTaskId !== localOpen || navigating);

  const pendingTask = pendingDrop?.task;
  const waitingInitial: WaitingValues = {
    waitingNote: pendingTask?.waitingNote ?? "",
    blockedByTaskId: pendingTask?.blockedByTaskId ?? null,
  };
  const blockedByRef = pendingTask?.blockedByTaskId
    ? tasks.find((x) => x.id === pendingTask.blockedByTaskId)
    : undefined;
  const outputInitial: OutputValues = {
    outputNote: pendingTask?.outputNote ?? "",
    outputLinks: pendingTask?.outputLinks ?? [],
  };

  return (
    <main className="mx-auto flex w-full max-w-screen-2xl flex-1 flex-col gap-4 px-4 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <h1 className="sr-only">{t.board.title}</h1>
        {/* Masaüstü: filtre çubuğu */}
        <div className="max-md:hidden md:contents">
          <FilterBar
            filters={filters}
            teams={options.teams}
            tagsByTeam={options.tagsByTeam}
            people={filterPeople}
            isAdmin={viewer.isAdmin}
            onChange={(next) => navigate(next)}
            disabled={navigating}
          />
        </div>
        {/* Mobil: "Filtreler" sheet'i + seçimin kısa özeti */}
        <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
          <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal />
            {t.board.mobileFilters.button}
            {activeFilterCount > 0 && (
              <span
                className="rounded-full bg-primary px-1.5 text-[10px] leading-4 text-primary-foreground tabular-nums"
                aria-label={t.board.mobileFilters.active(activeFilterCount)}
              >
                {activeFilterCount}
              </span>
            )}
          </Button>
          <span className="min-w-0 truncate text-xs text-muted-foreground">{filterSummary}</span>
        </div>
        {canCreate && (
          <div className="ml-auto flex items-center gap-2">
            {canCarryOver && (
              <Button
                variant="outline"
                onClick={() => setCarryOverOpen(true)}
                title={t.board.carryOver.button}
                className="max-md:size-8 max-md:px-0"
              >
                <CalendarArrowUp />
                <span className="max-md:sr-only">{t.board.carryOver.button}</span>
              </Button>
            )}
            <Button onClick={() => openNewTask()} className="max-md:h-8">
              <Plus />
              {t.board.newTask}
            </Button>
          </div>
        )}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-xl p-0">
          <SheetHeader className="border-b">
            <SheetTitle>{t.board.mobileFilters.title}</SheetTitle>
          </SheetHeader>
          <div className="p-4">
            <FilterBar
              vertical
              filters={filters}
              teams={options.teams}
              tagsByTeam={options.tagsByTeam}
              people={filterPeople}
              isAdmin={viewer.isAdmin}
              onChange={(next) => navigate(next, {}, true)}
              disabled={navigating}
            />
          </div>
          <SheetFooter className="border-t">
            <Button onClick={() => setFiltersOpen(false)}>{t.board.mobileFilters.done}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Mobil: durum sekmeleri (768 px altında tek sütun) */}
      <div role="tablist" aria-label={t.board.statusTabs} className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1 md:hidden">
        {STATUSES.map((status) => {
          const selected = status === mobileStatus;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setMobileStatus(status)}
              className={cn(
                "flex min-w-0 flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] leading-tight text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                selected && "bg-background font-medium text-foreground shadow-xs",
              )}
            >
              <span className="flex items-center gap-1 tabular-nums">
                <StatusDot status={status} />
                {byStatus[status].length}
              </span>
              <span className="max-w-full truncate">{t.status[status]}</span>
            </button>
          );
        })}
      </div>

      <DndContext
        id="board-dnd"
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null);
          setOverStatus(null);
        }}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t.board.dnd.instructions },
        }}
      >
        <div className="-mx-4 overflow-x-auto px-4 pb-2">
          <div
            className={cn(
              "grid grid-cols-1 items-stretch gap-3 transition-opacity md:min-w-[60rem] md:grid-cols-4",
              navigating && !localOpen && "opacity-60",
            )}
          >
            {STATUSES.map((status) => (
              <Column
                key={status}
                status={status}
                mobileHidden={status !== mobileStatus}
                count={byStatus[status].length}
                taskIds={renderedIds(status)}
                highlight={!!activeId && overStatus === status}
                emptyText={
                  filtered
                    ? t.board.emptyFiltered
                    : allWeeks
                      ? t.board.emptyColumnAllWeeks[status]
                      : t.board.emptyColumn[status]
                }
                onQuickAdd={canCreate ? () => openNewTask(status) : undefined}
              >
                {allWeeks
                  ? groupByWeek(byStatus[status]).map(([week, weekTasks]) => (
                      <div key={week} className="flex flex-col gap-2">
                        <WeekGroupHeader
                          week={week}
                          count={weekTasks.length}
                          collapsed={collapsedWeeks.has(week)}
                          current={week === thisWeek}
                          onToggle={() => toggleWeek(week)}
                        />
                        {!collapsedWeeks.has(week) && weekTasks.map(renderCard)}
                      </div>
                    ))
                  : byStatus[status].map(renderCard)}
              </Column>
            ))}
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {activeTask && (
            <TaskCard
              task={activeTask}
              team={showTeamBadge ? teamsById.get(activeTask.teamId) : undefined}
              tagsById={tagsById}
              peopleById={peopleById}
              overlay
            />
          )}
        </DragOverlay>
      </DndContext>

      {/* Bırakma dialogları: iptal edilirse kart eski yerine döner */}
      {pendingDrop && (
        <>
          <WaitingDialog
            open={pendingDrop.kind === "waiting"}
            onOpenChange={(open) => !open && setPendingDrop(null)}
            taskId={pendingDrop.task.id}
            initial={waitingInitial}
            currentBlockedBy={blockedByRef ?? null}
            submitLabel={t.task.waitingDialog.submit}
            onSubmit={(waiting) => submitDrop({ waiting })}
          />
          <DoneDialog
            open={pendingDrop.kind === "done"}
            onOpenChange={(open) => !open && setPendingDrop(null)}
            initial={outputInitial}
            submitLabel={t.task.doneDialog.submit}
            onSubmit={(output) => submitDrop({ output })}
          />
        </>
      )}

      {canCarryOver && (
        <CarryOverDialog
          open={carryOverOpen}
          onOpenChange={setCarryOverOpen}
          week={filters.week}
          tasks={carryOverTasks}
          teamsById={teamsById}
          showTeam={showTeamBadge}
        />
      )}

      {canCreate && (
        <TaskFormDialog
          open={form.open}
          onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
          options={options}
          manageableTeams={manageableTeams}
          initial={form.initial}
        />
      )}

      <Sheet open={!!localOpen} onOpenChange={(open) => !open && closeTask()}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-x-hidden overflow-y-auto p-5 max-md:border-l-0 data-[side=right]:w-full data-[side=right]:sm:max-w-full data-[side=right]:md:max-w-xl"
        >
          {detailReady ? (
            <TaskDetail
              key={detail.task.id}
              task={detail.task}
              people={detail.people}
              history={detail.history}
              options={options}
              viewer={viewer}
              showOpenFull
              renderTitle={(title) => (
                <SheetTitle className="text-lg font-semibold break-words">{title}</SheetTitle>
              )}
              onDeleted={closeTask}
            />
          ) : detailLoading ? (
            <div className="space-y-4" aria-label={t.common.loading}>
              <SheetTitle className="sr-only">{t.common.loading}</SheetTitle>
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <div className="space-y-2 pt-6">
              <SheetTitle>{t.task.notFound}</SheetTitle>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
