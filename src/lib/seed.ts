import { art, type Desk, type Self } from './model';
export const guest = (): Self => ({
  id: '',
  name: '',
  username: '',
  pic: art('sunset'),
  registered: false,
  bio: '',
});
export function seedDesk(): Desk {
  return {
    prefs: {},
    rooms: {},
    dark: false,
    haptics: true,
    motion: true,
    moments: [],
    saved: [],
    seen: [],
    favorites: [],
    calls: [],
    listened: [],
    removedMail: [],
  };
}
