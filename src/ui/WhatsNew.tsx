import { Gem } from './GlassEmoji';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { real, firstName } from '@/lib/model';
import { useApp } from './store';
import { Sheet } from './UI';
import { Icon, AlertIcon } from './icons';
import Notifications from './Notifications';

export default function WhatsNew({ close, back }: { close: () => void; back: () => void }) {
  const { people, rooms, open, find, showGames } = useApp();
  const [alerts, toggle] = useState(false);
  const partner = Object.keys(rooms)
    .sort((a, b) => Number(real(b)) - Number(real(a)))
    .find((id) => rooms[id].bond.active && people[id]);
  if (alerts) return <Notifications initialSettings close={close} back={() => toggle(false)} />;
  return (
    <Sheet title="What’s New" close={close} back={back} className="whats-new">
      <div className="update-heading">
        <img src="/app-192.png" alt="" />
        <div>
          <strong>bitchat 2.63.0</strong>
          <small>Love Space invites, video Moments and profile music</small>
        </div>
      </div>
      <button
        className="arcade-banner"
        onClick={() => {
          close();
          showGames({});
        }}
      >
        <div>
          <strong>Play Together</strong>
          <span>Six live board games</span>
        </div>
        <i>
          <Icon name="right" size={18} />
        </i>
      </button>
      <div className="grouped">
        <button
          onClick={() => {
            close();
            find({ title: 'New Call', mode: 'call' });
          }}
        >
          <span className="pref-square">
            <Icon name="Phone" size={20} />
          </span>
          <span>
            <b>Call a friend</b>
            <small>Video and live captions</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button onClick={() => toggle(true)}>
          <span className="pref-square">
            <AlertIcon size={20} />
          </span>
          <span>
            <b>Push notifications</b>
            <small>Choose previews, sounds and vibration</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button
          onClick={() => {
            close();
            if (partner) open(partner);
            else find({ title: 'Find People', mode: 'both' });
          }}
        >
          <img src="/media/puppy.webp" alt="" />
          <span>
            <b>Growing together</b>
            <small>
              {partner
                ? `Visit ${firstName(people[partner])} to care for a pet or play Same Wave.`
                : 'Find a partner to start your shared space.'}
            </small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button
          onClick={() => {
            close();
            find({ title: 'New Message', mode: 'message', allowGroups: true });
          }}
        >
          <span>
            <Gem glyph="🥰" />
          </span>
          <span>
            <b>Duo Instants</b>
            <small>Try Max light in White or Warm</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </div>
    </Sheet>
  );
}
