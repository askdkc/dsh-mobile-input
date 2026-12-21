// @vitest-environment jsdom
/**
 * The built browser half is not an ES module: DSH concatenates it into a
 * `/plugins` script and runs it as a classic script, so the artifact itself
 * must register through `window.__ModuleLoader__.load`. These tests read the
 * built `lib/client.js` and drive it the way the loader's factory contract
 * does — a regression here means the plugin silently never loads.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const BUNDLE = resolve(import.meta.dirname, '../lib/client.js')

/** One loader registration, as the bundle hands it to the page. */
interface Registration {
  id: string
  factory(require: (specifier: string) => unknown): Record<string, unknown>
}

/** Run the built bundle in its own loader queue and return what it registered. */
function loadBundle(): Registration[] {
  const registrations: Registration[] = []
  Object.defineProperty(window, '__ModuleLoader__', {
    configurable: true,
    value: { load: (registration: Registration) => { registrations.push(registration) } },
  })
  // The real page preloads a queue; the bundle only needs `load` to exist.
  new Function(readFileSync(BUNDLE, 'utf8'))()
  return registrations
}

/** Run an unpacked bundle once, with a require that would fail on any import. */
function unpack(): Record<string, unknown> {
  const [registration] = loadBundle()
  return registration.factory((specifier) => {
    throw new Error(`unexpected module-table request: ${specifier}`)
  })
}

afterEach(() => {
  Reflect.deleteProperty(window, '__ModuleLoader__')
  Reflect.deleteProperty(navigator, 'maxTouchPoints')
  vi.restoreAllMocks()
})

describe('built touch Enter bundle', () => {
  it('exists and is a classic-script loader registration', () => {
    expect(existsSync(BUNDLE)).toBe(true)
    const registrations = loadBundle()
    expect(registrations).toHaveLength(1)
    expect(registrations[0]?.id).toBe('dsh-touch-enter-plugin')
  })

  it('exports apply, the conversation dependency, and no module-table imports', () => {
    const client = unpack()
    expect(typeof client.apply).toBe('function')
    expect(client.inject).toEqual(['conversation'])
  })

  it('places plain Enter on the line break through the composer face', () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 1 })
    const client = unpack()
    const apply = client.apply as (ctx: unknown) => void
    const placed: string[] = []
    let undo: (() => void) | undefined
    apply({
      conversation: { enter: { set: (action: string) => { placed.push(action); return () => {} } } },
      effect: (setup: () => void | (() => void)) => { const released = setup(); if (typeof released === 'function') undo = released },
    })
    expect(placed).toEqual(['newline'])
    expect(typeof undo).toBe('function')
  })

  it('replays Shift+Enter where the page publishes no placement face', () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 1 })
    const client = unpack()
    const apply = client.apply as (ctx: unknown) => void
    const editor = document.createElement('div')
    editor.dataset.composerInput = ''
    document.body.append(editor)
    editor.textContent = 'draft'
    const submitted: string[] = []
    const onKeyDown = (raw: Event): void => {
      const event = raw as KeyboardEvent
      if (event.key !== 'Enter' || event.defaultPrevented) return
      if (event.shiftKey) {
        editor.textContent = `${editor.textContent ?? ''}\n`
        event.preventDefault()
      } else {
        submitted.push(editor.textContent ?? '')
        editor.textContent = ''
        event.preventDefault()
      }
    }
    editor.addEventListener('keydown', onKeyDown)
    let undo: (() => void) | undefined
    apply({
      conversation: {},
      effect: (setup: () => void | (() => void)) => {
        const released = setup()
        if (typeof released === 'function') undo = released
      },
    })
    try {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      editor.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
      expect(editor.textContent).toBe('draft\n')
      expect(submitted).toEqual([])
    } finally {
      undo?.()
      editor.removeEventListener('keydown', onKeyDown)
      document.body.replaceChildren()
    }
  })
})
