// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  apply, composerEnterPlacement, hasTouchScreen, menuOwnsEnter, observeKeyDown, onKeyDown,
} from '../src/client/index.ts'

function setTouchPoints(points: number): void {
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: points })
}

/** Build a composer root with the attribute the Conversation shell sets. */
/** Give a composer root the Enter behavior of the DSH 0.3 composer keymap. */
function composerWithKeymap(root: HTMLElement, submitted: string[]): void {
  root.addEventListener('keydown', (event) => {
    const key = event as KeyboardEvent
    if (key.key !== 'Enter' || key.defaultPrevented) return
    if (key.isComposing || key.keyCode === 229) return
    if (key.shiftKey && !key.ctrlKey && !key.metaKey && !key.altKey) {
      root.textContent = `${root.textContent ?? ''}\n`
      key.preventDefault()
      return
    }
    submitted.push(root.textContent ?? '')
    root.textContent = ''
    key.preventDefault()
  })
}

function composer(): HTMLElement {
  const root = document.createElement('div')
  root.dataset.composerInput = ''
  root.contentEditable = 'true'
  root.tabIndex = 0
  document.body.append(root)
  return root
}

function press(target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init })
  Object.defineProperty(event, 'target', { value: target })
  onKeyDown(event)
  return event
}

/** A conversation service whose Enter placement records what it was given. */
function conversationWithEnter(): {
  conversation: { enter: { set: (action: string) => () => void } }
  placed: string[]
  restored: () => number
} {
  const placed: string[] = []
  let releases = 0
  return {
    conversation: {
      enter: {
        set: (action: string) => {
          placed.push(action)
          return () => { releases += 1 }
        },
      },
    },
    placed,
    restored: () => releases,
  }
}

afterEach(() => {
  document.body.replaceChildren()
  Reflect.deleteProperty(navigator, 'maxTouchPoints')
  vi.restoreAllMocks()
})

describe('touch Enter plugin', () => {
  it('reads the touch-screen flag from the page', () => {
    setTouchPoints(0)
    expect(hasTouchScreen()).toBe(false)
    setTouchPoints(5)
    expect(hasTouchScreen()).toBe(true)
  })

  it('places plain Enter on the line break through the composer face', () => {
    setTouchPoints(1)
    const { conversation, placed, restored } = conversationWithEnter()
    let release = (): void => {}
    apply({ conversation, effect: (setup) => { const undo = setup(); if (typeof undo === 'function') release = undo } })
    expect(placed).toEqual(['newline'])
    release()
    expect(restored()).toBe(1)
  })

  it('keeps the composer keymap in charge when the face exists', () => {
    setTouchPoints(1)
    const add = vi.spyOn(document, 'addEventListener')
    const { conversation } = conversationWithEnter()
    apply({ conversation, effect: (setup) => { setup() } })
    // The placement path must not fall back to the capture listener, which
    // would bypass IME handling and menu arbitration inside the composer.
    expect(add).not.toHaveBeenCalledWith('keydown', expect.any(Function), true)
  })

  it('replays Shift+Enter so the composer inserts the line break with the draft', () => {
    setTouchPoints(1)
    const root = composer()
    const submitted: string[] = []
    composerWithKeymap(root, submitted)
    root.textContent = 'draft'
    const event = press(root)
    expect(root.textContent).toBe('draft\n')
    expect(submitted).toEqual([])
    expect(event.defaultPrevented).toBe(true)
  })

  it('replays Shift+Enter once through the observed document', () => {
    setTouchPoints(1)
    const stop = observeKeyDown(document)
    try {
      const root = composer()
      const submitted: string[] = []
      composerWithKeymap(root, submitted)
      root.textContent = 'draft'
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      root.dispatchEvent(event)
      expect(root.textContent).toBe('draft\n')
      expect(submitted).toEqual([])
      expect(event.defaultPrevented).toBe(true)
    } finally {
      stop()
    }
  })

  it('leaves plain Enter to the composer when it does not consume the replay', () => {
    setTouchPoints(1)
    const stop = observeKeyDown(document)
    try {
      const root = composer()
      const submitted: string[] = []
      root.addEventListener('keydown', (event) => {
        const key = event as KeyboardEvent
        if (key.key !== 'Enter' || key.shiftKey) return
        submitted.push(root.textContent ?? '')
        event.preventDefault()
      })
      root.textContent = 'draft'
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      root.dispatchEvent(event)
      expect(submitted).toEqual(['draft'])
      expect(event.defaultPrevented).toBe(true)
    } finally {
      stop()
    }
  })

  it('reports no placement face when the conversation service publishes none', () => {
    // A service without the Enter face is the pre-0.2.3 shape.
    expect(composerEnterPlacement({ conversation: {}, effect: () => {} })).toBeNull()
    expect(composerEnterPlacement({ conversation: { enter: {} }, effect: () => {} })).toBeNull()
  })

  it('leaves every other gesture to the composer', () => {
    const root = composer()
    const submitted: string[] = []
    composerWithKeymap(root, submitted)
    // Accelerated send, line-break modifiers, IME composition, and a key
    // outside the composer all stay untouched.
    expect(press(root, { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(press(root, { metaKey: true }).defaultPrevented).toBe(false)
    expect(press(root, { shiftKey: true }).defaultPrevented).toBe(false)
    expect(press(root, { altKey: true }).defaultPrevented).toBe(false)
    expect(press(root, { isComposing: true }).defaultPrevented).toBe(false)
    expect(press(root, { key: 'a' }).defaultPrevented).toBe(false)
    const outside = document.createElement('input')
    document.body.append(outside)
    expect(press(outside).defaultPrevented).toBe(false)
    expect(submitted).toEqual([])
  })

  it('lets an open menu with a highlight keep Enter', () => {
    const menu = document.createElement('div')
    menu.setAttribute('role', 'listbox')
    menu.setAttribute('aria-activedescendant', 'row-1')
    document.body.append(menu)
    const root = composer()
    const submitted: string[] = []
    composerWithKeymap(root, submitted)
    root.textContent = 'draft'
    expect(menuOwnsEnter(document)).toBe(true)
    expect(press(root).defaultPrevented).toBe(false)
    expect(root.textContent).toBe('draft')
    expect(submitted).toEqual([])
  })

  it('ignores a menu that publishes no active row', () => {
    const menu = document.createElement('div')
    menu.setAttribute('role', 'listbox')
    document.body.append(menu)
    composer()
    expect(menuOwnsEnter(document)).toBe(false)
  })

  it('registers one listener while mounted and removes it at unload', () => {
    setTouchPoints(5)
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    let release = (): void => {}
    const ctx = { conversation: {}, effect: (deps: () => void | (() => void)) => { const undo = deps(); if (typeof undo === 'function') release = undo } }
    apply(ctx)
    expect(add).toHaveBeenCalledWith('keydown', expect.any(Function), true)
    release()
    expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function), true)
  })

  it('stops watching through the observer disposer', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const stop = observeKeyDown(document)
    expect(add).toHaveBeenCalledWith('keydown', expect.any(Function), true)
    stop()
    expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function), true)
  })

  it('does nothing on a page without a touch screen', () => {
    setTouchPoints(0)
    const add = vi.spyOn(document, 'addEventListener')
    let ran = false
    apply({ conversation: {}, effect: () => { ran = true } })
    expect(ran).toBe(false)
    expect(add).not.toHaveBeenCalled()
  })
})
