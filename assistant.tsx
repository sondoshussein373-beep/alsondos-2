import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bot, Send, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { QuickCaptureSheet } from "@/components/quick-capture-sheet";
import { SplashScreen } from "@/components/splash-screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApp } from "@/lib/app-context";
import { getSetting, setSetting } from "@/lib/db";
import {
  answerQuestion,
  askGemini,
  generateInsights,
  suggestSchedule,
  suggestTopThree,
  summarizeMetrics,
  summarizeProject,
  type AssistantInsight,
} from "@/lib/assistant";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/assistant")({
  component: AssistantRoute,
});

function AssistantRoute() {
  return <AssistantScreen />;
}

function AssistantScreen() {
  const app = useApp();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [geminiReady, setGeminiReady] = useState(false);

  useEffect(() => {
    getSetting<string>("gemini_api_key").then((value) => {
      if (value) {
        setApiKey(value);
        setGeminiReady(true);
      }
    });
  }, []);

  if (!app.ready) return <SplashScreen />;

  const data = {
    tasks: app.tasks,
    spaces: app.spaces,
    subLists: app.subLists,
    projects: app.workProjects,
    tracks: app.workTracks,
    metrics: app.workMetrics,
    today: app.today,
  };

  const topThree = suggestTopThree(data);
  const insights: AssistantInsight[] = generateInsights(data);
  const schedule = suggestSchedule(data);

  const ask = async () => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (geminiReady && apiKey) {
        const reply = await askGemini(text, data, apiKey);
        setAnswer(reply);
      } else {
        const local = answerQuestion(text, data);
        setAnswer(local.answer);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر الحصول على إجابة.");
    } finally {
      setBusy(false);
    }
  };

  const saveKey = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      await setSetting("gemini_api_key", "");
      setGeminiReady(false);
      setError("تم مسح المفتاح — المساعد يعمل محلياً الآن.");
      return;
    }
    await setSetting("gemini_api_key", trimmed);
    setGeminiReady(true);
    setError(null);
  };

  return (
    <AppShell onQuickCapture={() => setCaptureOpen(true)} title="مساعد السُندس">
      <div className="space-y-4 pb-4 pt-4" dir="rtl">
        <Card className="rounded-3xl">
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <p className="text-sm font-semibold">الاقتراحات اليومية</p>
            </div>
            {topThree.length === 0 ? (
              <p className="text-xs text-muted-foreground">لا مهام حالية لاقتراح أولوياتها.</p>
            ) : (
              <ol className="space-y-1.5 text-xs leading-6 text-muted-foreground">
                {topThree.map((item, index) => (
                  <li key={item.task.id} className="rounded-xl bg-muted/60 px-3 py-2">
                    <span className="font-semibold text-foreground">{index + 1}. {item.task.title}</span>
                    <br />
                    {item.reason}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-5 w-5 text-primary" />
              ملخصات وتنبيهات
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {app.workProjects.map((project) => (
              <p key={project.id} className="whitespace-pre-line rounded-2xl bg-muted/60 px-3 py-2 text-xs leading-6">
                {summarizeProject(project, app.workTracks, app.tasks)}
              </p>
            ))}
            {app.workTracks
              .filter((track) => track.id === "track-after-sales")
              .map((track) => (
                <p key={track.id} className="whitespace-pre-line rounded-2xl bg-muted/60 px-3 py-2 text-xs leading-6">
                  {summarizeMetrics(
                    app.workMetrics.filter((metric) => metric.trackId === track.id),
                    track.name,
                  )}
                </p>
              ))}
            {insights.map((insight) => (
              <div
                key={insight.id}
                className={cn(
                  "rounded-2xl px-3 py-2 text-xs leading-6",
                  insight.tone === "danger"
                    ? "bg-destructive/10 text-destructive"
                    : insight.tone === "warning"
                      ? "bg-warning/10 text-foreground"
                      : "bg-muted/60 text-foreground",
                )}
              >
                <p className="font-semibold">{insight.title}</p>
                <p className="whitespace-pre-line">{insight.details}</p>
              </div>
            ))}
            {insights.length === 0 && app.workProjects.length === 0 && (
              <p className="text-xs text-muted-foreground">لا تنبيهات حالياً.</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base">اقتراح توزيع المهام على اليوم</CardTitle>
          </CardHeader>
          <CardContent>
            {schedule.length === 0 ? (
              <p className="text-xs text-muted-foreground">لا مهام حالية لتوزيعها.</p>
            ) : (
              <ul className="space-y-1 text-xs leading-6 text-muted-foreground">
                {schedule.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base">اسأل مساعد السُندس</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="مثال: كم مهمة متأخرة لدي؟"
                aria-label="سؤالك للمساعد"
                onKeyDown={(event) => {
                  if (event.key === "Enter") void ask();
                }}
              />
              <Button onClick={ask} disabled={busy || !question.trim()} aria-label="إرسال السؤال">
                <Send className="h-4 w-4" />
              </Button>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
            {answer && (
              <p className="whitespace-pre-line rounded-2xl bg-primary/10 px-3 py-2 text-xs leading-6 text-foreground">
                {answer}
              </p>
            )}
            <p className="text-[11px] leading-5 text-muted-foreground">
              المساعد يعمل حالياً بالتحليل المحلي على بيانات جهازك.
              {geminiReady
                ? " اتصال Gemini مُهيّأ ويُستخدم للإجابة عن الأسئلة المفتوحة."
                : " لتفعيل إجابات Gemini أضيفي مفتاح API من الإعدادات — دون رفع أي بيانات إلى السحابة."}
              {" "}المساعد لا يعدّل أو يحذف مهامك تلقائياً.
            </p>
          </CardContent>
        </Card>
      </div>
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
