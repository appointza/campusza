/**
 * Global fix for "the first click is ignored".
 *
 * Radix modal layers (Dialog, AlertDialog, DropdownMenu, Select, Popover with modal) set
 * `pointer-events: none` on <body> while open. When one layer opens another (e.g. a menu item
 * that opens a dialog, or a Select inside a Dialog) the style can be left behind after
 * everything closes, so the next mouse click anywhere is swallowed (keyboard Enter still works).
 * This guard removes the stale style as soon as no Radix layer is actually open.
 */
const OPEN_LAYER_SELECTOR = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[role="listbox"][data-state="open"]',
  "[data-radix-popper-content-wrapper]",
].join(",");

function clearIfStale() {
  const body = document.body;
  if (!body || body.style.pointerEvents !== "none") return;
  if (document.querySelector(OPEN_LAYER_SELECTOR)) return;
  body.style.removeProperty("pointer-events");
}

export function installPointerEventsGuard() {
  if (typeof window === "undefined" || typeof MutationObserver === "undefined") return;
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    // Let Radix finish its own close animation/cleanup first.
    window.setTimeout(() => {
      scheduled = false;
      clearIfStale();
    }, 50);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { attributes: true, attributeFilter: ["style"], childList: true });
  // Safety net: a pointerdown on a "dead" page fixes itself before the click is dispatched.
  window.addEventListener("pointerdown", clearIfStale, { capture: true });
}
