import { useEffect, useState } from 'react';
import { type Person } from '@/lib/model';
import { Sheet, Avatar, Empty } from './UI';
import { Users } from 'lucide-react';
import { request } from './api';
import { useApp } from './store';
type Friend = Person & { outgoing: boolean; accepted: boolean };
function useFriends() {
  const { poll, toast, error } = useApp(),
    [items, set] = useState<Friend[]>([]),
    [rev, bump] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () =>
      void request<Friend[]>('social')
        .then((v) => {
          if (active) set(v);
        })
        .catch(() => {});
    load();
    const i = setInterval(load, 8000);
    return () => {
      active = false;
      clearInterval(i);
    };
  }, [rev]);
  async function action(op: string, peer: string) {
    try {
      await request('social', { op, peer });
      bump((v) => v + 1);
      void poll();
      toast(op === 'invite' ? 'Request sent' : op === 'accept' ? 'You’re friends' : 'Removed');
    } catch (e) {
      error(e);
    }
  }
  return { items, action };
}
export function FriendButton({ person }: { person: Person }) {
  const { items, action } = useFriends(),
    f = items.find((i) => i.id === person.id);
  return (
    <button
      className="secondary friend-button"
      onClick={() => void action(!f ? 'invite' : f.accepted || f.outgoing ? 'remove' : 'accept', person.id)}
    >
      {!f ? 'Add friend' : f.accepted ? 'Remove friend' : f.outgoing ? 'Cancel request' : 'Accept request'}
      {person.privateAccount ? ' · Private' : ''}
    </button>
  );
}
export function FriendList({ close, back }: { close: () => void; back: () => void }) {
  const { items, action } = useFriends(),
    { remember, open, find } = useApp();
  return (
    <Sheet title="Friends and requests" close={close} back={back}>
      <p className="helper">
        Accept a request or exchange messages both ways to become friends. Private accounts only receive chats
        and calls from friends.
      </p>
      {items.map((p) => (
        <div key={p.id} className="friend-row">
          <button
            onClick={() => {
              remember([p]);
              find(null);
              close();
              open(p.id);
            }}
          >
            <Avatar person={p} size={38} />
            <span>
              {p.name}
              <small>{p.accepted ? 'Friends' : p.outgoing ? 'Requested' : 'Friend request'}</small>
            </span>
          </button>
          {!p.outgoing && !p.accepted && (
            <button className="blue" onClick={() => action('accept', p.id)}>
              Accept
            </button>
          )}
          <button onClick={() => action('remove', p.id)}>
            {p.accepted ? 'Remove' : p.outgoing ? 'Cancel' : 'Decline'}
          </button>
        </div>
      ))}
      {!items.length && <Empty icon={<Users />} text="No requests or friends yet" />}
    </Sheet>
  );
}
