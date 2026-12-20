import { X } from './symbols';
import { useState } from 'react';
import { Tag } from 'lucide-react';
import { Sheet, Avatar } from './UI';
import { useApp } from './store';

export function NicknameEditor({ peer, close, back }: { peer: string; close: () => void; back?: () => void }) {
  const { people, desk, pref } = useApp();
  const person = people[peer];
  const original = desk.prefs[peer]?.nickname || '';
  const [name, setName] = useState(original);
  const value = name.trim();
  function save(value: string) {
    pref(peer, { nickname: value || undefined });
    close();
  }
  return (
    <Sheet title="Personal nickname" close={close} back={back} className="nickname-sheet">
      <form
        className="nickname-editor"
        onSubmit={(e) => {
          e.preventDefault();
          save(value);
        }}
      >
        <div className="nickname-hero">
          <Avatar person={person} size={64} />
          <strong>{value || person.name}</strong>
          {value && value !== person.name && <small>{person.name}</small>}
        </div>
        <label htmlFor="nickname-input">Personal nickname</label>
        <div className="nickname-input">
          <Tag size={18} />
          <input
            id="nickname-input"
            aria-label="Nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={person.name}
            maxLength={40}
            autoComplete="off"
          />
          {name && (
            <button type="button" aria-label="Clear nickname" onClick={() => setName('')}>
              <X size={18} />
            </button>
          )}
        </div>
        <p className="helper">Only you see this nickname in your conversations.</p>
        <button className="primary" type="submit" disabled={value === original}>
          Save
        </button>
        {original && (
          <button type="button" className="nickname-remove" onClick={() => save('')}>
            Remove nickname
          </button>
        )}
      </form>
    </Sheet>
  );
}
