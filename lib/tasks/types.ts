/** Board ve görev detayı için istemci/sunucu ortak tipleri. */

export const STATUSES = ["not_started", "in_progress", "waiting", "done"] as const;
export type TaskStatus = (typeof STATUSES)[number];

export function isStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export type Person = {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type TeamInfo = { id: string; name: string; slug: string; color: string };

export type TagInfo = { id: string; teamId: string; name: string; color: string | null };

/** `active` false ise kişi devre dışı: kartlarda görünür ama yeni atamalarda listelenmez. */
export type TeamMemberInfo = Person & { role: "leader" | "member"; active: boolean };

export type BoardTask = {
  id: string;
  teamId: string;
  title: string;
  status: TaskStatus;
  waitingNote: string | null;
  dueDate: string | null;
  weekStart: string;
  position: number;
  blockedByTaskId: string | null;
  outputNote: string | null;
  outputLinks: string[];
  hasOutput: boolean;
  assigneeIds: string[];
  tagIds: string[];
};

export type TaskRef = { id: string; title: string; status: TaskStatus };

export type TaskDetail = BoardTask & {
  description: string | null;
  blockedBy: TaskRef | null;
  createdBy: Person | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

/** task_events satırı (Geçmiş sekmesi) */
export type TaskEvent = {
  id: number;
  type: string;
  actorId: string | null;
  from: Record<string, unknown> | null;
  to: Record<string, unknown> | null;
  createdAt: string;
};

/** Geçmiş olayları + olaylarda geçen kişiler (eylemi yapan, atanan) */
export type TaskHistory = { events: TaskEvent[]; people: Record<string, Person> };

/** Görev formu ve detay ekranı için ekip bazlı seçenekler */
export type TeamOptions = {
  teams: TeamInfo[];
  membersByTeam: Record<string, TeamMemberInfo[]>;
  tagsByTeam: Record<string, TagInfo[]>;
};
