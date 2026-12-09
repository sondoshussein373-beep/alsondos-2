import type { Profile, Task, WeekdaySetting } from "./types";
import { IMPORTANCE_LABELS } from "./types";

export function isSameDay(a: string | null, b: string): boolean {
  return a !== null && a === b;
}

export function isToday(task: Task, today: string): boolean {
  return task.dueDate === today;
}

export function isOverdue(task: Task, today: string): boolean {
  return (
    task.status === "current" &&
    task.dueDate !== null &&
    task.dueDate < today
  );
}

export function isUpcoming(task: Task, today: string): boolean {
  return task.status === "current" && task.dueDate !== null && task.dueDate > today;
}

/**
 * Rule-based daily top-three suggestion. Pure function over today's current
 * tasks: overdue first (oldest first), then high importance, then scheduled
 * times, then recency. Deterministic and explainable in Arabic.
 */
export function suggestTopThree(
  tasks: Task[],
  today: string,
): { task: Task; reason: string }[] {
  const current = tasks.filter((t) => t.status === "current");
  const scored = current
    .map((task) => {
      let score = 0;
      let reason = "مهمة من مهامك الحالية";
      if (isOverdue(task, today)) {
        score += 100;
        reason = "متأخرة عن موعدها وتحتاج إنجازاً أولاً";
      } else if (isToday(task, today)) {
        score += 60;
        reason = "محددة لليوم";
      } else if (task.dueDate !== null) {
        score += 20;
        reason = "قريبة من موعدها";
      }
      if (task.importance === "high") {
        score += 50;
        if (reason === "مهمة من مهامك الحالية") reason = "أهمية عالية";
      } else if (task.importance === "medium") {
        score += 20;
      }
      if (task.dueTime) score += 10;
      return { task, score, reason };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.task.createdAt - b.task.createdAt;
    });

  return scored.slice(0, 3).map(({ task, reason }) => ({ task, reason }));
}

export interface TodaySections {
  todayTasks: Task[];
  overdue: Task[];
  upcoming: Task[];
  appointments: Task[];
  noDate: Task[];
  completedToday: Task[];
}

export function splitTodaySections(tasks: Task[], today: string): TodaySections {
  const current = tasks.filter((t) => t.status === "current");
  const appointments = current.filter((t) => isToday(t, today) && t.dueTime !== null);
  const appointmentIds = new Set(appointments.map((t) => t.id));
  return {
    todayTasks: current.filter((t) => isToday(t, today) && !appointmentIds.has(t.id)),
    overdue: current.filter(isOverdueFilter(today)),
    upcoming: current.filter((t) => isUpcoming(t, today)),
    appointments,
    noDate: current.filter((t) => t.dueDate === null),
    completedToday: tasks.filter(
      (t) =>
        t.status === "completed" &&
        t.completedAt !== null &&
        isSameDay(dateStrFromTs(t.completedAt), today),
    ),
  };
}

function isOverdueFilter(today: string) {
  return (t: Task) => isOverdue(t, today);
}

function dateStrFromTs(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isWithinWorkHours(
  schedule: WeekdaySetting[] | null,
  now: Date,
): boolean {
  if (!schedule) return false;
  const entry = schedule.find((s) => s.weekday === now.getDay());
  if (!entry || !entry.isWorkday || !entry.startTime || !entry.endTime) {
    return false;
  }
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [sh = 0, sm = 0] = entry.startTime.split(":").map(Number);
  const [eh = 0, em = 0] = entry.endTime.split(":").map(Number);
  return minutes >= sh * 60 + sm && minutes <= eh * 60 + em;
}

export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return "صباح الخير";
  if (hour >= 12 && hour < 17) return "نهارك سعيد";
  if (hour >= 17 && hour < 21) return "مساء الخير";
  return "ليلة هادئة";
}

export function isQuietHours(profile: Profile | null, now: Date): boolean {
  if (!profile?.quietStart || !profile?.quietEnd) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const parse = (t: string) => {
    const [h = 0, m = 0] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const start = parse(profile.quietStart);
  const end = parse(profile.quietEnd);
  if (start <= end) return minutes >= start && minutes < end;
  return minutes >= start || minutes < end;
}

export function taskFieldSummary(task: Task): string {
  const parts: string[] = [];
  if (task.dueDate) parts.push(task.dueDate);
  if (task.dueTime) parts.push(task.dueTime);
  parts.push(IMPORTANCE_LABELS[task.importance]);
  return parts.join(" · ");
}

export interface ParsedCapture {
  title: string;
  spaceKeyHint: string | null;
  timeHint: string | null;
  dateHint: string | null;
}

const SPACE_KEYWORDS: Record<string, string[]> = {
  work: ["عمل", "اجتماع", "تقرير", "مشروع", "مهمة عمل", "بريد", "مدير", "عميل", "عرض"],
  body: ["رياضة", "تمرين", "مشي", "جري", "نوم", "غداء", "فطور", "عشاء", "ماء", "طبيب", "دواء"],
  soul: ["صلاة", "قراءة قرآن", "قرآن", "ذكر", "دعاء", "تلاوة", "سلام", "تأمل", "سكينة"],
  beauty: ["بشرة", "شعر", "عناية", "حجز", "موعد", "روتين", "مكياج", "أظافر"],
  mind: ["قراءة", "كتاب", "تعلم", "درس", "دورة", "بحث", "دراسة", "أفكار", "تخطيط"],
};

const TIME_PATTERN = /(\d{1,2}):(\d{2})/;
const RELATIVE_DAY_WORDS = new Set(["اليوم", "غداً", "غدا", "بكرة"]);

/**
 * Local rule-based quick-capture parser: extracts a leading or trailing time,
 * relative day words, and a space hint from Arabic keywords. Suggests only;
 * the caller always shows the parsed result for user confirmation.
 */
export function parseCapture(text: string, today: string): ParsedCapture {
  let title = text.trim();
  let timeHint: string | null = null;
  let dateHint: string | null = null;

  const timeMatch = TIME_PATTERN.exec(title);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      timeHint = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
  }

  for (const word of RELATIVE_DAY_WORDS) {
    if (title.includes(word)) {
      if (word === "اليوم") {
        dateHint = today;
      } else {
        const d = new Date(today + "T00:00:00");
        d.setDate(d.getDate() + 1);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        dateHint = `${y}-${m}-${day}`;
      }
      break;
    }
  }

  let spaceKeyHint: string | null = null;
  for (const [space, words] of Object.entries(SPACE_KEYWORDS)) {
    if (words.some((w) => title.includes(w))) {
      spaceKeyHint = space;
      break;
    }
  }

  title = title
    .replace(TIME_PATTERN, "")
    .replace(/اليوم|غداً|غدا|بكرة/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!title) title = text.trim();

  return { title, spaceKeyHint, timeHint, dateHint };
}
