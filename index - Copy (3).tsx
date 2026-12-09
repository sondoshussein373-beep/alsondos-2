import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useApp } from "@/lib/app-context";
import { AppShell } from "@/components/app-shell";
import { WorkCommandCenter } from "@/components/work-command-center";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { SplashScreen } from "@/components/splash-screen";

export const Route = createFileRoute("/work/")({
  component: WorkRoute,
});

function WorkRoute() {
  return <WorkScreen />;
}

function WorkScreen() {
  const app = useApp();
  const [captureOpen, setCaptureOpen] = useState(false);

  if (!app.ready) return <SplashScreen />;

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)} title="مركز قيادة العمل">
      <WorkCommandCenter
        projects={app.workProjects}
        tracks={app.workTracks}
        tasks={app.tasks}
        onAddProject={app.addWorkProject}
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
    </AppShell>
  );
}
