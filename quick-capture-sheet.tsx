import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SpaceKey, SpaceMeta, SubList, WorkProject, WorkTrack } from "@/lib/types";
import { parseCapture } from "@/lib/logic";
import { todayStr } from "@/lib/db";
import { useTaskActions } from "@/lib/use-app-data";

interface QuickCaptureSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaces: SpaceMeta[];
  subLists: SubList[];
  workProjects?: WorkProject[];
  workTracks?: WorkTrack[];
  onSaved?: () => void;
  onSaveTask: ReturnType<typeof useTaskActions>["createTask"];
}

interface DraftTask {
  title: string;
  spaceKey: SpaceKey;
  subListId: string;
  dueDate: string;
  dueTime: string;
  projectId: string;
  trackId: string;
}

export function QuickCaptureSheet({
  open,
  onOpenChange,
  spaces,
  subLists,
  workProjects,
  workTracks,
  onSaved,
  onSaveTask,
}: QuickCaptureSheetProps) {
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<DraftTask[]>([]);
  const today = todayStr();

  useEffect(() => {
    if (open) {
      setText("");
      setDrafts([]);
    }
  }, [open]);

  const spaceSubLists = useMemo(() => {
    const map: Record<string, SubList[]> = {};
    for (const sl of subLists) {
      (map[sl.spaceKey] ??= []).push(sl);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return map;
  }, [subLists]);

  const analyse = () => {
    const raw = text.trim();
    if (!raw) return;
    const parsed = parseCapture(raw, today);
    const spaceKey = (parsed.spaceKeyHint as SpaceKey | null) ?? "mind";
    const defaults = spaceSubLists[spaceKey] ?? [];
    setDrafts((d) => [
      ...d,
      {
        title: parsed.title,
        spaceKey,
        subListId: defaults[0]?.id ?? "",
        dueDate: parsed.dateHint ?? "",
        dueTime: parsed.timeHint ?? "",
        projectId: spaceKey === "work" ? workProjects?.[0]?.id ?? "" : "",
        trackId: "",
      },
    ]);
    setText("");
  };

  const saveAll = async () => {
    for (const d of drafts) {
      await onSaveTask({
        spaceKey: d.spaceKey,
        subListId: d.subListId || null,
        title: d.title,
        notes: "",
        dueDate: d.dueDate || null,
        dueTime: d.dueTime || null,
        importance: "medium",
        recurrence: "none",
        sortOrder: -Date.now(),
        projectId: d.spaceKey === "work" && d.projectId ? d.projectId : null,
        trackId: d.spaceKey === "work" && d.trackId ? d.trackId : null,
      });
    }
    setDrafts([]);
    onSaved?.();
    onOpenChange(false);
  };

  const updateDraft = (i: number, patch: Partial<DraftTask>) => {
    setDrafts((d) => d.map((item, idx) => (idx === i ? { ...item, ...patch } : item)));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[88vh] overflow-y-auto rounded-t-3xl px-5 pb-8 pt-4"
      >
        <SheetHeader className="items-start text-right">
          <SheetTitle>إضافة سريعة</SheetTitle>
        </SheetHeader>

        <p className="mt-2 text-xs text-muted-foreground">
          اكتبي مهامك بحرية. فكّري في كل سطر كمهمة — يمكنك تعديل التفاصيل بعد الحفظ.
        </p>

        <div className="mt-4 space-y-3">
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  analyse();
                }
              }}
              placeholder="مثال: اجتماع مع سارة 10:00 غداً"
              dir="rtl"
            />
            <Button type="button" variant="secondary" onClick={analyse} disabled={!text.trim()}>
              تحليل
            </Button>
          </div>

          {drafts.map((draft, i) => {
            const projectTracks = (workTracks ?? []).filter(
              (track) => track.projectId === draft.projectId,
            );
            const defaults = spaceSubLists[draft.spaceKey] ?? [];
            return (
              <div key={i} className="rounded-2xl border border-border bg-card p-3">
                <Input
                  value={draft.title}
                  onChange={(e) => updateDraft(i, { title: e.target.value })}
                  className="border-0 bg-transparent px-0 font-medium focus-visible:ring-0"
                  dir="rtl"
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">المساحة</Label>
                    <Select
                      value={draft.spaceKey}
                      onValueChange={(v) => {
                        const key = v as SpaceKey;
                        const dl = spaceSubLists[key] ?? [];
                        updateDraft(i, {
                          spaceKey: key,
                          subListId: dl[0]?.id ?? "",
                          projectId: key === "work" ? workProjects?.[0]?.id ?? "" : "",
                          trackId: "",
                        });
                      }}
                    >
                      <SelectTrigger dir="rtl" className="h-9 w-full text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent dir="rtl">
                        {spaces.map((s) => (
                          <SelectItem key={s.key} value={s.key}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">القائمة</Label>
                    <Select
                      value={draft.subListId || "none"}
                      onValueChange={(v) =>
                        updateDraft(i, { subListId: v === "none" ? "" : v })
                      }
                    >
                      <SelectTrigger dir="rtl" className="h-9 w-full text-xs">
                        <SelectValue placeholder="بلا" />
                      </SelectTrigger>
                      <SelectContent dir="rtl">
                        <SelectItem value="none">بلا</SelectItem>
                        {(spaceSubLists[draft.spaceKey] ?? []).map((sl) => (
                          <SelectItem key={sl.id} value={sl.id}>
                            {sl.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">التاريخ</Label>
                    <Input
                      type="date"
                      value={draft.dueDate}
                      onChange={(e) => updateDraft(i, { dueDate: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">الوقت</Label>
                    <Input
                      type="time"
                      value={draft.dueTime}
                      onChange={(e) => updateDraft(i, { dueTime: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  {draft.spaceKey === "work" && (workProjects?.length ?? 0) > 0 && (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">المشروع</Label>
                        <Select
                          value={draft.projectId || "none"}
                          onValueChange={(v) =>
                            updateDraft(i, { projectId: v === "none" ? "" : v, trackId: "" })
                          }
                        >
                          <SelectTrigger dir="rtl" className="h-9 w-full text-xs">
                            <SelectValue placeholder="بلا مشروع" />
                          </SelectTrigger>
                          <SelectContent dir="rtl">
                            <SelectItem value="none">بلا مشروع</SelectItem>
                            {workProjects!.map((project) => (
                              <SelectItem key={project.id} value={project.id}>
                                {project.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">المسار</Label>
                        <Select
                          value={draft.trackId || "none"}
                          onValueChange={(v) =>
                            updateDraft(i, { trackId: v === "none" ? "" : v })
                          }
                          disabled={!draft.projectId || projectTracks.length === 0}
                        >
                          <SelectTrigger dir="rtl" className="h-9 w-full text-xs">
                            <SelectValue
                              placeholder={
                                !draft.projectId
                                  ? "اختاري مشروعاً أولاً"
                                  : projectTracks.length === 0
                                    ? "لا مسارات في هذا المشروع"
                                    : "بلا مسار"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent dir="rtl">
                            {projectTracks.length === 0 ? (
                              <div className="px-3 py-2 text-xs text-muted-foreground">
                                لا مسارات في هذا المشروع بعد.
                              </div>
                            ) : (
                              <>
                                <SelectItem value="none">بلا مسار</SelectItem>
                                {projectTracks.map((track) => (
                                  <SelectItem key={track.id} value={track.id}>
                                    {track.name}
                                  </SelectItem>
                                ))}
                              </>
                            )}
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDrafts((d) => d.filter((_, idx) => idx !== i))}
                  className="mt-2 text-xs text-destructive underline underline-offset-2"
                >
                  إزالة
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex gap-2">
          <Button className="flex-1" onClick={saveAll} disabled={drafts.length === 0}>
            حفظ {drafts.length > 0 && `(${drafts.length})`}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            إلغاء
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
