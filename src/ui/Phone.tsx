import { Bin } from '@/ui/icons';
import { useState } from 'react';
import {
  Clock,
  Info,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
  Star,
  Voicemail,
} from 'lucide-react';
import { clock, dayLabel, duration, firstName, real, stamp } from '@/lib/model';
import { voicemail } from '@/lib/seed';
import { useApp } from './store';
import { Avatar, Circle, Empty, PersonRow, Row, Search, Segments, Sheet, usePeople } from './UI';
import { Icon } from './icons';
import { Player } from './Audio';
import './phone.css';

const options = ['Recents', 'Voicemail', 'Users'] as const;
function CallDetail({ id, close }: { id: string; close: () => void }) {
  const { desk, people, open, update, now, startCall } = useApp(),
    p = people[id],
    fav = desk.favorites.includes(id);
  const calls = desk.calls.filter((c) => c.person === id);
  return (
    <Sheet title="Call Details" close={close}>
      <div className="call-detail">
        <div className="contact-hero">
          <Avatar person={p} size={88} />
          <h2>{p.name}</h2>
          <p>@{p.username}</p>
        </div>
        <div className="contact-actions">
          <button
            className="glass"
            onClick={() => {
              close();
              open(id);
            }}
          >
            <Icon name="Messages" size={22} />
            Message
          </button>
          <button
            className="glass"
            onClick={() => {
              close();
              startCall(id);
            }}
          >
            <Icon name="Phone" size={21} />
            Call
          </button>
          <button
            className="glass"
            onClick={() =>
              update((d) => {
                d.favorites = fav ? d.favorites.filter((k) => k !== id) : [id, ...d.favorites];
              })
            }
          >
            <Star fill={fav ? 'currentColor' : 'none'} size={22} />
            {fav ? 'Unfavorite' : 'Favorite'}
          </button>
        </div>
        {!real(id) && (
          <div className="grouped">
            <Row
              icon={<PhoneIncoming />}
              onClick={() => {
                close();
                startCall(id, true);
              }}
            >
              Request a Call Back
            </Row>
          </div>
        )}
        <div className="grouped">
          {calls.map((c) => (
            <Row
              key={c.id}
              icon={
                c.type === 'missed' ? (
                  <PhoneMissed color="#ff3b30" />
                ) : c.type === 'incoming' ? (
                  <PhoneIncoming />
                ) : (
                  <PhoneOutgoing />
                )
              }
              end={<small>{c.seconds ? duration(c.seconds) : 'Unanswered'}</small>}
            >
              {dayLabel(c.at, now)} · {clock(c.at)}
            </Row>
          ))}
          {!!calls.length && (
            <Row
              danger
              icon={<Bin />}
              onClick={() => {
                update((d) => {
                  d.calls = d.calls.filter((c) => c.person !== id);
                });
                close();
              }}
            >
              Clear History with {firstName(p)}
            </Row>
          )}
        </div>
      </div>
    </Sheet>
  );
}
function Recents() {
  const { people, desk, find, startCall, update, toast, now, examples, blockedIds } = useApp(),
    [info, details] = useState(''),
    [missed, select] = useState(false);
  const visible = desk.favorites.filter((k) => people[k] && !blockedIds.includes(k) && (real(k) || examples));
  const list = desk.calls.filter(
    (c) =>
      people[c.person] &&
      !blockedIds.includes(c.person) &&
      (real(c.person) || examples) &&
      (!missed || c.type === 'missed'),
  );
  const pick = () =>
    find({
      title: 'Add Favorite',
      mode: 'select',
      select: (id) => {
        if (!desk.favorites.includes(id)) {
          update((d) => {
            d.favorites.push(id);
          });
          toast('Added to Favorites');
        } else toast('Already in Favorites');
      },
    });
  return (
    <>
      <div className="phone-label">
        <h3>Favorites</h3>
        <button aria-label="Add favorite" onClick={pick}>
          <Plus size={21} strokeWidth={2.4} />
        </button>
      </div>
      <div className="favorite-rail rail">
        {visible.map((id) => (
          <button
            onClick={() => startCall(id)}
            key={id}
            onContextMenu={(e) => {
              e.preventDefault();
              details(id);
            }}
          >
            <Avatar person={people[id]} size={64} />
            {firstName(people[id])}
          </button>
        ))}
        {!visible.length && (
          <button className="soft-icon" onClick={pick}>
            <Plus />
          </button>
        )}
      </div>
      <div className="phone-label">
        <h3>{missed ? 'Missed Calls' : 'Recent Calls'}</h3>
        <button onClick={() => select(!missed)}>{missed ? 'Show All' : 'Missed'}</button>
      </div>
      {list.map((c) => (
        <div className="recent-item" key={c.id}>
          <button onClick={() => startCall(c.person)}>
            <Avatar person={people[c.person]} size={47} />
            <div>
              <b className={c.type === 'missed' ? 'danger' : ''}>{people[c.person].name}</b>
              <small>
                {c.type === 'missed' ? (
                  <PhoneMissed size={14} />
                ) : c.type === 'incoming' ? (
                  <PhoneIncoming size={14} />
                ) : (
                  <PhoneOutgoing size={14} />
                )}
                {c.type === 'missed' ? 'Missed' : c.type === 'incoming' ? 'Incoming' : 'Outgoing'}
              </small>
            </div>
            <time>{stamp(c.at, now)}</time>
          </button>
          <button aria-label={'Details for ' + people[c.person].name} onClick={() => details(c.person)}>
            <Info size={21} />
          </button>
        </div>
      ))}
      {!list.length && (
        <Empty icon={<Clock size={43} />} text={missed ? 'No missed calls' : 'No recent calls'} />
      )}
      {info && <CallDetail id={info} close={() => details('')} />}
    </>
  );
}
function Mail() {
  const { desk, update, people, now, startCall, open } = useApp(),
    [visible, set] = useState('');
  const { examples, blockedIds } = useApp();
  const list = voicemail.filter(
    (v) => examples && !blockedIds.includes(v.id) && !desk.removedMail.includes(v.id),
  );
  return (
    <div className="mail-pane">
      <h2>Voicemail</h2>
      {list.map((v) => {
        const p = people[v.id],
          heard = desk.listened.includes(v.id),
          expanded = visible === v.id;
        return (
          <div key={p.id} className={'voicemail ' + (expanded ? 'expanded' : '')}>
            <button
              className="mail-head"
              aria-expanded={expanded}
              onClick={() => {
                if (!heard)
                  update((d) => {
                    d.listened.push(v.id);
                  });
                set(expanded ? '' : v.id);
              }}
            >
              <Avatar person={p} size={47} />
              <span>
                <b>{p.name}</b>
                <small>
                  {duration(v.length)} · {stamp(desk.calls.find((c) => c.person === p.id)?.at || now, now)}
                </small>
              </span>
              {!heard && <i className="unread-dot" />}
              <Icon name="right" size={15} className="muted" />
            </button>
            {expanded && (
              <div className="mail-body">
                <Player src={'/media/' + v.id + '.mp3'} seconds={v.length} transcript={v.text} />
                <div>
                  <button onClick={() => startCall(v.id)}>
                    <Icon name="Phone" size={18} />
                    Call
                  </button>
                  <button onClick={() => open(v.id)}>
                    <Icon name="Messages" size={20} />
                    Message
                  </button>
                  <button
                    aria-label="Delete voicemail"
                    onClick={() =>
                      update((d) => {
                        d.removedMail.push(v.id);
                      })
                    }
                  >
                    <Bin size={20} />
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {!list.length && <Empty text="No voicemails" icon={<Voicemail size={46} />} />}
    </div>
  );
}
function Users() {
  const { startCall, open } = useApp(),
    [q, set] = useState('');
  const list = usePeople(q, true).filter((p) => !p.members);
  return (
    <div className="phone-users">
      <Search value={q} onChange={set} placeholder="Search name or username" />
      {list.map((p) => (
        <PersonRow key={p.id} p={p} select={() => open(p.id)} call={() => startCall(p.id)} />
      ))}
      {!list.length && <Empty icon={<Icon name="search" size={43} />} text="No people found" />}
    </div>
  );
}
export default function Phone() {
  const [section, select] = useState<(typeof options)[number]>('Recents');
  const { find } = useApp();
  return (
    <div className="scroll full padded-page phone-page">
      <div className="title-line">
        <h1>Phone</h1>
        <Circle label="Find People" onClick={() => find({ title: 'Find People', mode: 'both' })}>
          <Icon name="search" size={23} />
        </Circle>
        <Circle label="New call" onClick={() => find({ title: 'New Call', mode: 'call' })}>
          <PhoneCall size={20} fill="currentColor" />
        </Circle>
      </div>
      <Segments options={options} value={section} onChange={select} />
      <div key={section} className="phone-section">
        {section === 'Recents' ? <Recents /> : section === 'Voicemail' ? <Mail /> : <Users />}
      </div>
    </div>
  );
}
