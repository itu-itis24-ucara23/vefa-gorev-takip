"use client";

import { useRouter } from "next/navigation";
import type { DetailBundle } from "@/components/board/board-view";
import { useRealtimeRefresh } from "@/components/board/use-realtime-refresh";
import { TaskDetail } from "@/components/task/task-detail";
import type { CurrentUser } from "@/lib/permissions";
import type { TeamOptions } from "@/lib/tasks/types";

export function TaskPageClient({
  detail,
  options,
  viewer,
}: {
  detail: DetailBundle;
  options: TeamOptions;
  viewer: CurrentUser;
}) {
  const router = useRouter();
  useRealtimeRefresh(`task-${detail.task.id}`);
  return (
    <TaskDetail
      task={detail.task}
      people={detail.people}
      history={detail.history}
      options={options}
      viewer={viewer}
      onDeleted={() => router.push("/board")}
    />
  );
}
