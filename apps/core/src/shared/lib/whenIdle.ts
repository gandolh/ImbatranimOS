/** Runs a task when the page has nothing else to do, and after two seconds even if it is never idle. */
export function whenIdle(task: () => void): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(task, { timeout: 2000 });
  else setTimeout(task, 0);
}
