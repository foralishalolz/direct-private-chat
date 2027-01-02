import { Plus } from './symbols';
import { Bin } from './icons';
import { RecentList } from './RecentList';
import { useState } from 'react';
import {
  CalendarClock,
  Heart,
  Ellipsis,
  Phone as Handset,
  Info,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Star,
} from 'lucide-react';
import { clock, dayLabel, duration, firstName, real, stamp } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Empty, PersonRow, Row, Search, Sheet, useCallContacts } from './UI';
import { Icon } from './icons';
import './phone.css';

function CallDetail({ id, close }: { id: string; close: () => void }) {
  const { desk, people, open, update, now, startCall, displayName } = useApp(),
    p = people[id],
    fav = desk.favorites.includes(id);
  const calls = desk.calls.filter((c) => c.person === id);
  return (
    <Sheet title="Call Details" close={close}>
      <div className="call-detail">
        <div className="contact-hero">
          <Avatar person={p} size={88} />
          <h2>{displayName(id)}</h2>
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
function Recents({ favourites }: { favourites: boolean }) {
  const { people, desk, find, startCall, update, toast, now, blockedIds, displayName, folder } = useApp(),
    [info, details] = useState(''),
    [missed, select] = useState(false);
  const contacts = useCallContacts('');
  const known = new Set(contacts.map((p) => p.id));
  const favorites = desk.favorites.filter((id) => known.has(id));
  const visible = favorites;
  const list = desk.calls.filter(
    (c) =>
      people[c.person] &&
      folder(c.person) !== 'Spam' &&
      !blockedIds.includes(c.person) &&
      real(c.person) &&
      (!missed || c.type === 'missed'),
  );
  const pick = () =>
    find({
      title: 'Add Favorite',
      callContacts: true,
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
      {favourites ? (
        <>
          <div className="phone-label">
            <h3>Favourites</h3>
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
                <span className="quick-name">{displayName(id)}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <div className="phone-label">
        <h3>{missed ? 'Missed' : 'Recent'}</h3>
        {!!desk.calls.length && <button onClick={() => select(!missed)}>{missed ? 'Show all' : 'Missed'}</button>}
      </div>
      {!!list.length && (
        <RecentList
          rows={list.map((c, i) => ({
            key: c.id,
            heading:
              !missed && i > 0 && dayLabel(list[i - 1].at, now) !== dayLabel(c.at, now)
                ? dayLabel(c.at, now)
                : undefined,
            render: () => (
              <div className="recent-item">
                <button onClick={() => startCall(c.person)}>
                  <Avatar person={people[c.person]} size={47} />
                  <div>
                    <b className={c.type === 'missed' ? 'danger' : ''}>{displayName(c.person)}</b>
                    {people[c.person].username && <span className="recent-handle">@{people[c.person].username}</span>}
                    <small>
                      {c.type === 'missed' ? (
                        <PhoneMissed size={14} />
                      ) : c.type === 'incoming' ? (
                        <PhoneIncoming size={14} />
                      ) : (
                        <PhoneOutgoing size={14} />
                      )}
                      {c.type === 'missed' ? 'Missed' : c.type === 'incoming' ? 'Incoming' : 'Outgoing'}
                      {c.seconds > 0 ? ' · ' + duration(c.seconds) : ''}
                    </small>
                  </div>
                  <time>{missed ? stamp(c.at, now) : clock(c.at)}</time>
                </button>
                <button aria-label={'Details for ' + people[c.person].name} onClick={() => details(c.person)}>
                  <Info size={21} />
                </button>
              </div>
            ),
          }))}
        />
      )}
      {!list.length && (
        <div className="collection-empty">
          <span className="collection-emblem">{missed ? <PhoneMissed /> : <PhoneCall />}</span>
          <h3>{missed ? 'No missed calls' : 'No recent calls'}</h3>
          {!missed && !contacts.length && (
            <button className="primary" onClick={() => find({ title: 'Find People', mode: 'both' })}>
              Find friends
            </button>
          )}
          {!missed && !!contacts.length && (
            <button className="primary" onClick={() => find({ title: 'New Call', mode: 'call' })}>
              Start a call
            </button>
          )}
        </div>
      )}
      {info && people[info] && <CallDetail id={info} close={() => details('')} />}
    </>
  );
}
function Friends() {
  const { startCall, open } = useApp(),
    [q, set] = useState('');
  const list = useCallContacts(q);
  return (
    <div className="phone-users">
      <Search value={q} onChange={set} label="Search friends" />
      {list.map((p) => (
        <PersonRow key={p.id} p={p} select={() => open(p.id)} call={() => startCall(p.id)} />
      ))}
      {!list.length && <Empty icon={<Icon name="search" size={43} />} text="No matching contacts" />}
    </div>
  );
}
export default function Phone() {
  const [section, select] = useState<'recent' | 'friends' | 'favourites'>('recent');
  const [peer, schedule] = useState('');
  const [when, setWhen] = useState('');
  const { find, desk, update, people, now } = useApp();
  const call = () => find({ title: 'New call', mode: 'call' });
  const time = new Date(when).getTime();
  const reminders = (desk.reminders || []).filter((v) => people[v.id] && v.at > now);
  return (
    <div className="scroll full padded-page phone-page">
      <div className="toolbar">
        <Circle
          label="Call contacts"
          aria-pressed={section === 'friends'}
          onClick={() => select(section === 'friends' ? 'recent' : 'friends')}
        >
          <Ellipsis size={24} />
        </Circle>
        <span className="flex1" />
        <Circle label="New call" onClick={call}>
          <Handset size={21} />
          <Plus size={13} className="phone-plus" />
        </Circle>
      </div>
      <h1>Calls</h1>
      <div className="phone-shortcuts">
        <button onClick={call}>
          <i>
            <PhoneCall />
          </i>
          Call
        </button>
        <button
          onClick={() =>
            find({
              title: 'Schedule call',
              mode: 'select',
              callContacts: true,
              select: (id) => {
                schedule(id);
                setWhen('');
              },
            })
          }
        >
          <i>
            <CalendarClock />
          </i>
          Schedule
        </button>
        <button
          aria-pressed={section === 'favourites'}
          onClick={() => select(section === 'favourites' ? 'recent' : 'favourites')}
        >
          <i>
            <Heart />
          </i>
          Favourites
        </button>
      </div>
      {!!reminders.length && (
        <div className="lilac-list">
          {reminders.map((v) => (
            <button
              key={v.id}
              onClick={() => {
                schedule(v.id);
                const date = new Date(v.at);
                setWhen(new Date(v.at - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
              }}
            >
              <CalendarClock />
              {people[v.id].name} ·{' '}
              {new Date(v.at).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </button>
          ))}
        </div>
      )}
      <div key={section} className="phone-section">
        {section === 'friends' ? <Friends /> : <Recents favourites={section === 'favourites'} />}
      </div>
      {peer && people[peer] && (
        <Sheet title="Call reminder" close={() => schedule('')}>
          <div className="form-block">
            <h3>@{people[peer].username}</h3>
            <label>
              Date and time
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <button
              className="primary"
              disabled={!(time > now)}
              onClick={() => {
                if (time <= Date.now()) return;
                update((d) => {
                  d.reminders = [...(d.reminders || []).filter((v) => v.id !== peer), { id: peer, at: time }];
                });
                schedule('');
              }}
            >
              Save reminder
            </button>
            {reminders.some((v) => v.id === peer) && (
              <button
                className="danger secondary"
                onClick={() => {
                  update((d) => {
                    d.reminders = d.reminders?.filter((v) => v.id !== peer);
                  });
                  schedule('');
                }}
              >
                Remove reminder
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
