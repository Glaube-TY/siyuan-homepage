export interface BackgroundScanTask {
  id: string;
  signals?: readonly string[];
  resolve(): Promise<{ enabled: boolean; intervalMs: number; run(): Promise<void> }>;
}

interface RegisteredTask {
  definition: BackgroundScanTask;
  nextAt: number;
  rerunRequested: boolean;
  stopped: boolean;
  removeSignalListeners(): void;
}
const tasks = new Map<string, RegisteredTask>();
const runningTasks = new Map<string, RegisteredTask>();
let timer: number | undefined;
let timerDueAt = Number.POSITIVE_INFINITY;
let listening = false;
const BACKGROUND_SCAN_CONCURRENCY = 2;

function nextPendingTask(): RegisteredTask | undefined {
  let earliestTask: RegisteredTask | undefined;
  for (const task of tasks.values()) {
    if (task.stopped || runningTasks.has(task.definition.id) || !Number.isFinite(task.nextAt)) continue;
    if (!earliestTask || task.nextAt < earliestTask.nextAt) earliestTask = task;
  }
  return earliestTask;
}

function schedule(): void {
  const nextTask = runningTasks.size < BACKGROUND_SCAN_CONCURRENCY ? nextPendingTask() : undefined;
  const now = Date.now();
  if (nextTask && timer !== undefined && timerDueAt <= Math.max(now, nextTask.nextAt)) return;
  if (timer !== undefined) window.clearTimeout(timer);
  timer = undefined;
  timerDueAt = Number.POSITIVE_INFINITY;
  if (!nextTask) return;
  const delay = Math.max(0, Math.min(60_000, nextTask.nextAt - now));
  timerDueAt = now + delay;
  timer = window.setTimeout(startDueTasks, delay);
}

function requestTaskWake(task: RegisteredTask): void {
  task.stopped = false;
  if (runningTasks.get(task.definition.id) === task) {
    task.rerunRequested = true;
    return;
  }
  task.rerunRequested = false;
  task.nextAt = Math.min(task.nextAt, Date.now());
}

async function runTask(task: RegisteredTask): Promise<void> {
  const id = task.definition.id;
  runningTasks.set(id, task);
  let nextAt = Date.now() + 60_000;
  try {
    const resolved = await task.definition.resolve();
    if (tasks.get(id) !== task || task.stopped) return;
    nextAt = resolved.enabled ? Date.now() + Math.max(1_000, resolved.intervalMs) : Number.POSITIVE_INFINITY;
    if (resolved.enabled) await resolved.run();
  } catch (error) {
    nextAt = Date.now() + 60_000;
    console.error(`[background-scheduler] ${task.definition.id} failed`, error);
  } finally {
    runningTasks.delete(id);
    if (tasks.get(id) === task) {
      if (task.stopped) {
        task.rerunRequested = false;
        task.nextAt = Number.POSITIVE_INFINITY;
      } else if (task.rerunRequested) {
        task.rerunRequested = false;
        task.nextAt = Date.now();
      } else {
        task.nextAt = nextAt;
      }
    }
    schedule();
  }
}

function startDueTasks(): void {
  timer = undefined;
  while (runningTasks.size < BACKGROUND_SCAN_CONCURRENCY) {
    const nextTask = nextPendingTask();
    if (!nextTask || nextTask.nextAt > Date.now()) break;
    tasks.delete(nextTask.definition.id);
    tasks.set(nextTask.definition.id, nextTask);
    void runTask(nextTask);
  }
  schedule();
}

function wake(): void { for (const task of tasks.values()) requestTaskWake(task); schedule(); }
function wakeWhenVisible(): void { if (document.visibilityState === "visible") wake(); }
function ensureListeners(): void { if (!listening) { listening = true; window.addEventListener("online", wake); document.addEventListener("visibilitychange", wakeWhenVisible); } }
function cleanupListeners(): void { if (listening && tasks.size === 0) { listening = false; window.removeEventListener("online", wake); document.removeEventListener("visibilitychange", wakeWhenVisible); } }

export function registerBackgroundScanTask(definition: BackgroundScanTask): () => void {
  tasks.get(definition.id)?.removeSignalListeners();
  const signalHandler = () => signalBackgroundScanTask(definition.id);
  const task: RegisteredTask = {
    definition,
    nextAt: Date.now(),
    rerunRequested: false,
    stopped: false,
    removeSignalListeners() {
      for (const signal of definition.signals ?? []) window.removeEventListener(signal, signalHandler);
    },
  };
  tasks.set(definition.id, task);
  ensureListeners();
  for (const signal of definition.signals ?? []) window.addEventListener(signal, signalHandler);
  schedule();
  return () => {
    if (tasks.get(definition.id) !== task) return;
    task.removeSignalListeners();
    tasks.delete(definition.id);
    cleanupListeners(); schedule();
  };
}

export function signalBackgroundScanTask(id: string): void {
  const task = tasks.get(id);
  if (task) requestTaskWake(task);
  schedule();
}

export function stopBackgroundScanTask(id: string): void {
  const task = tasks.get(id);
  if (task) {
    task.stopped = true;
    task.rerunRequested = false;
    task.nextAt = Number.POSITIVE_INFINITY;
  }
  schedule();
}
