// Pure scrub-bar maths for VideoDemo, kept out of the component so it can be
// unit-tested without a <video> element or layout.
//
// The "playable range" is [start, end] = [startAt, stopAt ?? duration]: the
// clip the presenter actually sees, not the raw file.

/** Clamp a time into the playable range. */
export function clampToRange(t: number, start: number, end: number): number {
  return Math.max(start, Math.min(end, t))
}

/** Length of the playable range, floored so it never divides by zero. */
export function rangeSpan(start: number, end: number): number {
  return Math.max(0.0001, end - start)
}

/**
 * Absolute seek: the time under `clientX` on a bar laid out at
 * `rect.left .. rect.left + rect.width`. Clicks past either end land on that
 * end. Returns null when the bar has no width (not laid out yet).
 */
export function timeAtBarX(
  clientX: number,
  rect: { left: number; width: number },
  start: number,
  end: number,
): number | null {
  if (rect.width <= 0) return null
  const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  return clampToRange(start + frac * rangeSpan(start, end), start, end)
}

/**
 * Relative scrub: dragging `deltaPx` across a track `width` px wide moves the
 * playhead by the same fraction of the range, from where the drag began.
 * Returns null when the track has no width.
 */
export function timeFromDrag(
  deltaPx: number,
  width: number,
  anchorTime: number,
  start: number,
  end: number,
): number | null {
  if (width <= 0) return null
  return clampToRange(anchorTime + (deltaPx / width) * rangeSpan(start, end), start, end)
}
