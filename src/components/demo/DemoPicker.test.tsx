// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DemoPicker } from './DemoPicker'
import { useAppStore } from '@/state/store'
import type { Demo } from '@/types'

// jsdom has no layout, so scrollIntoView is missing.
Element.prototype.scrollIntoView = function () {}

const demo = (title: string): Demo => ({ type: 'url', src: `https://example.com/${title}`, title })

const openPicker = (demos: Demo[]) =>
  act(() => useAppStore.setState({ demoState: { kind: 'picker', demos } }))
const closePicker = () => act(() => useAppStore.setState({ demoState: { kind: 'closed' } }))

const rowButton = (idx: number) =>
  document.querySelector<HTMLElement>(`[data-idx="${idx}"] button`)!
const isSelected = (idx: number) => rowButton(idx).className.includes('border-app-accent')

describe('DemoPicker', () => {
  beforeEach(() => {
    useAppStore.setState({ demoState: { kind: 'closed' } })
  })
  afterEach(() => cleanup())

  it('renders nothing while closed', () => {
    render(<DemoPicker />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('starts on the first row and moves with the arrow keys', () => {
    render(<DemoPicker />)
    openPicker([demo('a'), demo('b'), demo('c')])
    expect(isSelected(0)).toBe(true)

    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(isSelected(1)).toBe(true)
    expect(isSelected(0)).toBe(false)
  })

  // Regression: the selection used to survive a close, so a reopened picker
  // painted the previous session's row highlighted for one frame before a
  // reset effect moved it back to row 0. Effects run inside act(), so the
  // final DOM looks right either way; the flash shows up as a class change
  // on a row *after* the reopen commit. A fresh mount inserts the rows with
  // the right classes and never mutates them.
  it('reopens on the first row without repainting a stale selection', () => {
    render(<DemoPicker />)
    openPicker([demo('a'), demo('b'), demo('c')])
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(isSelected(2)).toBe(true)
    closePicker()

    const observer = new MutationObserver(() => {})
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] })
    openPicker([demo('x'), demo('y'), demo('z')])
    const classChanges = observer.takeRecords()
    observer.disconnect()

    expect(isSelected(0)).toBe(true)
    expect(isSelected(2)).toBe(false)
    expect(classChanges).toHaveLength(0)
  })
})
