import { useState } from 'react';
import type { Follow, FollowOp, Person } from '@/lib/model';
import { useApp } from './store';
import { request } from './api';
import { Avatar, Confirm } from './UI';

const notices: Record<FollowOp, string> = {
  follow: 'Follow request sent',
  acceptFollow: 'Follow request accepted',
  declineFollow: 'Follow request declined',
  cancelFollow: 'Follow request cancelled',
  removeFollower: 'Follower removed',
  unfollow: 'Unfollowed',
};

function useFollowAction(person: Person) {
  const { poll, error, toast, buzz } = useApp();
  const [busy, wait] = useState(false);
  async function run(op: FollowOp) {
    if (busy) return;
    wait(true);
    try {
      await request('social', { op, peer: person.id });
      buzz();
      toast(notices[op]);
    } catch (e) {
      error(e);
    } finally {
      await poll();
      wait(false);
    }
  }
  return { busy, run };
}

export function FollowButton({ person, wide = false }: { person: Person; wide?: boolean }) {
  const { follows, user, blockedIds } = useApp();
  const edge = follows.find((f) => f.outgoing && f.person.id === person.id);
  const { busy, run } = useFollowAction(person);
  const [confirm, ask] = useState(false);
  if (person.members || !user.registered || person.id === user.id || blockedIds.includes(person.id)) return null;
  const label = edge?.accepted ? 'Following' : edge ? 'Requested' : 'Follow';
  return (
    <>
      <button
        className={'follow-button' + (wide ? ' wide' : '') + (edge ? ' linked' : '')}
        title={edge?.accepted ? 'Unfollow' : edge ? 'Cancel follow request' : 'Send follow request'}
        disabled={busy}
        onClick={() => (edge?.accepted ? ask(true) : void run(edge ? 'cancelFollow' : 'follow'))}
      >
        {label}
      </button>
      {confirm && edge?.accepted && (
        <Confirm
          title={'Unfollow @' + person.username + '?'}
          text="Your chats and friendships will stay the same."
          confirm="Unfollow"
          action={() => void run('unfollow')}
          close={() => ask(false)}
        />
      )}
    </>
  );
}

function FollowRow({ edge, inspect }: { edge: Follow; inspect: (person: Person) => void }) {
  const { person, accepted, outgoing } = edge;
  const { busy, run } = useFollowAction(person);
  const [confirm, ask] = useState(false);
  return (
    <div className="person-row follow-row">
      <button className="person-pick" onClick={() => inspect(person)}>
        <Avatar person={person} size={42} />
        <span>
          <b>{person.name}</b>
          <small>@{person.username}</small>
        </span>
      </button>
      {outgoing ? (
        <FollowButton person={person} />
      ) : accepted ? (
        <button className="follow-button linked" disabled={busy} onClick={() => ask(true)}>
          Remove
        </button>
      ) : (
        <>
          <button className="follow-button" disabled={busy} onClick={() => void run('acceptFollow')}>
            Accept
          </button>
          <button className="follow-button linked" disabled={busy} onClick={() => void run('declineFollow')}>
            Decline
          </button>
        </>
      )}
      {confirm && (
        <Confirm
          title="Remove follower?"
          text={'@' + person.username + ' will need to request again.'}
          confirm="Remove"
          action={() => void run('removeFollower')}
          close={() => ask(false)}
        />
      )}
    </div>
  );
}

export function FollowList({ pending, inspect }: { pending: boolean; inspect: (person: Person) => void }) {
  const { follows } = useApp();
  return (
    <>
      {[false, true].map((outgoing) => {
        const group = follows.filter((f) => f.outgoing === outgoing && f.accepted !== pending);
        if (!group.length) return null;
        const heading = pending
          ? outgoing
            ? 'Sent requests'
            : 'Follow requests'
          : outgoing
            ? 'Following'
            : 'Followers';
        return (
          <section key={heading}>
            <h4>
              {heading} · {group.length}
            </h4>
            <div className="person-list">
              {group.map((edge) => (
                <FollowRow key={edge.person.id} edge={edge} inspect={inspect} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
