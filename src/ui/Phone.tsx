import { Plus } from './symbols';
import { Bin } from './icons';
import { RecentList } from './RecentList';
import { useState } from 'react';
import { Info, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOutgoing, Star } from 'lucide-react';
import { clock, dayLabel, duration, firstName, real, stamp } from '@/lib/model';
import { useApp } from './store';
import { Avatar, Circle, Empty, PersonRow, Row, Search, Segments, Sheet, useCallContacts } from './UI';
import { Icon } from './icons';
import './phone.css';

const options = ['Recents', 'Friends'] as const;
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
function Recents() {
  const { people, desk, find, startCall, update, toast, now, blockedIds, displayName, folder } = useApp(),
    [info, details] = useState(''),
    [missed, select] = useState(false);
  const contacts = useCallContacts('');
  const known = new Set(contacts.map((p) => p.id));
  const favorites = desk.favorites.filter((id) => known.has(id));
  const visible = favorites.length ? favorites : contacts.slice(0, 8).map((p) => p.id);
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
      {visible.length ? (
        <>
          <div className="phone-label">
            <h3>{favorites.length ? 'Favorites' : 'Quick call'}</h3>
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
        <h3>{missed ? 'Missed' : list.length ? dayLabel(list[0].at, now) : 'Recents'}</h3>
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
      <Search value={q} onChange={set} placeholder="Search friends" />
      {list.map((p) => (
        <PersonRow key={p.id} p={p} select={() => open(p.id)} call={() => startCall(p.id)} />
      ))}
      {!list.length && <Empty icon={<Icon name="search" size={43} />} text="No matching contacts" />}
    </div>
  );
}
export default function Phone() {
  const [section, select] = useState<(typeof options)[number]>('Recents');
  const { find } = useApp();
  return (
    <div className="scroll full padded-page phone-page">
      <div className="title-line">
        <h1>Calls</h1>
        <Circle label="Search people" onClick={() => find({ title: 'Friends', mode: 'both', callContacts: true })}>
          <Icon name="search" size={23} />
        </Circle>
        <Circle label="New call" onClick={() => find({ title: 'New Call', mode: 'call' })}>
          <PhoneCall size={20} fill="currentColor" />
        </Circle>
      </div>
      <Segments options={options} value={section} onChange={select} />
      <div key={section} className="phone-section">
        {section === 'Recents' ? <Recents /> : <Friends />}
      </div>
    </div>
  );
}
