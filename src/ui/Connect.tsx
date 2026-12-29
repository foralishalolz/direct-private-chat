import { useState } from 'react';
import { Check, ChevronRight, Copy, Heart, QrCode, Share, UserRoundPlus, Users } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { real } from '@/lib/model';
import { Avatar, Empty, Row, Sheet } from './UI';
import { MatchRows } from './Safety';
import { useApp } from './store';

// Lookup only. A friend must still send and the recipient must accept a request.
const code = (id: string) => id.replaceAll('-', '').slice(0, 10).toUpperCase();
export default function Connect() {
  const { pairWith, setPairWith, friendships, blockedIds, user, room, rooms, people, find, open, setOpenSpace, toast } =
    useApp();
  const [qr, show] = useState(false),
    [query, search] = useState(''),
    [copied, copy] = useState(false);
  const close = () => setPairWith('');
  const back = () => setPairWith('choose');
  const eligible = new Set(friendships.filter((f) => f.accepted).map((f) => f.person.id));
  const ids = [...new Set([...eligible, ...Object.keys(rooms).filter((id) => rooms[id].bond.active)])].filter(
    (id) => real(id) && id !== user.id && !blockedIds.includes(id) && people[id],
  );
  const status = (id: string) =>
    room(id).bond.active ? 2 : room(id).letters.some((m) => m.kind === 'request' && !m.declined) ? 1 : 0;
  const term = query.trim().replace(/^@/, '').toLowerCase();
  const matches = ids
    .filter(
      (id) =>
        !term ||
        code(id).toLowerCase() === term ||
        people[id].name.toLowerCase().includes(term) ||
        people[id].username?.toLowerCase().includes(term),
    )
    .sort((a, b) => status(b) - status(a));
  const url = location.origin + '/?pair=' + user.id;
  const add = () => {
    close();
    find({ title: 'Find People', mode: 'both' });
  };
  const selected = ids.includes(pairWith) ? people[pairWith] : null;
  if (qr)
    return (
      <Sheet title="Invite partner" close={close} back={() => show(false)}>
        <div className="invite-card">
          <QRCodeSVG className="connect-qr" value={url} size={196} marginSize={4} title="Love Space QR code" />
          <h3>@{user.username}</h3>
          <button
            className="secondary code-copy"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code(user.id));
                copy(true);
              } catch {
                toast('Copy unavailable');
              }
            }}
          >
            {code(user.id)}
            {copied ? <Check size={17} /> : <Copy size={17} />}
          </button>
          <button
            className="primary"
            onClick={async () => {
              try {
                if (navigator.share) await navigator.share({ title: 'Love Space', url });
                else {
                  await navigator.clipboard.writeText(url);
                  toast('Link copied');
                }
              } catch (e) {
                if (!(e instanceof Error && e.name === 'AbortError')) toast('Sharing unavailable');
              }
            }}
          >
            <Share size={18} /> Share invite
          </button>
        </div>
      </Sheet>
    );
  if (real(pairWith))
    return (
      <Sheet title="Love Space" back={back} close={close}>
        {selected ? (
          <>
            <div className="pair-focus">
              <Avatar person={selected} size={86} />
              <h2>{selected.name}</h2>
              <span>@{selected.username}</span>
            </div>
            <MatchRows id={selected.id} close={close} jump />
          </>
        ) : (
          <>
            <Empty icon={<Heart />} text={user.id === pairWith ? 'Your invite' : 'Friends only'} />
            <button className="primary" onClick={add}>
              <UserRoundPlus size={18} />
              Find friends
            </button>
          </>
        )}
      </Sheet>
    );
  return (
    <Sheet title="Love Space" close={close} className="connect-panel">
      <button className="invite-link" onClick={() => show(true)}>
        <Heart size={24} />
        <b>Invite partner</b>
        <QrCode size={24} />
      </button>
      <label className="pair-input">
        <span>Friend or invite code</span>
        <input
          value={query}
          autoComplete="off"
          spellCheck={false}
          aria-label="Friend or invite code"
          onChange={(e) => search(e.target.value)}
          maxLength={48}
        />
      </label>
      <div className="grouped pair-list">
        {matches.map((id) => (
          <Row
            key={id}
            icon={<Avatar person={people[id]} size={38} />}
            end={
              status(id) === 2 ? (
                <Heart size={18} fill="currentColor" />
              ) : status(id) === 1 ? (
                <small>Request</small>
              ) : (
                <ChevronRight size={17} />
              )
            }
            onClick={() => {
              if (!room(id).bond.active) return setPairWith(id);
              close();
              setOpenSpace(id);
              open(id);
            }}
          >
            {people[id].name}
          </Row>
        ))}
        {!matches.length && <Empty icon={<Users />} text={term ? 'No matching friends' : 'No friends yet'} />}
      </div>
      <button className="secondary" onClick={add}>
        <UserRoundPlus size={18} />
        Find friends
      </button>
    </Sheet>
  );
}
