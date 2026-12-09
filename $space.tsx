import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useApp } from "@/lib/app-context";
import { AppShell } from "@/components/app-shell";
import { SpacePage } from "@/components/space-page";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { TaskSheet } from "@/components/task-sheet";
import type { SpaceKey, Task } from "@/lib/types";
import { SplashScreen } from "@/components/splash-screen";

export const Route = createFileRoute("/spaces/$space")({
  component: SpaceRoute,
});

function SpaceRoute() {
  const { space } = Route.useParams();
  return <SpaceScreen spaceKey={space} />;
}

function SpaceScreen({ spaceKey }: { spaceKey: SpaceKey }) {
  const app = useApp();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [presetSubListId, setPresetSubListId] = useState<string | null>(null);
  const meta = app.spaces.find((space) => space.key === spaceKey);

  if (!app.ready) {
    return <SplashScreen />;
  }

  if (!meta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">هذه المساحة غير موجودة.</p>
      </div>
    );
  }

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)}>
      <SpacePage
        space={meta}
        tasks={app.tasks}
        subLists={app.subLists}
        today={app.today}
        onToggle={(t) => app.toggleComplete(t)}
        onOpenTask={(t) => {
          setEditingTask(t);
          setPresetSubListId(null);
          setTaskSheetOpen(true);
        }}
        onAddTask={(subListId) => {
          setEditingTask(null);
          setPresetSubListId(subListId);
          setTaskSheetOpen(true);
        }}
      />
      <QuickCaptureSheet
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        spaces={app.spaces}
        subLists={app.subLists}
        workProjects={app.workProjects}
        workTracks={app.workTracks}
        onSaveTask={app.createTask}
        onSaved={() => app.refresh()}
      />
      <TaskSheet
        open={taskSheetOpen}
        onOpenChange={setTaskSheetOpen}
        task={editingTask}
        defaultSpaceKey={spaceKey}
        defaultSubListId={presetSubListId}
        spaces={app.spaces}
        subLists={app.subLists}
        workProjects={app.workProjects}
        workTracks={app.workTracks}
        onSave={async (task) => {
          await app.saveTask(task);
          setEditingTask(null);
        }}
        onDelete={async (id) => {
          await app.removeTask(id);
          setEditingTask(null);
        }}
      />
    </AppShell>
  );
}
