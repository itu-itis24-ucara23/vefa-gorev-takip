"use client";

import { useEffect, useState } from "react";
import { UserAvatar } from "@/components/user-avatar";
import { t } from "@/lib/i18n/tr";
import { displayName } from "@/lib/permissions";
import { isStatus, type Person, type TaskEvent, type TaskHistory } from "@/lib/tasks/types";
import { formatDateTime, formatRelative, formatWeekRange, isWeekStart } from "@/lib/week";

/** "Ali Efe durumu *Devam Ediyor* → *Bekliyor* yaptı · 2 saat önce" biçiminde görev geçmişi. */
export function TaskHistoryList({ history }: { history: TaskHistory }) {
  const now = useNow();

  if (history.events.length === 0) {
    return <p className="py-2 text-sm text-muted-foreground">{t.history.empty}</p>;
  }

  return (
    <ol className="space-y-3">
      {history.events.map((event) => {
        const actor = event.actorId ? history.people[event.actorId] : null;
        return (
          <li key={event.id} className="flex gap-2.5 text-sm">
            {actor ? (
              <UserAvatar user={actor} size="sm" />
            ) : (
              <span className="mt-0.5 size-6 shrink-0 rounded-full bg-muted" aria-hidden />
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="leading-snug break-words">
                <span className="font-medium">
                  {actor ? displayName(actor) : event.actorId ? t.history.someone : t.history.system}
                </span>{" "}
                <EventText event={event} people={history.people} />
                <span className="text-muted-foreground">
                  {" · "}
                  <time
                    dateTime={event.createdAt}
                    title={formatDateTime(event.createdAt)}
                    suppressHydrationWarning
                  >
                    {formatRelative(event.createdAt, now)}
                  </time>
                </span>
              </p>
              <EventNote event={event} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Göreli zamanlar dakikada bir tazelensin */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function Em({ children }: { children: React.ReactNode }) {
  return <em className="font-medium text-foreground not-italic underline decoration-muted-foreground/40 underline-offset-2">{children}</em>;
}

function statusLabel(value: unknown) {
  return isStatus(value) ? t.status[value] : String(value ?? "");
}

function personName(people: Record<string, Person>, value: unknown) {
  const p = typeof value === "string" ? people[value] : undefined;
  return p ? displayName(p) : t.history.someone;
}

function weekLabel(value: unknown) {
  return typeof value === "string" && isWeekStart(value) ? formatWeekRange(value) : String(value ?? "");
}

function hasOutput(v: Record<string, unknown> | null) {
  if (!v) return false;
  const note = typeof v.output_note === "string" && v.output_note.trim() !== "";
  const links = Array.isArray(v.output_links) && v.output_links.length > 0;
  return note || links;
}

function EventText({ event, people }: { event: TaskEvent; people: Record<string, Person> }) {
  const { from, to } = event;
  switch (event.type) {
    case "created":
      return <>{t.history.created}</>;
    case "status_changed":
      return (
        <>
          {t.history.statusChanged} <Em>{statusLabel(from?.status)}</Em> → <Em>{statusLabel(to?.status)}</Em>{" "}
          {t.history.statusChangedEnd}
        </>
      );
    case "assigned":
      return (
        <>
          {t.history.assigned} <Em>{personName(people, to?.user_id)}</Em>
        </>
      );
    case "unassigned":
      return (
        <>
          {t.history.unassigned} <Em>{personName(people, from?.user_id)}</Em>
        </>
      );
    case "output_added":
      if (!hasOutput(to)) return <>{t.history.outputRemoved}</>;
      return <>{hasOutput(from) ? t.history.outputUpdated : t.history.outputAdded}</>;
    case "moved_week":
      return (
        <>
          {t.history.movedWeek} <Em>{weekLabel(from?.week_start)}</Em> → <Em>{weekLabel(to?.week_start)}</Em>
        </>
      );
    case "edited": {
      const fields = Object.keys(to ?? {}).map((f) => t.history.fields[f] ?? f);
      return (
        <>
          {t.history.edited} {fields.join(", ")}
        </>
      );
    }
    default:
      return <>{event.type}</>;
  }
}

/** Bekleme notunu geçmişte gösterir: Bekliyor'a girerken yazılan ve çıkarken geride kalan not */
function EventNote({ event }: { event: TaskEvent }) {
  let note: unknown = null;
  if (event.type === "status_changed") {
    note = event.to?.status === "waiting" ? event.to?.waiting_note : event.from?.status === "waiting" ? event.from?.waiting_note : null;
  } else if (event.type === "edited" && event.to && "waiting_note" in event.to) {
    note = event.to.waiting_note;
  }
  if (typeof note !== "string" || note.trim() === "") return null;
  return (
    <p className="rounded-md border-l-2 border-amber-300 bg-amber-50/60 px-2 py-1 text-xs whitespace-pre-wrap text-amber-950">
      <span className="font-medium">{t.history.waitingNote}:</span> {note}
    </p>
  );
}
