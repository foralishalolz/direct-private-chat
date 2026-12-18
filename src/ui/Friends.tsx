import { useState } from 'react';
import type { Person } from '@/lib/model';
import { Sheet, Avatar, Empty } from './UI';
import { Users, UserPlus, UserCheck, Clock3, ChevronDown } from 'lucide-react';
import { request } from './api';
import { useApp } from './store';

export function FriendButton({
  person,
  compact = false,
  decline = false,
  profile = false,
}: {
  person: Person;
  compact?: boolean;
  decline?: boolean;
  profile?: boolean;
}) {
  const { friendships, user, joinFor, poll, toast, error } = useApp();
  const [busy, set] = useState(false),
    [menu, toggle] = useState(false);
  const f = friendships.find((v) => v.person.id === person.id);
  const label = decline
    ? 'Decline'
    : !f
      ? 'Add friend'
      : f.accepted
        ? 'Remove friend'
        : f.outgoing
          ? 'Cancel request'
          : 'Accept request';
  const action = async () => {
    if (!user.registered) return joinFor(person.username);
    if (f?.accepted && !window.confirm('Remove ' + person.name + ' from friends?')) return;
    set(true);
    const op = !f ? 'invite' : f.accepted || f.outgoing || decline ? 'remove' : 'accept';
    try {
      await request('social', { op, peer: person.id });
      toast(
        op === 'invite'
          ? 'Request sent'
          : op === 'accept'
            ? 'You’re friends'
            : decline
              ? 'Request declined'
              : f?.accepted
                ? 'Friend removed'
                : 'Request cancelled',
      );
    } catch (e) {
      error(e);
    } finally {
      await poll();
      set(false);
      toggle(false);
    }
  };
  if (compact && f?.accepted) return null;
  const Mark = !f ? UserPlus : f.outgoing ? Clock3 : UserCheck;
  if (profile && (f?.accepted || f?.outgoing))
    return (
      <div className="profile-friend-control">
        <button className="secondary friend-button" aria-expanded={menu} onClick={() => toggle(!menu)} disabled={busy}>
          <Mark size={17} /> {f.accepted ? 'Friends' : 'Requested'} <ChevronDown size={15} />
        </button>
        {menu && (
          <div className="friend-menu">
            <button disabled={busy} onClick={() => void action()}>
              {label}
            </button>
            <button onClick={() => toggle(false)}>Cancel</button>
          </div>
        )}
      </div>
    );
  return (
    <button
      className={compact ? 'soft-icon' : 'secondary friend-button'}
      title={label}
      aria-label={label}
      disabled={busy}
      onClick={action}
    >
      {compact ? (
        <Mark size={19} />
      ) : (
        <>
          {profile && <Mark size={17} />} {label}
        </>
      )}
    </button>
  );
}
export function FriendsPanel({ pending = false, inspect }: { pending?: boolean; inspect: (p: Person) => void }) {
  const { friendships } = useApp();
  const list = friendships.filter((f) => pending !== f.accepted);
  if (!list.length && !pending) return <Empty icon={<Users />} text="No friends yet" />;
  return (
    <>
      {list.map(({ person: p, accepted, outgoing }) => (
        <div key={p.id} className="friend-row">
          <button onClick={() => inspect(p)}>
            <Avatar person={p} size={38} />
            <span>
              {p.name}
              <small>{accepted ? '@' + p.username : outgoing ? 'Sent request' : 'Friend request'}</small>
            </span>
          </button>
          {!accepted && !outgoing && <FriendButton person={p} decline />}
          <FriendButton person={p} />
        </div>
      ))}
    </>
  );
}
export function FriendList({ close, back }: { close: () => void; back: () => void }) {
  const { remember, find, friendships } = useApp();
  function inspect(p: Person) {
    remember([p]);
    close();
    find({ title: 'Find People', profileId: p.id });
  }
  return (
    <Sheet title="Friends and requests" close={close} back={back}>
      <p className="helper">
        Friendship starts when someone accepts a request. Private accounts only receive chats and calls from friends.
      </p>
      {friendships.some((f) => !f.accepted) && <h4>Requests</h4>}
      <FriendsPanel pending inspect={inspect} />
      <h4>Friends</h4>
      <FriendsPanel inspect={inspect} />
    </Sheet>
  );
}
