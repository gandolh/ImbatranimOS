/**
 * The task strip's scroll. When the bar has more tasks than room, the strip scrolls sideways; these keep the focused
 * window's task whole in view and say which ends are cut, so each cut end can fade.
 */

/**
 * The width of the fade at a cut end, in px: 16, or 15% of a strip narrower than about 107 px, so a phone's strip keeps
 * its focused task clear. `Taskbar.tsx`'s mask classes spell the same numbers.
 */
export const STRIP_FADE = 16;

export type StripScroll = { scrollLeft: number; clientWidth: number; scrollWidth: number };

/** Which ends of the strip have tasks past them. */
export function cutEnds(strip: StripScroll): { start: boolean; end: boolean } {
  return {
    start: strip.scrollLeft > 0.5,
    end: strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 0.5,
  };
}

/**
 * Where the strip scrolls so a task is whole in view, clear of the fade where there is room for that and centred where
 * there is not (a strip narrower than the task shows its middle, where the icon is); null when it is in view already.
 * `task.left` is measured from the start of the strip's content.
 */
export function scrollToShow(task: { left: number; width: number }, strip: StripScroll): number | null {
  const max = strip.scrollWidth - strip.clientWidth;
  if (max <= 0) return null;
  const margin = task.width + 2 * STRIP_FADE <= strip.clientWidth ? STRIP_FADE : (strip.clientWidth - task.width) / 2;
  const earliest = task.left + task.width + margin - strip.clientWidth;
  const latest = task.left - margin;
  const wanted = Math.min(Math.max(strip.scrollLeft, earliest), latest);
  const next = Math.min(Math.max(wanted, 0), max);
  return Math.abs(next - strip.scrollLeft) < 0.5 ? null : next;
}
