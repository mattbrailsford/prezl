// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useUiScale } from './useUiScale'
import { useAppStore } from '@/state/store'

const scale = () => useAppStore.getState().preferences.uiScale

const key = (key: string, mods: KeyboardEventInit = { ctrlKey: true }) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...mods }))
  })

const wheel = (init: WheelEventInit) =>
  act(() => {
    window.dispatchEvent(new WheelEvent('wheel', { cancelable: true, ...init }))
  })

describe('useUiScale', () => {
  beforeEach(() => {
    useAppStore.setState((s) => ({ preferences: { ...s.preferences, uiScale: 1 } }))
    renderHook(() => useUiScale())
  })
  afterEach(() => cleanup())

  it('zooms with Ctrl/Cmd + = and - and resets with 0', () => {
    key('=')
    expect(scale()).toBeCloseTo(1.1)
    key('=', { metaKey: true })
    expect(scale()).toBeCloseTo(1.2)
    key('-')
    expect(scale()).toBeCloseTo(1.1)
    key('0')
    expect(scale()).toBe(1)
  })

  it('ignores the zoom keys without a modifier', () => {
    key('=', {})
    expect(scale()).toBe(1)
  })

  // Regression: a macOS trackpad pinch reaches the web view as ctrl+wheel.
  // Wheel zoom used to be bound, so a stray pinch rescaled the whole
  // presentation mid-talk.
  it('does not zoom on ctrl/cmd + wheel (trackpad pinch)', () => {
    wheel({ ctrlKey: true, deltaY: -100 })
    wheel({ ctrlKey: true, deltaY: 100 })
    wheel({ metaKey: true, deltaY: -100 })
    expect(scale()).toBe(1)
  })
})
