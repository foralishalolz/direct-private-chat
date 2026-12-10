type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };
export function dataSaver(): boolean {
  if (typeof navigator === "undefined") return false;
  if (typeof document !== "undefined" && document.documentElement.dataset.dataSaver === "true") return true;
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  return !!connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? "");
}
export function watchDeviceMode(userId: string) {
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  const apply = () => {
    let manual = false;
    try { manual = localStorage.getItem("bitchat-data-saver:" + userId) === "true"; } catch {}
    const saving = manual || !!connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? "");
    document.documentElement.dataset.dataSaver = String(saving);
  };
  apply(); connection?.addEventListener("change", apply);
  window.addEventListener("storage", apply); window.addEventListener("bitchat-device-change", apply);
  return () => { connection?.removeEventListener("change", apply); window.removeEventListener("storage", apply); window.removeEventListener("bitchat-device-change", apply); delete document.documentElement.dataset.dataSaver; };
}
export function setDataSaver(userId: string, enabled: boolean) {
  localStorage.setItem("bitchat-data-saver:" + userId, String(enabled));
  window.dispatchEvent(new Event("bitchat-device-change"));
}

/**
 * Follow the visible viewport so the iPhone keyboard cannot cover the composer.
 * The shell is fixed to the visual viewport, so the page itself never scrolls
 * and the field you are typing in never moves under your finger — that layout
 * churn is what used to dismiss the keyboard mid-sentence.
 */
export function watchViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const mobile = window.matchMedia("(max-width: 760px)");
  const root = document.documentElement;
  let frame = 0;
  let lastHeight = 0;
  const editing = () => {
    const node = document.activeElement as HTMLElement | null;
    if (!node) return false;
    return node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.tagName === "SELECT" || node.isContentEditable;
  };
  const clear = () => {
    root.style.removeProperty("--app-height");
    root.style.removeProperty("--app-offset");
    delete root.dataset.keyboardOpen;
  };
  const apply = () => {
    frame = 0;
    if (!mobile.matches || Math.abs(viewport.scale - 1) > .05) { clear(); return; }
    const height = Math.round(viewport.height);
    const keyboard = window.innerHeight - height > 140;
    // Ignore pixel-level pans and pinch noise; only real keyboard / rotation changes count.
    if (Math.abs(height - lastHeight) < 12 && root.dataset.keyboardOpen === String(keyboard)) return;
    lastHeight = height;
    root.style.setProperty("--app-height", height + "px");
    // A focused field owns the pan. Shifting the shell under the caret is what
    // blurred inputs and closed the keyboard, so the offset stays at zero.
    root.style.setProperty("--app-offset", keyboard || editing() ? "0px" : Math.round(viewport.offsetTop) + "px");
    root.dataset.keyboardOpen = String(keyboard);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(apply); };
  apply();
  viewport.addEventListener("resize", schedule);
  viewport.addEventListener("scroll", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("orientationchange", schedule);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", schedule);
    viewport.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("orientationchange", schedule);
    clear();
  };
}
