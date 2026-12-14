import { type Desk, type Self } from './model';
export const guest = (): Self => ({
  id: '',
  name: '',
  username: '',
  pic: '',
  registered: false,
  bio: '',
});
export function seedDesk(): Desk {
  return {
    prefs: {},
    rooms: {},
    dark: true,
    palette: 'violet',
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
