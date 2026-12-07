import { describe, expect, it } from 'vitest'
import { clampToRange, rangeSpan, timeAtBarX, timeFromDrag } from './scrubMath'

// A clip trimmed to 10s..30s, on a bar 200px wide starting at x=100.
const START = 10
const END = 30
const BAR = { left: 100, width: 200 }

describe('clampToRange', () => {
  it('keeps times inside the playable range', () => {
    expect(clampToRange(5, START, END)).toBe(10)
    expect(clampToRange(20, START, END)).toBe(20)
    expect(clampToRange(45, START, END)).toBe(30)
  })
})

describe('rangeSpan', () => {
  it('never returns zero, so callers can divide by it', () => {
    expect(rangeSpan(10, 30)).toBe(20)
    expect(rangeSpan(10, 10)).toBeGreaterThan(0)
  })
})

describe('timeAtBarX (click or drag on the scrub bar)', () => {
  it('maps a click to the matching point of the trimmed clip, not the raw file', () => {
    expect(timeAtBarX(100, BAR, START, END)).toBe(10) // left edge = startAt
    expect(timeAtBarX(200, BAR, START, END)).toBe(20) // middle
    expect(timeAtBarX(300, BAR, START, END)).toBe(30) // right edge = stopAt
  })

  it('clamps clicks past either end of the bar', () => {
    expect(timeAtBarX(0, BAR, START, END)).toBe(10)
    expect(timeAtBarX(999, BAR, START, END)).toBe(30)
  })

  it('does nothing while the bar has no width (not laid out yet)', () => {
    expect(timeAtBarX(150, { left: 100, width: 0 }, START, END)).toBeNull()
  })
})

describe('timeFromDrag (drag on the video itself)', () => {
  it('moves the playhead by the dragged fraction, from where the drag began', () => {
    expect(timeFromDrag(50, 200, 20, START, END)).toBe(25) // quarter of the bar = 5s
    expect(timeFromDrag(-50, 200, 20, START, END)).toBe(15)
    expect(timeFromDrag(0, 200, 20, START, END)).toBe(20) // drag back to origin undoes
  })

  it('stays inside the playable range', () => {
    expect(timeFromDrag(-400, 200, 20, START, END)).toBe(10)
    expect(timeFromDrag(400, 200, 20, START, END)).toBe(30)
  })

  it('does nothing while the track has no width', () => {
    expect(timeFromDrag(50, 0, 20, START, END)).toBeNull()
  })
})
