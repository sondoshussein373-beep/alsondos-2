import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CoverCard } from "@/components/cover-card";
import { TaskRow } from "@/components/task-row";
import { CompletedHistory } from "@/components/completed-history";
import type { Task, WorkProject, WorkTrack } from "@/lib/types";
import type { Task as WorkTaskType } from "@/lib/types";


interface ProjectPageProps {
  project: WorkProject;
  tracks: WorkTrack[];
  tasks: Task[];
  today: string;
  workSpaceSubLists: { id: string; name: string }[];
  onAddTrack: (name: string, description: string) => Promise<void>;
  onRenameProject: (name: string, description: string) => Promise<void>;
  onRenameTrack: (track: WorkTrack, name: string) => Promise<void>;
  onAddSubList: (name: string) => Promise<void>;
  onToggleTask: (task: Task) => void;
  onOpenTask: (task: Task) => void;
  onAddTask: () => void;
  onRestoreTask: (task: Task) => void;
}

export function ProjectPage({
  project,
  tracks,
  tasks,
  today,
  onAddTrack,
  onRenameProject,
  onRenameTrack,
  workSpaceSubLists,
  onAddSubList,
  onToggleTask,
  onOpenTask,
  onAddTask,
  onRestoreTask,
}: ProjectPageProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [projectName, setProjectName] = useState(project.name);
  const [projectDescription, setProjectDescription] = useState(project.description);
  const [renamedTracks, setRenamedTracks] = useState<Record<string, string>>({});
  const [newSubListName, setNewSubListName] = useState("");

  const saveProjectRename = async () => {
    const trimmed = projectName.trim();
    if (!trimmed) return;
    await onRenameProject(trimmed, projectDescription.trim());
  };

  const projectTasks = useMemo(
    () => tasks.filter((task) => task.spaceKey === "work" && task.projectId === project.id),
    [tasks, project.id],
  );
  const currentTasks = projectTasks.filter((task) => task.status === "current");
  const completedTasks = projectTasks.filter((task) => task.status === "completed");

  const addTrack = async () => {
    if (!name.trim()) return;
    await onAddTrack(name, description);
    setName("");
    setDescription("");
  };

  return (
    <div className="space-y-4 pt-4">
      <Link to="/work" className="inline-flex items-center gap-1 px-1 text-xs text-muted-foreground">
        <ChevronLeft className="h-4 w-4" />
        العودة إلى مركز قيادة العمل
      </Link>

      <header className="px-1">
        <h1 className="text-2xl font-bold">{project.name}</h1>
        <p className="mt-1 text-xs text-muted-foreground">{project.description}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {currentTasks.length} مهمة حالية · {completedTasks.length} منجزة
        </p>
      </header>

      <Card className="rounded-3xl">
        <CardContent className="space-y-2 p-4">
          <p className="text-sm font-semibold">تعديل بيانات المشروع</p>
          <Input
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            aria-label="اسم المشروع"
          />
          <Input
            value={projectDescription}
            onChange={(event) => setProjectDescription(event.target.value)}
            placeholder="وصف المشروع"
            aria-label="وصف المشروع"
          />
          <Button size="sm" variant="secondary" onClick={saveProjectRename} className="w-full">
            <Save className="ml-1 h-4 w-4" />
            حفظ بيانات المشروع
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold">ملخص إنجاز المسارات</h2>
        <div className="grid grid-cols-2 gap-2">
          {tracks.map((track) => {
            const trackTasks = projectTasks.filter((task) => task.trackId === track.id);
            const trackCompleted = trackTasks.filter((task) => task.status === "completed").length;
            const trackTotal = trackTasks.length;
            const trackPercent = trackTotal === 0 ? 0 : Math.round((trackCompleted / trackTotal) * 100);
            return (
              <div key={track.id} className="rounded-2xl bg-muted/60 px-3 py-2">
                <p className="truncate text-xs font-semibold">{track.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {trackTotal === 0 ? "لا مهام بعد" : `${trackPercent}% إنجاز · ${trackCompleted} من ${trackTotal}`}
                </p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${trackPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="px-1 text-sm font-semibold">المسارات الإدارية</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tracks.map((track) => {
            const trackTasks = projectTasks.filter((task) => task.trackId === track.id);
            const current = trackTasks.filter((task) => task.status === "current").length;
            const completed = trackTasks.filter((task) => task.status === "completed").length;

            return (
              <Link
                key={track.id}
                to="/work/$projectId/$trackId"
                params={{ projectId: project.id, trackId: track.id }}
                className="block"
              >
                <CoverCard
                  title={track.name}
                  subtitle={track.description}
                  current={current}
                  completed={completed}
                  backgroundImage={track.backgroundImage}
                />
              </Link>
            );
          })}
        </div>
        <div className="space-y-2 pt-1">
          <p className="px-1 text-xs text-muted-foreground">إعادة تسمية المسارات</p>
          {tracks.map((track) => (
            <div key={track.id} className="flex items-center gap-2">
              <Input
                value={renamedTracks[track.id] ?? track.name}
                onChange={(event) => setRenamedTracks({ ...renamedTracks, [track.id]: event.target.value })}
                aria-label={`اسم ${track.name}`}
                className="h-9"
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const next = renamedTracks[track.id]?.trim();
                  if (next && next !== track.name) void onRenameTrack(track, next);
                }}
              >
                حفظ
              </Button>
            </div>
          ))}
        </div>
      </section>

      <Card className="rounded-3xl border-dashed">
        <CardContent className="space-y-2 p-4">
          <p className="text-sm font-semibold">قوائم فرعية لمهام المشروع</p>
          <div className="flex flex-wrap gap-1.5">
            {workSpaceSubLists.map((list) => (
              <span key={list.id} className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                {list.name}
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={newSubListName}
              onChange={(event) => setNewSubListName(event.target.value)}
              placeholder="قائمة فرعية جديدة في مساحة العمل"
              aria-label="اسم القائمة الفرعية الجديدة"
            />
            <Button
              variant="secondary"
              disabled={!newSubListName.trim()}
              onClick={async () => {
                await onAddSubList(newSubListName);
                setNewSubListName("");
              }}
            >
              <Plus className="ml-1 h-4 w-4" />
              إضافة
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-dashed">
        <CardContent className="space-y-2 p-4">
          <p className="text-sm font-semibold">إضافة مسار جديد</p>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="اسم المسار"
            aria-label="اسم المسار الجديد"
          />
          <Input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="وصف مختصر (اختياري)"
            aria-label="وصف المسار الجديد"
          />
          <Button onClick={addTrack} disabled={!name.trim()} className="w-full" variant="secondary">
            <Plus className="ml-1 h-4 w-4" />
            إضافة مسار
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold">مهام المشروع</h2>
          <Button size="sm" variant="secondary" onClick={onAddTask}>
            <Plus className="ml-1 h-4 w-4" />
            مهمة جديدة
          </Button>
        </div>
        {projectTasks.length === 0 ? (
          <Card className="rounded-3xl border-dashed">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              لا مهام في المشروع بعد — أضيفي مهمة أو اختاري مساراً للبدء.
            </CardContent>
          </Card>
        ) : (
          <>
            {showAll && currentTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                today={today}
                onToggle={onToggleTask}
                onOpen={onOpenTask}
              />
            ))}
            {!showAll && currentTasks.slice(0, 5).map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                today={today}
                onToggle={onToggleTask}
                onOpen={onOpenTask}
              />
            ))}
            {currentTasks.length > 5 && (
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => setShowAll((value) => !value)}
              >
                {showAll ? "عرض أقل" : `عرض كل المهام الحالية (${currentTasks.length})`}
              </Button>
            )}
          </>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="px-1 text-sm font-semibold">المهام المكتملة ({completedTasks.length})</h2>
        <CompletedHistory
          tasks={completedTasks}
          tracks={tracks}
          projects={[project]}
          spaces={[]}
          today={today}
          onRestore={onRestoreTask}
          onOpenTask={onOpenTask}
        />
      </section>
    </div>
  );
}
