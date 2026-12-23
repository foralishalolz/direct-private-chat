// Only the author's own text belongs here. Keep it local to this tab, never in
// the synced desk, a notification, the other person's preview or the outbox.
type Surface = 'chat' | 'quick' | 'group';
type ComposerDraft = { text: string; reply?: string };
const prefix = 'bc-composer-v1:';
const fallback = new Map<string, ComposerDraft>();

export function composerDraft(owner: string, peer: string, surface: Surface) {
  const key = prefix + owner + ':' + peer + ':' + surface;
  function read(): ComposerDraft {
    const empty = { text: '' };
    if (fallback.has(key)) return fallback.get(key)!;
    try {
      const value = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (typeof value?.text !== 'string' || value.text.length > (surface === 'group' ? 3000 : 5000)) return empty;
      return { text: value.text, reply: typeof value.reply === 'string' ? value.reply : undefined };
    } catch {
      return empty;
    }
  }
  function write(text: string, reply?: string) {
    const value = { text, reply };
    try {
      if (text) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
      fallback.delete(key);
    } catch {
      // Some private tabs disable storage. Preserve navigation within the page.
      fallback.set(key, value);
    }
  }
  return { read, write };
}

export function clearComposerDrafts(owner: string, peer?: string) {
  const start = prefix + owner + ':' + (peer ? peer + ':' : '');
  for (const key of fallback.keys()) if (key.startsWith(start)) fallback.delete(key);
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(start)) sessionStorage.removeItem(key);
  } catch {}
}
