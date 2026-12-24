import { preview, type Desk, type Letter } from './model';

export function shortText(value: string, max = 176) {
  const chars = Array.from(
    value
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('');
}

export function pushDetails(desk: Desk, kind: string, sender: string, message?: Letter, group?: string) {
  // Only explicitly selected previews can travel to the lock screen. Never serialize a Letter.
  const full = desk.pushPreview === 'full';
  const name = full || desk.pushPreview === 'sender' ? shortText(sender, 55) : '';
  const title = name ? (group && full ? name + ' · ' + shortText(group, 45) : name) : undefined;
  const body = full && message ? shortText(preview(message)) : undefined;
  const silent = kind === 'ring' ? desk.ringtone === false : desk.sounds === false;
  return { title, body, silent, vibration: !silent && desk.vibration !== false };
}
