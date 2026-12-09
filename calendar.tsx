import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { CalendarPage } from "@/components/calendar-page";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { SplashScreen } from "@/components/splash-screen";
import { TaskSheet } from "@/components/task-sheet";
import { useApp } from "@/lib/app-context";
import type { Task } from "@/lib/types";

export const Route = createFileRoute("/calendar")({
  component: CalendarRoute,
});

function CalendarRoute() {
  const app = useApp();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [newTaskDate, setNewTaskDate] = useState<string | null>(null);

  if (!app.ready) return <SplashScreen />;

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)} title="التقويم">
      <CalendarPage
        tasks={app.tasks}
        spaces={app.spaces}
        projects={app.workProjects}
        tracks={app.workTracks}
        today={app.today}
        onToggleTask={(task) => void app.toggleComplete(task)}
        onOpenTask={(task) => {
          setEditingTask(task);
          setNewTaskDate(null);
          setTaskSheetOpen(true);
        }}
        onAddTask={(date) => {
          setEditingTask(null);
          setNewTaskDate(date);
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
        defaultDueDate={newTaskDate}
        spaces={app.spaces}
        subLists={app.subLists}
        workProjects={app.workProjects}
        workTracks={app.workTracks}
        onSave={async (task) => {
          await app.saveTask(task);
          setEditingTask(null);
          setNewTaskDate(null);
        }}
        onDelete={async (id) => {
          await app.removeTask(id);
          setEditingTask(null);
          setNewTaskDate(null);
        }}
      />
    </AppShell>
  );
}
