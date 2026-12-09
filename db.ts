import type {
  AppPreferences,
  DayStatusEntry,
  Profile,
  SpaceKey,
  SpaceMeta,
  SubList,
  WorkMetric,
  WorkProject,
  WorkTrack,
  Task,
  WeekdaySetting,
} from "./types";
import {
  DEFAULT_PREFERENCES,
  DEFAULT_WORK_PROJECT,
  DEFAULT_WORK_SCHEDULE,
  DEFAULT_WORK_TRACKS,
  LEGACY_WORK_TRACK_IDS,
  SPACES,
} from "./types";

const DB_NAME = "alsondos-db";
const DB_VERSION = 3;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("tasks")) {
        const store = db.createObjectStore("tasks", { keyPath: "id" });
        store.createIndex("spaceKey", "spaceKey");
        store.createIndex("dueDate", "dueDate");
        store.createIndex("status", "status");
      }
      if (!db.objectStoreNames.contains("sub_lists")) {
        const store = db.createObjectStore("sub_lists", { keyPath: "id" });
        store.createIndex("spaceKey", "spaceKey");
      }
      if (!db.objectStoreNames.contains("spaces")) {
        const store = db.createObjectStore("spaces", { keyPath: "key" });
        store.createIndex("archived", "archived");
      }
      if (!db.objectStoreNames.contains("work_projects")) {
        const store = db.createObjectStore("work_projects", { keyPath: "id" });
        store.createIndex("spaceKey", "spaceKey");
      }
      if (!db.objectStoreNames.contains("work_tracks")) {
        const store = db.createObjectStore("work_tracks", { keyPath: "id" });
        store.createIndex("projectId", "projectId");
      }
      if (!db.objectStoreNames.contains("work_metrics")) {
        const store = db.createObjectStore("work_metrics", { keyPath: "id" });
        store.createIndex("trackId", "trackId");
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("day_status")) {
        db.createObjectStore("day_status", { keyPath: "date" });
      }
      if (!db.objectStoreNames.contains("daily_priorities")) {
        db.createObjectStore("daily_priorities", { keyPath: "date" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  const tx = db.transaction(storeName, mode);
  const committed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("تعذّر حفظ البيانات محليًا."));
    tx.onerror = () => reject(tx.error ?? new Error("تعذّر الوصول إلى البيانات المحلية."));
  });
  const [value] = await Promise.all([requestToPromise(fn(tx.objectStore(storeName))), committed]);
  return value;
}

export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getAllTasks(): Promise<Task[]> {
  return withStore("tasks", "readonly", (s) => s.getAll() as IDBRequest<Task[]>);
}

export async function putTask(task: Task): Promise<void> {
  await withStore("tasks", "readwrite", (s) => s.put(task));
}

export async function deleteTask(id: string): Promise<void> {
  await withStore("tasks", "readwrite", (s) => s.delete(id));
}

export async function clearAllTasks(): Promise<void> {
  await withStore("tasks", "readwrite", (s) => s.clear());
}

export async function getAllSubLists(): Promise<SubList[]> {
  return withStore("sub_lists", "readonly", (s) => s.getAll() as IDBRequest<SubList[]>);
}

export async function putSubList(list: SubList): Promise<void> {
  await withStore("sub_lists", "readwrite", (s) => s.put(list));
}

export async function deleteSubList(id: string): Promise<void> {
  await withStore("sub_lists", "readwrite", (s) => s.delete(id));
}

export async function detachSubListFromTasks(subListId: string): Promise<void> {
  const tasks = await getAllTasks();
  for (const task of tasks) {
    if (task.subListId === subListId) {
      await putTask({ ...task, subListId: null, updatedAt: Date.now() });
    }
  }
}

export async function getStoredSpaces(): Promise<SpaceMeta[]> {
  return withStore("spaces", "readonly", (s) => s.getAll() as IDBRequest<SpaceMeta[]>);
}

export async function getAllSpaces(): Promise<SpaceMeta[]> {
  const spaces = await getStoredSpaces();
  return spaces
    .filter((space) => !space.archived)
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

export async function putSpace(space: SpaceMeta): Promise<void> {
  await withStore("spaces", "readwrite", (s) => s.put(space));
}

export async function archiveSpace(key: SpaceKey): Promise<void> {
  const spaces = await withStore("spaces", "readonly", (s) =>
    s.getAll() as IDBRequest<SpaceMeta[]>,
  );
  const space = spaces.find((item) => item.key === key);
  if (space && !space.isDefault) {
    await putSpace({ ...space, archived: true });
  }
}

export async function getStoredWorkProjects(): Promise<WorkProject[]> {
  return withStore("work_projects", "readonly", (s) =>
    s.getAll() as IDBRequest<WorkProject[]>,
  );
}

export async function getAllWorkProjects(): Promise<WorkProject[]> {
  const projects = await getStoredWorkProjects();
  return projects.filter((project) => !project.archived).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function putWorkProject(project: WorkProject): Promise<void> {
  await withStore("work_projects", "readwrite", (s) => s.put(project));
}

export async function archiveWorkProject(id: string): Promise<void> {
  const project = (await getStoredWorkProjects()).find((item) => item.id === id);
  if (project && !project.isDefault) await putWorkProject({ ...project, archived: true });
}

export async function getStoredWorkTracks(): Promise<WorkTrack[]> {
  return withStore("work_tracks", "readonly", (s) =>
    s.getAll() as IDBRequest<WorkTrack[]>,
  );
}

export async function getAllWorkTracks(): Promise<WorkTrack[]> {
  const tracks = await getStoredWorkTracks();
  return tracks.filter((track) => !track.archived).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function putWorkTrack(track: WorkTrack): Promise<void> {
  await withStore("work_tracks", "readwrite", (s) => s.put(track));
}

export async function archiveWorkTrack(id: string): Promise<void> {
  const track = (await getStoredWorkTracks()).find((item) => item.id === id);
  if (track && !track.isDefault) await putWorkTrack({ ...track, archived: true });
}

export async function getAllWorkMetrics(): Promise<WorkMetric[]> {
  return withStore("work_metrics", "readonly", (s) =>
    s.getAll() as IDBRequest<WorkMetric[]>,
  );
}

export async function putWorkMetric(metric: WorkMetric): Promise<void> {
  await withStore("work_metrics", "readwrite", (s) => s.put(metric));
}

export async function getSetting<T>(key: string): Promise<T | null> {
  const row = await withStore("settings", "readonly", (s) =>
    s.get(key) as IDBRequest<{ key: string; value: T } | undefined>,
  );
  return row ? row.value : null;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  await withStore("settings", "readwrite", (s) => s.put({ key, value }));
}

export async function getDayStatus(date: string): Promise<DayStatusEntry | null> {
  const row = await withStore("day_status", "readonly", (s) =>
    s.get(date) as IDBRequest<DayStatusEntry | undefined>,
  );
  return row ?? null;
}

export async function setDayStatus(entry: DayStatusEntry): Promise<void> {
  await withStore("day_status", "readwrite", (s) => s.put(entry));
}

export async function getAllDayStatus(): Promise<DayStatusEntry[]> {
  return withStore("day_status", "readonly", (s) => s.getAll() as IDBRequest<DayStatusEntry[]>);
}

export interface DailyPriority {
  date: string;
  taskIds: string[];
  confirmed: boolean;
}

export async function getDailyPriority(date: string): Promise<DailyPriority | null> {
  const row = await withStore("daily_priorities", "readonly", (s) =>
    s.get(date) as IDBRequest<DailyPriority | undefined>,
  );
  return row ?? null;
}

export async function setDailyPriority(p: DailyPriority): Promise<void> {
  await withStore("daily_priorities", "readwrite", (s) => s.put(p));
}

export async function getAllDailyPriorities(): Promise<DailyPriority[]> {
  return withStore("daily_priorities", "readonly", (s) => s.getAll() as IDBRequest<DailyPriority[]>);
}

export const DEFAULT_PROFILE: Profile = {
  key: "profile",
  displayName: "",
  jobTitle: "",
  sleepTime: "23:00",
  wakeTime: "07:00",
  quietStart: null,
  quietEnd: null,
  eveningSummaryShownFor: null,
};

export async function seedIfNeeded(): Promise<void> {
  const existing = await getSetting<Profile>("profile");
  if (!existing) {
    await setSetting("profile", DEFAULT_PROFILE);

    const subLists: SubList[] = [];
    for (const space of SPACES) {
      space.defaultSubLists.forEach((name, i) => {
        subLists.push({
          id: uuid(),
          spaceKey: space.key,
          name,
          sortOrder: i,
          isDefault: true,
        });
      });
    }
    for (const list of subLists) await putSubList(list);

  }

  const existingSchedule = await getSetting<WeekdaySetting[]>("work_schedule");
  if (!existingSchedule) {
    await setSetting("work_schedule", DEFAULT_WORK_SCHEDULE.map((day) => ({ ...day })));
  }

  const existingSpaces = await getAllSpaces();
  if (existingSpaces.length === 0) {
    for (const space of SPACES) await putSpace(space);
  }

  const storedProjects = await getStoredWorkProjects();
  if (storedProjects.length === 0) {
    await putWorkProject(DEFAULT_WORK_PROJECT);
    for (const track of DEFAULT_WORK_TRACKS) {
      await putWorkTrack({ ...track, projectId: DEFAULT_WORK_PROJECT.id });
    }
  } else {
    await migrateLegacyTracks();
  }

  const preferences = await getSetting<AppPreferences>("preferences");
  if (!preferences) await setSetting("preferences", DEFAULT_PREFERENCES);
}

const LEGACY_TRACK_MAP: Record<string, string> = {
  "work-track-strategy": "track-leadership",
  "work-track-team": "track-internal-team",
  "work-track-agency": "track-external-parties",
  "work-track-after-sales": "track-after-sales",
};

async function migrateLegacyTracks(): Promise<void> {
  const stored = await getStoredWorkTracks();
  const storedProjects = await getStoredWorkProjects();
  const projectId = storedProjects[0]?.id ?? DEFAULT_WORK_PROJECT.id;

  for (const track of DEFAULT_WORK_TRACKS) {
    const alreadyThere = stored.some((item) => item.id === track.id);
    if (alreadyThere) continue;
    const legacy = stored.find((item) => LEGACY_TRACK_MAP[track.id] === item.id || item.id === track.id);
    await putWorkTrack({
      ...track,
      projectId,
      backgroundImage: legacy?.backgroundImage ?? null,
    });
  }

  const allTasks = await getAllTasks();
  for (const task of allTasks) {
    if (task.trackId && LEGACY_TRACK_MAP[task.trackId]) {
      await putTask({
        ...task,
        trackId: LEGACY_TRACK_MAP[task.trackId] ?? null,
        updatedAt: Date.now(),
      });
    }
  }

  const defaultTrackForProject = new Map<string, string>();
  for (const track of stored) {
    if (DEFAULT_WORK_TRACKS.some((d) => d.id === track.id) && !defaultTrackForProject.has(track.projectId)) {
      defaultTrackForProject.set(track.projectId, track.id);
    }
  }
  for (const task of allTasks) {
    if (task.spaceKey === "work" && task.trackId && !task.projectId) {
      const parent = stored.find((track) => track.id === task.trackId);
      const projectId = parent?.projectId ?? defaultTrackForProject.get(DEFAULT_WORK_PROJECT.id);
      if (projectId) {
        await putTask({ ...task, projectId, updatedAt: Date.now() });
      }
    }
  }

  const allMetrics = await getAllWorkMetrics();
  for (const metric of allMetrics) {
    if (metric.trackId && LEGACY_TRACK_MAP[metric.trackId]) {
      await putWorkMetric({ ...metric, trackId: LEGACY_TRACK_MAP[metric.trackId] ?? metric.trackId });
    }
  }

  for (const legacyId of LEGACY_WORK_TRACK_IDS) {
    const legacy = stored.find((item) => item.id === legacyId);
    if (legacy && !legacy.archived) {
      await putWorkTrack({ ...legacy, archived: true });
    }
  }
}

export async function exportAllData(): Promise<string> {
  const [tasks, subLists, spaces, projects, tracks, metrics, profile, workSchedule, preferences, dayStatus, dailyPriorities] =
    await Promise.all([
      getAllTasks(),
      getAllSubLists(),
      getStoredSpaces(),
      getStoredWorkProjects(),
      getStoredWorkTracks(),
      getAllWorkMetrics(),
      getSetting<Profile>("profile"),
      getSetting<WeekdaySetting[]>("work_schedule"),
      getSetting<AppPreferences>("preferences"),
      getAllDayStatus(),
      getAllDailyPriorities(),
    ]);
  return JSON.stringify(
    {
      version: 2,
      exportedAt: new Date().toISOString(),
      tasks,
      subLists,
      spaces,
      projects,
      tracks,
      metrics,
      profile,
      workSchedule,
      preferences,
      dayStatus,
      dailyPriorities,
    },
    null,
    2,
  );
}

export interface ImportPayload {
  version: number;
  tasks: Task[];
  subLists: SubList[];
  spaces?: SpaceMeta[];
  projects?: WorkProject[];
  tracks?: WorkTrack[];
  metrics?: WorkMetric[];
  profile: Profile | null;
  workSchedule: WeekdaySetting[] | null;
  preferences?: AppPreferences | null;
  dayStatus: DayStatusEntry[];
  dailyPriorities?: DailyPriority[];
}

function validateImportPayload(data: unknown): ImportPayload {
  if (typeof data !== "object" || data === null) {
    throw new Error("الملف لا يحتوي على بيانات صحيحة");
  }
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d["tasks"]) || !Array.isArray(d["subLists"])) {
    throw new Error("الملف لا يحتوي على بيانات صحيحة");
  }
  for (const key of ["spaces", "projects", "tracks", "metrics", "dayStatus", "dailyPriorities"]) {
    if (d[key] !== undefined && !Array.isArray(d[key])) {
      throw new Error("الملف لا يحتوي على قوائم صحيحة — استيراد ملغى.");
    }
  }
  for (const task of d["tasks"] as unknown[]) {
    const t = task as { id?: unknown; title?: unknown } | null;
    if (!t || typeof t.id !== "string" || !t.id || typeof t.title !== "string") {
      throw new Error("الملف يحتوي على مهمة غير صالحة — استيراد ملغى.");
    }
  }
  for (const list of d["subLists"] as unknown[]) {
    const sl = list as { id?: unknown } | null;
    if (!sl || typeof sl.id !== "string" || !sl.id) {
      throw new Error("الملف يحتوي على قائمة غير صالحة — استيراد ملغى.");
    }
  }
  return data as ImportPayload;
}

export async function importAllData(json: string): Promise<void> {
  let data: ImportPayload;
  try {
    data = JSON.parse(json) as ImportPayload;
  } catch {
    throw new Error("صيغة الملف غير صحيحة");
  }
  data = validateImportPayload(data);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      ["tasks", "sub_lists", "spaces", "work_projects", "work_tracks", "work_metrics", "settings", "day_status", "daily_priorities"],
      "readwrite",
    );
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("تعذّر استيراد النسخة الاحتياطية."));
    tx.onabort = () => reject(tx.error ?? new Error("تم إلغاء استيراد النسخة الاحتياطية."));

    try {
      const tasks = tx.objectStore("tasks");
      for (const task of data.tasks) tasks.put(task);
      const subLists = tx.objectStore("sub_lists");
      for (const subList of data.subLists) subLists.put(subList);
      const spaces = tx.objectStore("spaces");
      for (const space of data.spaces ?? []) spaces.put(space);
      const projects = tx.objectStore("work_projects");
      for (const project of data.projects ?? []) projects.put(project);
      const tracks = tx.objectStore("work_tracks");
      for (const track of data.tracks ?? []) tracks.put(track);
      const metrics = tx.objectStore("work_metrics");
      for (const metric of data.metrics ?? []) metrics.put(metric);
      if (data.profile) tx.objectStore("settings").put({ key: "profile", value: data.profile });
      if (data.workSchedule) tx.objectStore("settings").put({ key: "work_schedule", value: data.workSchedule });
      if (data.preferences) tx.objectStore("settings").put({ key: "preferences", value: data.preferences });
      const dayStatus = tx.objectStore("day_status");
      for (const day of data.dayStatus ?? []) dayStatus.put(day);
      const dailyPriorities = tx.objectStore("daily_priorities");
      for (const priority of data.dailyPriorities ?? []) dailyPriorities.put(priority);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function todayStr(): string {
  return toDateString(new Date());
}

export function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function spaceLabel(key: SpaceKey): string {
  const space = SPACES.find((item) => item.key === key);
  return space ? space.name : key;
}
