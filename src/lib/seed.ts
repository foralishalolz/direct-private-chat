import {
  art,
  blankRoom,
  dayMs,
  pictures,
  type Desk,
  type Draft,
  type Moment,
  type Person,
  type Self,
} from './model';

const person = (
  id: string,
  name: string,
  username: string,
  pic = id,
  nick?: string,
  members?: string[],
): Person => ({ id, name, username, pic: art(pic), nick, members });
export const friends: Person[] = [
  person('maya', 'Maya Bennett', 'mayab', 'ella'),
  person('noah', 'Noah Brooks', 'noahb'),
  person('crew', 'The Crew', 'thecrew', 'sam', undefined, ['ava', 'ben', 'sam']),
  person('mia', 'Mia Chen', 'miachen'),
  person('jordan', 'Jordan Ellis', 'jordy', 'marcus'),
  person('lily', 'Lily Collins', 'lilyc', 'liv'),
  person('ethan', 'Ethan Miller', 'ethan.m', 'leo'),
  person('sophia', 'Sophia Patel', 'sophia.p', 'zoe'),
  person('ryan', 'Ryan Park', 'ryanpark', 'kai'),
  person('nina', 'Nina Walsh', 'ninaw'),
  person('mom', 'Mom', 'helen.c'),
  person('ben', 'Ben Walker', 'benny'),
  person('sam', 'Sam Lee', 'samlee'),
  person('ava', 'Ava James', 'ava.james'),
  person('dad', 'Dad', 'jack.c'),
  person('priya', 'Priya Shah', 'priya'),
  person('josh', 'Josh Hayes', 'joshh', 'jordan'),
  person('grace', 'Grace Hall', 'gracehall', 'maya'),
  person('weekend', 'Weekend Plans', 'weekend', 'dad', undefined, ['priya', 'josh', 'nina']),
];
export const guest = (id = 'me'): Self => ({
  id,
  name: 'Alex Carter',
  username: 'alexcarter',
  pic: art('alex'),
  registered: false,
  bio: 'Usually by the water 🌊',
});
export const voicemail = [
  {
    id: 'maya',
    length: 10,
    text: 'Hey, I found that little spot by the water! The lights just came on and it looks so pretty. Meet me here at seven? Love you.',
  },
  {
    id: 'mom',
    length: 8,
    text: 'Hi honey, just checking if you are coming over on Sunday. Dad is making your favorite pasta. Call me when you get a second. Love you!',
  },
  {
    id: 'noah',
    length: 6,
    text: 'Hey! I left two tickets under your name at the front desk. Just come straight in and meet us upstairs. See you in a bit!',
  },
];
const replyLines: Record<string, string[]> = {
  maya: [
    'I was just thinking about you 🥹',
    'can we do a movie night later?',
    'i’ll bring the snacks, you pick the movie',
    'you’re my favorite ❤️',
    'okay, calling you in a bit',
  ],
  noah: [
    'wait I have a better idea 😂',
    'there’s live music at that place on 5th',
    'down to check it out?',
    'i’ll send the address',
  ],
  crew: ['I’m in!!', 'wait is everyone bringing something?', 'i’ve got dessert 🍰', 'see you there!'],
  mia: [
    'okayyy love that',
    'we need to take more pics this time',
    'wear the blue one!',
    'sending you the playlist now',
  ],
  jordan: ['say less 😎', 'I’ve got us a table outside', 'extra shot for me please', 'on my way!'],
  lily: ['ahhh I knew it!!', 'tell me everything', 'call later?', 'hahaha stop 😂'],
  ethan: [
    'Perfect, I’ll see you there!',
    'I’ll bring the camera this time 📸',
    'we have to get there before sunset',
    'alright sounds good',
  ],
  mom: ['Sounds lovely honey!', 'Give me a call when you get home', 'Love you ❤️'],
};
export function response(id: string, m: Draft, index: number): Draft {
  const t = m.text.toLowerCase();
  if (m.kind === 'photo') return { text: 'this one belongs in a frame!!' };
  if (m.kind === 'audio') return { text: 'just listened! I’m so in 😂' };
  if (m.kind === 'post') return { text: 'ok we need to do this too' };
  if (m.kind === 'pulse') return { text: 'Missing you more 🥹❤️' };
  if (m.kind === 'invite') return { text: 'grabbing popcorn 🍿' };
  if (/birthday/.test(t)) return { text: 'THANK YOUUU 🥹' };
  if (/i love you/.test(t)) return { text: 'I love you more ❤️' };
  if (/^(hi|hey|hello|heyy)\b/.test(t))
    return { text: id === 'maya' ? 'hiii you 🥰' : 'Hey! How’s your day going?' };
  if (t.includes('how are you')) return { text: 'so good! just got back from coffee, you?' };
  if (/^(ok|yes|sure)/.test(t)) return { text: 'perfect 🙌' };
  const pool = replyLines[id] || [
    'hahaha yes 😂',
    'what are you up to later?',
    'wait I’ll call you in a bit',
    'that sounds perfect!',
  ];
  return { text: pool[index % pool.length] };
}

export function seedDesk(me: string, now: number): Desk {
  const rooms: Desk['rooms'] = {},
    prefs: Desk['prefs'] = {};
  const mins = (m: number) => now - m * 60000;
  const photo = (i: number): Draft => ({ text: 'Photo', kind: 'photo', url: pictures[i] });
  type Sample = string | (Draft & { from?: string });
  function add(id: string, age: number, read: boolean, items: Sample[], pin?: number) {
    const rm = (rooms[id] = blankRoom());
    const end = mins(age);
    rm.letters = items.map((o, i) => {
      const data = typeof o === 'string' ? { text: o } : o,
        mine = data.text.startsWith('>');
      const from = typeof o === 'object' ? o.from : undefined;
      return {
        ...data,
        text: data.text.replace(/^>/, ''),
        id: `${id}${i}`,
        by: mine ? me : from || id,
        at: end - (items.length - i - 1) * 94000 - (i <= 1 ? dayMs : 0),
      };
    });
    rm.reads[me] = read ? end + 8000 : end - 40000;
    rm.reads[id] = end;
    if (pin) prefs[id] = { pin };
    return rm;
  }
  const maya = add(
    'maya',
    2,
    false,
    [
      'goodnight, sleep well 🤍',
      '>night you ❤️',
      'found our new spot for sunsets',
      photo(0),
      'it’s even prettier in person 🥹',
      { text: '>Wow, take me there tonight?', reactions: { maya: '❤️' } },
      '>I’ll bring the snacks',
      'yes please!!',
      'Miss you 🥹',
    ],
    1,
  );
  Object.assign(maya.bond, {
    togetherSince: now - 136 * dayMs,
    active: true,
    xp: 765,
    miss: 12,
    streak: 18,
    lastDay: Math.floor(now / dayMs),
    mood: { maya: '🥰' },
    goals: [
      { id: '1', text: 'Watch the sunrise together', done: true },
      { id: '2', text: 'Make pasta from scratch', done: false },
      { id: '3', text: 'Take a train up the coast', done: false },
    ],
    memories: [
      { id: 'm1', title: 'Our rooftop', pic: pictures[0], at: now - 32 * dayMs },
      { id: 'm2', title: 'Amalfi, day two', pic: pictures[1], at: now - 14 * dayMs },
    ],
  });
  const noah = add(
    'noah',
    4,
    true,
    [
      'Did you get home alright?',
      '>Yeah, thanks for the ride!',
      'Look who came to the party',
      photo(3),
      '>No way 😂',
      'he even has a little hat',
      '>Best dressed by far',
    ],
    2,
  );
  noah.typing.noah = now + 120000;
  add(
    'crew',
    12,
    true,
    [
      { text: 'are we doing sunday brunch?', from: 'ava' },
      '>Always down for brunch',
      { text: 'I found a new place', from: 'sam' },
      { ...photo(2), from: 'sam' },
      { text: 'they do those giant pancakes 🥞', from: 'ben' },
      {
        text: 'What time works?',
        kind: 'poll',
        from: 'ava',
        options: ['10:00 AM', '11:30 AM', '1:00 PM'],
        votes: { ava: 1, ben: 0, sam: 1 },
      },
    ],
    3,
  );
  add(
    'mia',
    15,
    true,
    [
      'what are you doing tonight?',
      '>Nothing yet!',
      'Hear me out 👀',
      { kind: 'audio', text: 'Voice message', url: '/media/mia.mp3', duration: 11 },
      '>Live music? yes please!',
      'okkk it’s a date',
    ],
    4,
  );
  add(
    'jordan',
    7,
    false,
    [
      'That hike was unreal',
      '>My legs are still sore 😂',
      'same lol',
      '>I’m working downtown today',
      'Coffee? ☕',
    ],
    5,
  );
  add(
    'lily',
    25,
    true,
    [
      'Just got back from the beach!',
      '>How was the weather?',
      photo(1),
      'sunny the whole time ☀️',
      { text: 'Photo', kind: 'once', url: pictures[6] },
      '>Take me next time!!',
    ],
    6,
  );
  add('ethan', 17, false, [
    'The photos came out so good',
    '>I want to see them!',
    'I can show you over dinner',
    '>That new spot by the park?',
    'Are we still on for tonight?',
  ]);
  add('sophia', 32, true, [
    'let’s grab food after work',
    '>Sounds good, Italian?',
    'yessss',
    { text: '>I’ll save you a seat!', reactions: { sophia: '❤️' } },
    'Loved “I’ll save you a seat!”',
  ]);
  add('ryan', 54, false, [
    'got tickets for us!',
    '>You’re a legend 🙌',
    'Meet outside at 7?',
    '>I might get there a little early',
    { kind: 'audio', url: '/media/noah.mp3', duration: 6, text: 'Voice message' },
  ]);
  add('nina', 83, true, ['he’s back!', '>Who??', photo(4), 'he lives here now', '>I’m obsessed 😂']);
  add('mom', 132, true, [
    'Will you be home on Sunday?',
    '>Of course! Want me to bring anything?',
    photo(5),
    'Your dad made this from scratch!',
    'See you Sunday ❤️',
  ]);
  add('weekend', 215, true, [
    { text: 'we need to book the train', from: 'priya' },
    '>I can do it',
    { text: 'thanks!', from: 'nina' },
    { text: 'I’ll send you my half', from: 'josh' },
  ]);
  prefs.weekend = { muted: true };
  add('dad', 1450, false, [
    'How’s the new place?',
    '>I’m finally unpacked',
    'Found a spare key in the garage',
    'Did you see the game last night?',
  ]);
  add('ava', 1650, true, ['made it!', '>send a picture!!', photo(6), 'Look at that view 😍']);
  add('sam', 2730, true, [
    'I’m at the bakery',
    '>Any croissants left?',
    'just one',
    'It has your name on it 🥐',
  ]);
  add('grace', 187, true, ['Hey Alex!', 'It’s Grace from the ceramics class', 'I found your sketchbook!']);
  prefs.grace = { folder: 'Unknown Senders' };
  add('josh', 1530, true, [
    'Weekend offer',
    'You’ve been selected for our travel giveaway.',
    'Claim your free trip today!',
  ]);
  prefs.josh = { folder: 'Spam' };
  add('priya', 3450, true, ['book club tonight?', '>On my way!', 'See you at the library']);
  prefs.priya = { folder: 'Archived' };
  const post = (
    by: string,
    pic: number,
    text: string,
    place: string,
    age: number,
    count: number,
    story = true,
  ): Moment => ({
    id: `post${by}${pic}`,
    at: mins(age),
    by,
    text,
    place,
    pic: pictures[pic],
    story,
    count,
    hearts: [],
    comments: [],
  });
  const moments = [
    post('maya', 1, 'Postcard kind of afternoon 🩵', 'Positano, Italy', 12, 142),
    post('mia', 2, 'A little catch up over coffee ☕', 'West Village', 43, 87),
    { ...post('jordan', 7, 'Last light on the coast 🌊', 'Golden hour', 83, 59), video: '/media/coast.mp4' },
    post('lily', 0, 'The city put on a show tonight', 'Brooklyn, NY', 136, 118),
    post('ava', 6, 'Already planning my way back', 'Amalfi Coast', 230, 46),
    post('ethan', 3, 'Birthday boy! 🎂', 'At home', 350, 67),
    post('nina', 4, 'My favorite little shadow', 'SoHo', 400, 42),
    post('sophia', 5, 'Made with love 🍰', 'The kitchen', 600, 79),
  ];
  moments[0].comments = [
    { id: 'c1', by: 'mia', text: 'Take me with you next time 😍' },
    { id: 'c2', by: 'noah', text: 'That blue!!' },
  ];
  moments.push(
    {
      ...post(me, 6, 'The first swim of summer', 'Italy', 4400, 21, false),
      highlighted: true,
      id: 'highlight1',
    },
    { ...post(me, 3, 'One happy pup', 'Home', 8400, 32, false), highlighted: true, id: 'highlight2' },
    {
      ...post(me, 0, 'Home for the summer', 'Brooklyn, NY', 12300, 24, false),
      highlighted: true,
      id: 'highlight3',
    },
  );
  return {
    rooms,
    prefs,
    moments,
    seen: ['postjordan7', 'postethan3', 'postnina4'],
    saved: ['postlily0'],
    dark: false,
    haptics: true,
    motion: true,
    favorites: ['maya', 'noah', 'mia', 'mom', 'jordan', 'lily'],
    calls: ['maya', 'ethan', 'noah', 'mom', 'jordan', 'mia', 'lily', 'dad', 'ava', 'maya', 'nina'].map(
      (person, i) => ({
        id: `call${i}`,
        person,
        at: mins([6, 28, 69, 92, 130, 255, 1510, 1630, 1920, 2410, 2940][i]),
        seconds: i % 4 === 1 ? 0 : 38 + i * 28,
        type: i % 4 === 1 ? 'missed' : i % 2 === 0 ? 'incoming' : 'outgoing',
      }),
    ),
    listened: ['noah'],
    removedMail: [],
  };
}
