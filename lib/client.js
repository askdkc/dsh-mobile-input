window.__ModuleLoader__.load({ id: "dsh-touch-enter-plugin", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// src/client/index.ts
/**
* On a touch screen, plain Enter breaks the line instead of sending.
*
* A phone keyboard has no Shift key, so the key many IMEs label Enter is the
* only way to start a second paragraph. This plugin makes that key insert a
* line break when the page reports a touch screen and leaves sending to the
* Send button. Ctrl/Cmd+Enter still sends with accelerated delivery, and
* Shift+Enter still breaks the line.
*
* The plugin uses whichever plain-Enter face the page publishes:
*
* - `ctx.conversation.enter` (an optional placement face the composer may
*   publish): the composer reads this placement at gesture time, so `newline`
*   lets its own keymap perform the line break. IME composition, the `/` and
*   `@` menus, and undo history keep working because the composer decides.
* - A page without that face (including the released 0.3.0 line): the composer
*   handles Enter inside a Lexical command handler that an external plugin
*   cannot join. The plugin re-dispatches the plain Enter on the composer as
*   its own Shift+Enter gesture, so the composer's keymap inserts the line
*   break with the existing draft, selection, and undo history intact. The
*   original Enter is stopped before the composer can read it as a submit.
*/
/**
* Services this plugin waits for before it applies.
*
* The placement belongs to the conversation service, so the fiber must not
* apply before that service exists; exporting the list is how a Client bundle
* declares the dependency to the cordis loader.
*/
const inject = ["conversation"];
/**
* Whether the page has a touch screen.
*
* `maxTouchPoints` is the browser's own contact-point count: positive on a
* phone, tablet, or laptop with a touch screen, and zero on a desktop browser
* without one.
* @returns true when the device can be used by touch.
*/
function hasTouchScreen() {
	return typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
}
/**
* The composer's placement face, when this page publishes one.
*
* Not every DSH release publishes this face, so the shape is read defensively
* instead of assumed; a missing face selects the Shift+Enter replay below.
* @param ctx - Client plugin lifetime.
* @returns the placement face, or null when the page has none.
*/
function composerEnterPlacement(ctx) {
	const enter = ctx.conversation?.enter;
	const set = enter?.set;
	if (enter === void 0 || typeof set !== "function") return null;
	return { set: (action) => set.call(enter, action) };
}
/** The composer's editable root, as the Conversation shell marks it. */
const EDITOR_SELECTOR = "[data-composer-input]";
/** An open trigger menu, which owns Enter while it shows a highlight. */
const MENU_SELECTOR = "[role=\"listbox\"]";
/**
* Whether an open menu would consume this Enter.
*
* The command and reference menus pick their highlighted row on Enter, so a
* touch device must still reach them. Reading the live ARIA state keeps this
* to what a menu publishes: a menu with no active row passes the key back.
* @param doc - the document holding the composer.
* @returns true when a visible menu currently has an active option.
*/
function menuOwnsEnter(doc) {
	for (const menu of doc.querySelectorAll(MENU_SELECTOR)) {
		if (menu.getAttribute("aria-activedescendant") === null) continue;
		if (menu.hasAttribute("hidden") || menu.getAttribute("aria-hidden") === "true") continue;
		return true;
	}
	return false;
}
/** Replayed gestures belong to the composer; the capture listener must not handle them again. */
const replayedLineBreaks = /* @__PURE__ */ new WeakSet();
/**
* Ask the composer's own Shift+Enter path to insert a line break.
*
* The composer owns Enter inside a Lexical key command, so writing directly
* into the contenteditable (including through `execCommand`) bypasses
* Lexical's model and can drop the existing draft. Replaying the documented
* newline gesture instead lets Lexical insert the break while keeping the
* draft, selection, and undo history.
* @param target - the composer element that received the original Enter.
* @returns whether the composer consumed the replayed gesture.
*/
function insertLineBreak(target) {
	const composer = target.closest(EDITOR_SELECTOR);
	if (composer === null) return false;
	const lineBreak = new KeyboardEvent("keydown", {
		key: "Enter",
		code: "Enter",
		keyCode: 13,
		shiftKey: true,
		bubbles: true,
		cancelable: true,
		composed: true
	});
	replayedLineBreaks.add(lineBreak);
	composer.dispatchEvent(lineBreak);
	return lineBreak.defaultPrevented;
}
/**
* Decide one keydown before the composer sees it.
*
* Every other gesture returns untouched, so the composer keeps its own Enter
* behavior on a hardware keyboard.
* @param event - the keydown reaching the document.
*/
function onKeyDown(event) {
	if (replayedLineBreaks.has(event)) return;
	if (event.key !== "Enter" || event.defaultPrevented) return;
	if (event.isComposing || event.keyCode === 229) return;
	if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
	const target = event.target;
	if (!(target instanceof Element) || target.closest(EDITOR_SELECTOR) === null) return;
	if (menuOwnsEnter(target.ownerDocument)) return;
	if (!insertLineBreak(target)) return;
	event.preventDefault();
	event.stopPropagation();
}
/**
* Watch keydown on the document, before the composer's own listener.
*
* Capture reaches the composer before Lexical's listener on the editor root,
* which runs in the bubble phase.
* @param doc - the document holding the composer.
* @returns disposer stopping the watch.
*/
function observeKeyDown(doc) {
	const listener = (event) => {
		onKeyDown(event);
	};
	doc.addEventListener("keydown", listener, true);
	return () => {
		doc.removeEventListener("keydown", listener, true);
	};
}
/**
* Install the touch Enter behavior for as long as the plugin is loaded.
* @param ctx - Client plugin lifetime.
*/
function apply(ctx) {
	if (!hasTouchScreen()) return;
	const placement = composerEnterPlacement(ctx);
	if (placement !== null) {
		ctx.effect(() => placement.set("newline"));
		return;
	}
	ctx.effect(() => observeKeyDown(document));
}
exports.apply = apply;
exports.composerEnterPlacement = composerEnterPlacement;
exports.hasTouchScreen = hasTouchScreen;
exports.inject = inject;
exports.menuOwnsEnter = menuOwnsEnter;
exports.observeKeyDown = observeKeyDown;
exports.onKeyDown = onKeyDown;

return module.exports; } });
//# sourceMappingURL=client.js.map