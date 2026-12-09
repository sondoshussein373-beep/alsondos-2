import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useApp } from "@/lib/app-context";
import { AppShell } from "@/components/app-shell";
import { SpacesGrid } from "@/components/spaces-grid";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { SplashScreen } from "@/components/splash-screen";

export const Route = createFileRoute("/spaces/")({
  component: SpacesRoute,
});

function SpacesRoute() {
  return <SpacesScreen />;
}

function SpacesScreen() {
  const app = useApp();
  const [captureOpen, setCaptureOpen] = useState(false);

  if (!app.ready) {
    return <SplashScreen />;
  }

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)}>
      <SpacesGrid
        spaces={app.spaces}
        tasks={app.tasks}
        subLists={app.subLists}
        today={app.today}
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
