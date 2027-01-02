import { Heart, X } from './symbols';
import { Bin } from '@/ui/icons';
import { useState } from 'react';
import { Ban, Check, Gamepad2, Flag, HeartCrack, HeartHandshake, ShieldAlert } from 'lucide-react';
import { firstName, real } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Confirm, Empty, Row, Sheet } from './UI';
import { request } from './api';

export function MatchRows({
  id,
  close,
  space,
  jump = false,
}: {
  id: string;
  close: () => void;
  space?: () => void;
  jump?: boolean;
}) {
  const { showGames, setOpenSpace, room, people, act, send, open, user, buzz, toast, allowed } = useApp();
  const [disconnect, confirm] = useState(false),
    r = room(id),
    p = people[id],
    pending = r.letters.find((m) => m.kind === 'request' && !m.declined);
  if (!p || p.members) return null;
  function answer() {
    if (real(id) && !allowed('Couple requests')) return;
    if (!pending) send(id, { kind: 'request', text: 'Couple request' });
    else if (pending.by !== user.id) {
      act(id, { op: 'couple', on: true });
      buzz(25);
      toast('Connected with ' + firstName(p) + ' ❤️');
    }
    close();
    if (jump) open(id);
  }
  return (
    <div className="grouped match-rows">
      {r.bond.active ? (
        <>
          <Row
            icon={<Heart fill="currentColor" />}
            onClick={
              space ||
              (() => {
                close();
                setOpenSpace(id);
                open(id);
              })
            }
          >
            Love Space
          </Row>
          <Row
            icon={<Gamepad2 />}
            onClick={() => {
              close();
              showGames({ peer: id });
            }}
          >
            Play
          </Row>
          <Row icon={<HeartCrack />} danger onClick={() => confirm(true)}>
            Unmatch
          </Row>
        </>
      ) : pending ? (
        pending.by === user.id ? (
          <Row
            icon={<X />}
            onClick={() => {
              act(id, { op: 'undo', id: pending.id });
              toast('Request canceled');
            }}
          >
            Cancel Couple Request
          </Row>
        ) : (
          <>
            <Row icon={<HeartHandshake />} onClick={answer}>
              Accept Couple Request
            </Row>
            <Row icon={<X />} danger onClick={() => act(id, { op: 'decline', id: pending.id })}>
              Decline Request
            </Row>
          </>
        )
      ) : (
        <Row icon={<Heart />} onClick={answer}>
          Pair up
        </Row>
      )}
      {disconnect && (
        <Confirm
          title={'Unmatch with ' + firstName(p) + '?'}
          text="Love Space, shared pet, goals, games and memories will be removed for both of you. Your regular chat will stay."
          confirm="Unmatch"
          close={() => confirm(false)}
          action={() => {
            act(id, { op: 'couple', on: false });
            close();
            toast('Love Space closed');
          }}
        />
      )}
    </div>
  );
}
export function Report({
  id,
  kind = 'Profile',
  item,
  close,
}: {
  id: string;
  kind?: 'Profile' | 'Moment' | 'Message';
  item?: string;
  close: () => void;
}) {
  const { people, toast, error } = useApp(),
    [category, set] = useState(''),
    [note, write] = useState(''),
    [busy, wait] = useState(false);
  async function submit() {
    if (!category || busy) return;
    wait(true);
    try {
      await request('safety', { op: 'report', subject: id, kind, item, category, note });
      close();
      toast('Report submitted for review');
    } catch (e) {
      error(e);
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title={'Report ' + kind} close={close}>
      <div className="safety-report">
        <div className="report-person">
          <Avatar person={people[id]} size={45} />
          <div>
            <b>{people[id].name}</b>
            <small>@{people[id].username}</small>
          </div>
        </div>
        <div className="grouped">
          {['Spam', 'Impersonation', 'Harassment', 'Unsafe content', 'Other'].map((v) => (
            <Row key={v} onClick={() => set(v)} end={category === v ? <Check className="blue" size={18} /> : <span />}>
              {v}
            </Row>
          ))}
        </div>
        <textarea
          className="text-field"
          value={note}
          onChange={(e) => write(e.target.value)}
          aria-label="Add context for the review team (optional)"
          rows={3}
          maxLength={1500}
        />

        <button className="primary" disabled={!category || busy} onClick={submit}>
          {busy ? 'Submitting…' : 'Submit Report'}
        </button>
      </div>
    </Sheet>
  );
}
export function SafetyRows({ id, close }: { id: string; close: () => void }) {
  const { people, block, error } = useApp(),
    [action, set] = useState('');
  if (people[id]?.members) return null;
  return (
    <div className="grouped">
      {real(id) && (
        <Row icon={<Flag />} onClick={() => set('report')}>
          Report User
        </Row>
      )}
      <Row danger icon={<Ban />} onClick={() => set('block')}>
        Block User
      </Row>
      {action === 'block' && (
        <Confirm
          title={'Block ' + firstName(people[id]) + '?'}
          text="This stops messages, calls and shared activities, and ends any match. You can unblock them in Settings."
          confirm="Block"
          close={() => set('')}
          action={() => {
            close();
            void block(id, true).catch(error);
          }}
        />
      )}
      {action === 'report' && <Report id={id} close={() => set('')} />}
    </div>
  );
}
export function Blocked({ close, back }: { close: () => void; back: () => void }) {
  const { people, blockedIds, block, error } = useApp();
  return (
    <Sheet close={close} title="Blocked Users" back={back}>
      {blockedIds.length ? (
        <div className="person-list">
          {blockedIds.map((id) => (
            <div key={id} className="person-row">
              {people[id] && <Avatar person={people[id]} size={40} />}
              <b className="flex1">{people[id]?.name || 'Unavailable user'}</b>
              <button className="blue" onClick={() => block(id, false).catch(error)}>
                Unblock
              </button>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={<ShieldAlert size={40} />} text="No blocked users" />
      )}
    </Sheet>
  );
}
export function DeleteAccount({ close, back }: { close: () => void; back?: () => void }) {
  const { user, auth, toast } = useApp(),
    [password, set] = useState(''),
    [confirmation, type] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false);
  const can = confirmation === 'DELETE' && (!user.registered || !!password) && !busy;
  async function submit() {
    if (!can) return;
    wait(true);
    try {
      await auth({ op: 'deleteAccount', password, confirmation });
      close();
      toast(user.registered ? 'Account permanently deleted' : 'Guest data cleared');
    } catch (e) {
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Sheet title="Delete Account" className="deletion" close={close} back={back}>
      <form
        className="form-block"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="deletion-icon">
          <Bin size={27} />
        </div>
        <h2>{user.registered ? `Delete @${user.username}?` : 'Delete this guest account?'}</h2>
        <p>
          This permanently removes your profile, photos, Moments, calls, and conversations for both participants,
          including shared pets and games. This can’t be undone.
        </p>
        {user.registered && (
          <label>
            Confirm password
            <input
              required
              value={password}
              onChange={(e) => set(e.target.value)}
              aria-label="Confirm password"
              type="password"
              autoComplete="current-password"
            />
          </label>
        )}
        <label>
          Confirmation · DELETE
          <input
            required
            value={confirmation}
            onChange={(e) => type(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            aria-label="Confirmation"
          />
        </label>
        {error && <p className="danger">{error}</p>}
        <button className="primary red" disabled={!can}>
          {busy ? 'Deleting…' : 'Delete Permanently'}
        </button>
        <button className="secondary" type="button" onClick={close}>
          Cancel
        </button>
      </form>
    </Sheet>
  );
}
