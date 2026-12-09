import { useMemo } from "react";
import { ArchiveRestore, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TaskRow } from "@/components/task-row";
import type { SpaceMeta, Task, WorkProject, WorkTrack } from "@/lib/types";
import { SPACE_BY_KEY } from "@/lib/types";

interface CompletedHistoryProps {
  tasks: Task[];
  tracks: WorkTrack[];
  projects: WorkProject[];
  spaces: SpaceMeta[];
  today: string;
  trackId?: string;
  projectId?: string;
  onRestore: (task: Task) => void;
  onOpenTask: (task: Task) => void;
}

/**
 * Unified completed-task history: shows every completed task with its
 * space/project/track origin and a one-tap restore action. Scope it to a
 * track or project with the optional filters; otherwise shows everything.
 */
export function CompletedHistory({
  tasks,
  tracks,
  projects,
  spaces,
  today,
  trackId,
  projectId,
  onRestore,
  onOpenTask,
}: CompletedHistoryProps) {
  const completed = useMemo(
    () =>
      tasks
        .filter((task) => task.status === "completed")
        .filter((task) => (trackId ? task.trackId === trackId : true))
        .filter((task) => (projectId ? task.projectId === projectId : true))
        .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
    [tasks, trackId, projectId],
  );

  if (completed.length === 0) {
    return (
      <Card className="rounded-3xl border-dashed">
        <CardContent className="p-6 text-center text-sm text-muted-foreground">
          <ArchiveRestore className="mx-auto mb-2 h-6 w-6" />
          لا مهام مكتملة بعد — ستظهر هنا فور إنجاز أول مهمة.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {completed.map((task) => {
        const track = tracks.find((item) => item.id === task.trackId);
        const project = projects.find((item) => item.id === task.projectId);
        const space = SPACE_BY_KEY[task.spaceKey] ?? spaces.find((s) => s.key === task.spaceKey);
        return (
          <div key={task.id} className="space-y-1">
            <TaskRow task={task} today={today} onToggle={onRestore} onOpen={onOpenTask} />
            <p className="flex flex-wrap items-center gap-1 pr-2 text-[11px] text-muted-foreground">
              <span>
                اكتُملت{" "}
                {task.completedAt
                  ? new Intl.DateTimeFormat("ar", { day: "numeric", month: "long" }).format(
                      new Date(task.completedAt),
                    )
                  : ""}
              </span>
              <span>· {space?.name ?? task.spaceKey}</span>
              {project && <span>· {project.name}</span>}
              {track && <span>· {track.name}</span>}
              <button
                type="button"
                onClick={() => onRestore(task)}
                className="mr-1 inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2"
              >
                <RotateCcw className="h-3 w-3" />
                استعادة
              </button>
            </p>
          </div>
        );
      })}
    </div>
  );
}
