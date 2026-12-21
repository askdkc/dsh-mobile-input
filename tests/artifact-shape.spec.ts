// @vitest-environment jsdom
/**
 * Red evidence for the artifact contract: the shipped bundle before this
 * upgrade was plain ESM (`export { apply, ... }`), which the DSH client runs as
 * a classic script from the composed `/plugins` URL. A classic script cannot
 * contain `export`, so the page could not even evaluate the old artifact.
 */
import { describe, expect, it } from 'vitest'

/** The previous artifact's shape: a top-level ESM export list. */
const OLD_SHAPE = 'function apply(ctx) {}\nexport { apply };\n'

/** The shape DSH runs: a classic script that registers a factory. */
const LOADER_SHAPE = 'window.__ModuleLoader__.load({ id: "x", factory: () => ({}) });\n'

describe('client artifact contract', () => {
  it('rejects the previous ESM artifact when evaluated as a classic script', () => {
    expect(() => new Function(OLD_SHAPE)).toThrow(SyntaxError)
  })

  it('evaluates a loader registration as a classic script', () => {
    const registrations: unknown[] = []
    Object.defineProperty(window, '__ModuleLoader__', { configurable: true, value: { load: (row: unknown) => registrations.push(row) } })
    new Function(LOADER_SHAPE)()
    expect(registrations).toHaveLength(1)
  })
})
