# dsh-touch-enter-plugin

On a touch screen, a plain **Enter** breaks the line instead of sending.
Send with the **Send** button.

A phone keyboard has no Shift key, so the key many IMEs label Enter is the only
way to start a second paragraph. Without this plugin that key submits the
message instead. With it, that key inserts a line break and sending stays on
the button.

Ctrl+Enter and Cmd+Enter still send with accelerated delivery, Shift+Enter
still breaks the line, and a page without a touch screen is unchanged: plain
Enter sends there.

## Install

```sh
dsh plugin --profile web add ~/temp/dsh-mobile-input-plugin
```

The package declares `dsh.bundle`, so the command also appends it to the
profile's bundle list and its layer is applied on the next boot. Remove it with:

```sh
dsh plugin --profile web remove dsh-touch-enter-plugin
```

Verify the layer composed without booting:

```sh
dsh --profile web --dump-config | grep -A2 ui-touch-enter
```

## How it works

The plugin uses whichever plain-Enter face the page publishes.

When the conversation service exposes `ctx.conversation.enter`,
`ctx.conversation.enter.set('newline')` moves a bare Enter to the line break
for as long as the plugin is mounted. The composer reads that placement at
gesture time, so its own keymap performs the line break and IME composition,
the `/` and `@` menus, and undo history keep working. Unloading the plugin
returns the placement to `submit` by itself.

DSH 0.3.0 does not publish that optional face. For a page without it, a
document `keydown` capture listener sees a plain Enter inside
`[data-composer-input]` before the composer does. It stops the original event
and re-dispatches it on the composer as Shift+Enter, which is the composer's
own line-break gesture. Lexical updates its model through the normal keymap,
so the existing draft, caret, and undo history stay intact and a plain Enter
does not submit.

These gestures are passed through untouched:

- Ctrl+Enter, Cmd+Enter (accelerated send)
- Shift+Enter (the composer's own line break)
- Alt+Enter and apps expecting it
- IME composition (`isComposing`, `keyCode` 229)
- An open `/` or `@` menu that publishes an active row (`role="listbox"` with
  `aria-activedescendant`), which owns Enter to pick its highlight

## Requirements

The bundle declares `engines.dsh: ^0.2.3-alpha.4 || ^0.3.0-alpha.1`, which
includes DSH 0.3.0-rc.4. On an older DSH the plugin is refused as incompatible
rather than loading and quietly doing nothing useful. The fallback path is
verified against the DSH 0.3.0 composer.

## Development

```sh
pnpm install
pnpm test     # behavior tests, jsdom
pnpm build    # lib/index.js (Host half) + lib/client.js (browser half)
```

`lib/client.js` is a **classic script**, not an ES module: DSH concatenates it
into the composed `/plugins` URL and evaluates it as a script, so the artifact
must call `window.__ModuleLoader__.load({ id, factory })` with `id` equal to the
package name. `tests/bundle.spec.ts` reads the built file and drives that
factory, so a build that reverts to ESM fails the suite.

The Host half is inert; the plugin is browser-only.

## Limitations

- The touch decision is made once when the plugin loads. A device that gains or
  loses a touch screen keeps its placement until the page reloads.
- Detection uses `navigator.maxTouchPoints` alone, so a desktop computer with a
  touch screen also gets the line-break placement. Disable the plugin to
  restore Enter-as-send there.
- The fallback replays Shift+Enter on the composer's own keydown path. On a
  composer that does not consume that gesture, the plugin leaves the original
  Enter untouched rather than modifying the DOM itself.
