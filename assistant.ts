import type { Task, WorkMetric, WorkProject, WorkTrack, SpaceMeta, SubList } from "./types";
import { IMPORTANCE_LABELS } from "./types";
import { isOverdue, isToday } from "./logic";

export interface AssistantSuggestion {
  task: Task;
  reason: string;
  score: number;
}

export interface AssistantInsight {
  id: string;
  title: string;
  details: string;
  tone: "info" | "warning" | "danger";
}

export interface AssistantAnswer {
  answer: string;
  matchedTasks: Task[];
}

export interface AssistantTaskDraft {
  title: string;
  dueDate: string | null;
  importance: Task["importance"];
  notes: string;
}

const IMPORTANCE_WEIGHTS: Record<Task["importance"], number> = {
  high: 40,
  medium: 20,
  low: 10,
};

export interface AssistantData {
  tasks: Task[];
  spaces: SpaceMeta[];
  subLists: SubList[];
  projects: WorkProject[];
  tracks: WorkTrack[];
  metrics: WorkMetric[];
  today: string;
}

function scoreTask(task: Task, today: string): AssistantSuggestion {
  let score = IMPORTANCE_WEIGHTS[task.importance];
  const reasons: string[] = [`الأهمية ${IMPORTANCE_LABELS[task.importance]}`];

  if (task.dueDate) {
    if (isOverdue(task, today)) {
      score += 50;
      reasons.push("متأخرة عن موعد استحقاقها");
    } else if (isToday(task, today)) {
      score += 35;
      reasons.push("موعد استحقاقها اليوم");
    } else {
      const days = Math.round(
        (new Date(task.dueDate).getTime() - new Date(today).getTime()) / 86400000,
      );
      if (days <= 3) {
        score += 20;
        reasons.push(`موعد الاستحقاق بعد ${days} أيام`);
      }
    }
  }

  if (task.dueTime) {
    score += 5;
    reasons.push(`لها وقت محدد ${task.dueTime}`);
  }

  return { task, score, reason: reasons.join(" · ") };
}

export function suggestTopThree(data: AssistantData): AssistantSuggestion[] {
  return data.tasks
    .filter((task) => task.status === "current")
    .map((task) => scoreTask(task, data.today))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function findConflicts(data: AssistantData): { conflicts: Task[][]; overdue: Task[] } {
  const current = data.tasks.filter((task) => task.status === "current" && task.dueDate);
  const byDate = new Map<string, Task[]>();
  for (const task of current) {
    const list = byDate.get(task.dueDate!) ?? [];
    list.push(task);
    byDate.set(task.dueDate!, list);
  }
  const conflicts = [...byDate.values()].filter(
    (list) =>
      list.length > 1 &&
      list.some((task) => task.importance === "high") &&
      list.filter((task) => task.importance === "high").length > 1,
  );
  const overdue = current.filter((task) => isOverdue(task, data.today));
  return { conflicts, overdue };
}

export function summarizeProject(
  project: WorkProject,
  tracks: WorkTrack[],
  tasks: Task[],
): string {
  const projectTasks = tasks.filter((task) => task.projectId === project.id);
  const completed = projectTasks.filter((task) => task.status === "completed").length;
  const current = projectTasks.filter((task) => task.status === "current").length;
  const total = projectTasks.length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  const trackLines = tracks
    .filter((track) => track.projectId === project.id)
    .map((track) => {
      const trackTasks = projectTasks.filter((task) => task.trackId === track.id);
      const done = trackTasks.filter((task) => task.status === "completed").length;
      return `• ${track.name}: ${trackTasks.length} مهمة (${done} مكتملة)`;
    });

  return [
    `مشروع «${project.name}»: ${total} مهمة — ${current} حالية و ${completed} مكتملة (${percent}% إنجاز).`,
    ...trackLines,
  ].join("\n");
}

export function summarizeMetrics(metrics: WorkMetric[], trackName: string): string {
  if (metrics.length === 0) {
    return `لا مؤشرات مسجَّلة بعد في «${trackName}».`;
  }
  const lines = metrics.map((metric) => {
    const state =
      metric.status === "green" ? "طبيعية" : metric.status === "yellow" ? "تحتاج متابعة" : "تحتاج تدخلاً";
    return `• ${metric.label}: ${state}${metric.note ? ` — ${metric.note}` : ""}`;
  });
  const escalations = metrics.filter((metric) => metric.status !== "green");
  const tail =
    escalations.length > 0
      ? `\nعدد البنود التي تحتاج تصعيداً: ${escalations.length}.`
      : "\nكل المؤشرات في الحالة الطبيعية.";
  return `مؤشرات «${trackName}» حسب آخر تسجيل:\n${lines.join("\n")}${tail}`;
}

export function generateInsights(data: AssistantData): AssistantInsight[] {
  const insights: AssistantInsight[] = [];
  const { overdue, conflicts } = findConflicts(data);

  if (overdue.length > 0) {
    insights.push({
      id: "overdue",
      title: `لديك ${overdue.length} مهمة متأخرة`,
      details: overdue
        .slice(0, 5)
        .map((task) => `• ${task.title}${task.dueDate ? ` (كانت مستحقة ${task.dueDate})` : ""}`)
        .join("\n"),
      tone: overdue.length > 3 ? "danger" : "warning",
    });
  }

  for (const group of conflicts.slice(0, 3)) {
    insights.push({
      id: `conflict-${group[0]?.dueDate}`,
      title: `تعارض زمني في ${group[0]?.dueDate}`,
      details: `عدة مهام عالية الأهمية مستحقة في نفس اليوم:\n${group
        .map((task) => `• ${task.title}`)
        .join("\n")}`,
      tone: "warning",
    });
  }

  const escalationMetrics = data.metrics.filter((metric) => metric.status === "red");
  if (escalationMetrics.length > 0) {
    insights.push({
      id: "escalations",
      title: `${escalationMetrics.length} مؤشر رقابي أحمر`,
      details: escalationMetrics
        .map((metric) => `• ${metric.label}${metric.note ? ` — ${metric.note}` : ""}`)
        .join("\n"),
      tone: "danger",
    });
  }

  for (const project of data.projects) {
    const projectTasks = data.tasks.filter((task) => task.projectId === project.id);
    if (projectTasks.length > 0) {
      const completed = projectTasks.filter((task) => task.status === "completed").length;
      const percent = Math.round((completed / projectTasks.length) * 100);
      insights.push({
        id: `project-${project.id}`,
        title: `تقدم مشروع «${project.name}»: ${percent}%`,
        details: `${completed} من ${projectTasks.length} مهمة مكتملة.`,
        tone: percent >= 70 ? "info" : percent >= 40 ? "warning" : "danger",
      });
    }
  }

  return insights;
}

export function suggestSchedule(data: AssistantData): string[] {
  const current = data.tasks
    .filter((task) => task.status === "current")
    .map((task) => scoreTask(task, data.today))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const slots = ["٩:٠٠ صباحاً", "١٠:٣٠ صباحاً", "١٢:٠٠ ظهراً", "٢:٠٠ مساءً", "٤:٠٠ مساءً", "٧:٠٠ مساءً"];
  return current.map((item, index) => `${slots[index]} — ${item.task.title} (${item.reason})`);
}

export function parseNotesToTasks(text: string): AssistantTaskDraft[] {
  return text
    .split(/\n|،|,|;|\.|- /)
    .map((line) => line.trim())
    .filter((line) => line.length > 2)
    .map((line) => {
      const dateMatch = line.match(/(\d{4})-(\d{2})-(\d{2})/);
      const importance: Task["importance"] = /مهم|عالي|عاجل|فوري/.test(line)
        ? "high"
        : /متوسط|عادي/.test(line)
          ? "medium"
          : "low";
      return {
        title: line.replace(/(\d{4})-(\d{2})-(\d{2})/, "").trim() || line,
        dueDate: dateMatch ? dateMatch[0] : null,
        importance,
        notes: "مُنشأة من ملاحظة عبر مساعد السُندس",
      };
    });
}

export function answerQuestion(question: string, data: AssistantData): AssistantAnswer {
  const normalized = question.trim();
  const lower = normalized.toLowerCase();

  if (/عدد|كم/.test(lower) && /مهمة|مهام/.test(lower)) {
    const current = data.tasks.filter((task) => task.status === "current").length;
    const completed = data.tasks.filter((task) => task.status === "completed").length;
    return {
      answer: `لديك ${current} مهمة حالية و ${completed} مهمة مكتملة من إجمالي ${data.tasks.length}.`,
      matchedTasks: [],
    };
  }

  const keywords = normalized.split(/\s+/).filter((word) => word.length > 2);
  const matched = data.tasks.filter((task) =>
    keywords.some((keyword) => task.title.includes(keyword) || task.notes.includes(keyword)),
  );

  if (matched.length === 0) {
    return {
      answer:
        "لم أجد مهام مطابقة لسؤالك. جرّبي كلمة من عنوان مهمة، أو اسألي عن العدد أو المشروع أو المسار.",
      matchedTasks: [],
    };
  }

  const top = matched.slice(0, 5);
  return {
    answer: `وجدت ${matched.length} مهمة ذات صلة:\n${top
      .map((task) => `• ${task.title}${task.dueDate ? ` (الاستحقاق ${task.dueDate})` : ""}`)
      .join("\n")}`,
    matchedTasks: top,
  };
}

export interface GeminiStatus {
  configured: boolean;
  tested: boolean;
  message: string;
}

export async function askGemini(
  question: string,
  data: AssistantData,
  apiKey: string,
): Promise<string> {
  const context = [
    `المساحات: ${data.spaces.map((s) => s.name).join("، ")}`,
    `المشاريع: ${data.projects.map((p) => p.name).join("، ") || "لا يوجد"}`,
    `المسارات: ${data.tracks.map((t) => t.name).join("، ") || "لا يوجد"}`,
    `المهام (${data.tasks.length}):`,
    ...data.tasks.slice(0, 40).map(
      (task) =>
        `- [${task.status === "completed" ? "مكتملة" : "حالية"}] ${task.title} | أهمية: ${IMPORTANCE_LABELS[task.importance]}${task.dueDate ? ` | استحقاق: ${task.dueDate}` : ""}${task.projectId ? ` | مشروع: ${data.projects.find((p) => p.id === task.projectId)?.name ?? ""}` : ""}${task.trackId ? ` | مسار: ${data.tracks.find((t) => t.id === task.trackId)?.name ?? ""}` : ""}`,
    ),
  ].join("\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `أنت مساعد إنتاجية بالعربية داخل تطبيق «السندس». أجب بالعربية وباختصار بناءً على بيانات المستخدم التالية.\n\n${context}\n\nالسؤال: ${question}`,
              },
            ],
          },
        ],
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `تعذّر الاتصال بـ Gemini (${response.status}). تحققي من المفتاح وصلاحيته.${detail ? ` التفاصيل: ${detail.slice(0, 200)}` : ""}`,
    );
  }

  const payload = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("وصل رد فارغ من Gemini.");
  return text;
}
