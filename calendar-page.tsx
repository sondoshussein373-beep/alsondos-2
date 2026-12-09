import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TaskRow } from "@/components/task-row";
import type { SpaceMeta, Task, WorkProject, WorkTrack } from "@/lib/types";
import { IMPORTANCE_LABELS, TASK_WORK_STATE_LABELS } from "@/lib/types";

interface CalendarPageProps {
  tasks: Task[];
  spaces: SpaceMeta[];
  projects: WorkProject[];
  tracks: WorkTrack[];
  today: string;
  onToggleTask: (task: Task) => void;
  onOpenTask: (task: Task) => void;
  onAddTask: (date: string) => void;
}

interface CalendarOccurrence {
  task: Task;
  date: string;
}

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(value: string): Date {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function recurringOnDate(task: Task, date: Date, base: Date): boolean {
  if (date < base) return false;
  if (task.recurrence === "daily") return true;
  if (task.recurrence === "weekly") {
    const days = Math.round((date.getTime() - base.getTime()) / 86400000);
    return days % 7 === 0;
  }
  return task.recurrence === "monthly" && date.getDate() === base.getDate();
}

function getMonthOccurrences(tasks: Task[], year: number, month: number): CalendarOccurrence[] {
  const total = daysInMonth(year, month);
  const occurrences: CalendarOccurrence[] = [];
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const base = parseDate(task.dueDate);
    for (let day = 1; day <= total; day += 1) {
      const date = new Date(year, month, day, 12);
      const include = task.recurrence === "none" ? dateKey(date) === task.dueDate : recurringOnDate(task, date, base);
      if (include) occurrences.push({ task, date: dateKey(date) });
    }
  }
  return occurrences;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ar", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(value));
}

export function CalendarPage({
  tasks,
  spaces,
  projects,
  tracks,
  today,
  onToggleTask,
  onOpenTask,
  onAddTask,
}: CalendarPageProps) {
  const todayDate = parseDate(today);
  const [viewDate, setViewDate] = useState(() => new Date(todayDate.getFullYear(), todayDate.getMonth(), 1, 12));
  const [selectedDate, setSelectedDate] = useState(today);

  const occurrences = useMemo(
    () => getMonthOccurrences(tasks, viewDate.getFullYear(), viewDate.getMonth()),
    [tasks, viewDate],
  );
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarOccurrence[]>();
    for (const occurrence of occurrences) {
      const current = map.get(occurrence.date) ?? [];
      current.push(occurrence);
      map.set(occurrence.date, current);
    }
    return map;
  }, [occurrences]);
  const selectedOccurrences = byDate.get(selectedDate) ?? [];
  const undatedTasks = tasks.filter((task) => task.dueDate === null);
  const monthTitle = new Intl.DateTimeFormat("ar", { month: "long", year: "numeric" }).format(viewDate);
  const firstWeekday = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1).getDay();
  const totalDays = daysInMonth(viewDate.getFullYear(), viewDate.getMonth());
  const cells = Array.from({ length: firstWeekday + totalDays }, (_, index) =>
    index < firstWeekday ? null : index - firstWeekday + 1,
  );

  const moveMonth = (amount: number) => {
    const next = new Date(viewDate.getFullYear(), viewDate.getMonth() + amount, 1, 12);
    setViewDate(next);
    setSelectedDate(dateKey(next));
  };

  const goToday = () => {
    setViewDate(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1, 12));
    setSelectedDate(today);
  };

  return (
    <div className="space-y-4 pb-4 pt-4" dir="rtl">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">التقويم الشهري</p>
          <h1 className="mt-1 text-2xl font-bold">{monthTitle}</h1>
        </div>
        <Button variant="outline" size="sm" onClick={goToday}>
          اليوم
        </Button>
      </header>

      <Card className="rounded-3xl">
        <CardContent className="p-3 sm:p-4">
          <div className="mb-3 flex items-center justify-between">
            <Button variant="ghost" size="icon" onClick={() => moveMonth(-1)} aria-label="الشهر السابق">
              <ChevronRight className="h-5 w-5" />
            </Button>
            <p className="text-sm font-semibold">{monthTitle}</p>
            <Button variant="ghost" size="icon" onClick={() => moveMonth(1)} aria-label="الشهر التالي">
              <ChevronLeft className="h-5 w-5" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-muted-foreground sm:gap-2 sm:text-xs">
            {DAY_NAMES.map((name) => (
              <span key={name} className="py-1">{name.slice(0, 3)}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {cells.map((day, index) => {
              if (day === null) return <span key={`empty-${index}`} className="min-h-14 sm:min-h-16" />;
              const key = dateKey(new Date(viewDate.getFullYear(), viewDate.getMonth(), day, 12));
              const dayOccurrences = byDate.get(key) ?? [];
              const isToday = key === today;
              const isSelected = key === selectedDate;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(key)}
                  className={`flex min-h-14 flex-col items-center justify-start rounded-2xl border p-1.5 text-xs transition-colors sm:min-h-16 sm:p-2 ${
                    isSelected ? "border-primary bg-primary/10 text-primary" : "border-border/60 hover:bg-muted/70"
                  } ${isToday ? "ring-2 ring-primary/40 ring-offset-1" : ""}`}
                  aria-label={`${key}${dayOccurrences.length ? `، ${dayOccurrences.length} مهام` : ""}`}
                  aria-pressed={isSelected}
                >
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full font-semibold ${isToday ? "bg-primary text-primary-foreground" : ""}`}>
                    {day}
                  </span>
                  {dayOccurrences.length > 0 && (
                    <span className="mt-1 flex items-center gap-0.5" aria-label={`${dayOccurrences.length} مهام`}>
                      {dayOccurrences.slice(0, 3).map((occurrence) => (
                        <span key={occurrence.task.id} className={`h-1.5 w-1.5 rounded-full ${occurrence.task.status === "completed" ? "bg-success" : "bg-primary"}`} />
                      ))}
                      {dayOccurrences.length > 3 && <span className="text-[9px]">+</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">التاريخ المحدد</p>
            <h2 className="text-lg font-bold">{formatDate(selectedDate)}</h2>
          </div>
          <Button onClick={() => onAddTask(selectedDate)}>
            <ListPlus className="ml-1.5 h-4 w-4" />
            مهمة لهذا اليوم
          </Button>
        </div>
        {selectedOccurrences.length === 0 ? (
          <Card className="rounded-3xl border-dashed">
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              لا توجد مهام مجدولة لهذا التاريخ.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {selectedOccurrences.map(({ task, date }) => (
              <CalendarTask
                key={`${task.id}-${date}`}
                task={task}
                occurrenceDate={date}
                spaces={spaces}
                projects={projects}
                tracks={tracks}
                today={today}
                onToggleTask={onToggleTask}
                onOpenTask={onOpenTask}
              />
            ))}
          </div>
        )}
      </section>

      {undatedTasks.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-semibold">مهام بلا موعد ({undatedTasks.length})</h2>
          <Card className="rounded-3xl border-dashed">
            <CardContent className="space-y-2 p-3">
              {undatedTasks.map((task) => (
                <TaskRow key={task.id} task={task} today={today} onToggle={onToggleTask} onOpen={onOpenTask} />
              ))}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

function CalendarTask({
  task,
  occurrenceDate,
  spaces,
  projects,
  tracks,
  today,
  onToggleTask,
  onOpenTask,
}: {
  task: Task;
  occurrenceDate: string;
  spaces: SpaceMeta[];
  projects: WorkProject[];
  tracks: WorkTrack[];
  today: string;
  onToggleTask: (task: Task) => void;
  onOpenTask: (task: Task) => void;
}) {
  const space = spaces.find((item) => item.key === task.spaceKey);
  const project = projects.find((item) => item.id === task.projectId);
  const track = tracks.find((item) => item.id === task.trackId);
  const status = task.status === "completed" ? "مكتملة" : task.spaceKey === "work" ? TASK_WORK_STATE_LABELS[task.workState ?? "new"] : "حالية";
  const displayTask = task.dueDate === occurrenceDate ? task : { ...task, dueDate: occurrenceDate };
  return (
    <div className="space-y-1">
      <TaskRow task={displayTask} space={space} today={today} onToggle={() => onToggleTask(task)} onOpen={() => onOpenTask(task)} />
      <p className="flex flex-wrap items-center gap-1.5 px-2 text-[11px] text-muted-foreground">
        <span>{task.dueTime ? `الوقت: ${task.dueTime}` : "دون وقت محدد"}</span>
        <span>· الأولوية: {IMPORTANCE_LABELS[task.importance]}</span>
        <span>· الحالة: {status}</span>
        {project && <span>· المشروع: {project.name}</span>}
        {track && <span>· المسار: {track.name}</span>}
      </p>
    </div>
  );
}
