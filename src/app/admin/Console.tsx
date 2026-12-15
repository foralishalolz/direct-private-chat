'use client';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Ban,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Eye,
  Flag as FlagIcon,
  GalleryHorizontalEnd,
  KeyRound,
  LockKeyhole,
  LogOut,
  Megaphone,
  MessageCircle,
  Phone,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldQuestion,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { dayMs, duration, type Lock } from '@/lib/model';
import { accountStatus, asset, blankOps, handleOf, reasonSample, type Dashboard } from '@/lib/ops';
import { request } from '@/ui/api';
import BanGate from '@/ui/BanGate';
import { Drawer, Identity, LogTable, stamp, statusBadge, type Selection } from './Review';

const sections = [
  ['Accounts', Users],
  ['Reports', FlagIcon],
  ['Appeals', ShieldQuestion],
  ['Messages', MessageCircle],
  ['Moments', GalleryHorizontalEnd],
  ['Calls', Phone],
  ['Access log', Activity],
  ['Audit trail', ClipboardList],
  ['App Status', Radio],
] as const;
type Section = (typeof sections)[number][0];
const filters: Record<Section, string[]> = {
  Accounts: ['All', 'Active', 'Restricted', 'Suspended', 'Banned', 'Guests'],
  Reports: ['All', 'Open', 'Resolved'],
  Appeals: ['All'],
  Messages: ['All', 'Couples', 'Direct'],
  Moments: ['All', '24 hours', 'Highlights'],
  Calls: ['All', 'Accepted', 'Ended', 'Missed', 'Declined'],
  'Access log': ['All', 'Successful', 'Failed', 'Blocked', 'Devices'],
  'Audit trail': ['All', 'Reviews', 'Decisions', 'Staff'],
  'App Status': ['All'],
};
const emptyMessages: Record<Section, string> = {
  Accounts: 'No matching accounts',
  Reports: 'No matching reports',
  Appeals: 'No pending appeals',
  Messages: 'No matching conversations',
  Moments: 'No active moments or highlights',
  Calls: 'No matching calls',
  'Access log': 'No matching sign-in events',
  'Audit trail': 'No matching audit events',
  'App Status': 'No status updates',
};
function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="oa-table">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h + i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export default function Console({
  home,
  signed,
  initialTime,
}: {
  home: string;
  signed: boolean;
  initialTime: number;
}) {
  const [auth, grant] = useState(signed),
    [password, pass] = useState(''),
    [data, set] = useState<Dashboard>(() => blankOps()),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [notice, flash] = useState('');
  const [section, go] = useState<Section>('Accounts'),
    [q, input] = useState(''),
    [filter, choose] = useState('All'),
    [panel, show] = useState<Selection | null>(null),
    [sample, display] = useState<Lock | null>(null),
    [tick, at] = useState(initialTime),
    [limit, more] = useState(50);
  const [statusMode, setStatusMode] = useState(data.status?.mode || 'online'),
    [statusTitle, setStatusTitle] = useState(data.status?.title || ''),
    [statusMessage, setStatusMessage] = useState(data.status?.message || '');
  async function load() {
    try {
      const next = await request<Dashboard>('ops');
      set(next);
      if (next.status) {
        setStatusMode(next.status.mode);
        setStatusTitle(next.status.title || '');
        setStatusMessage(next.status.message || '');
      }
      at(Date.now());
      fail('');
    } catch (e) {
      fail((e as Error).message);
      if ((e as Error).message.includes('Sign in')) {
        set(blankOps());
        grant(false);
      }
    }
  }
  const refresh = useEffectEvent(load);
  useEffect(() => {
    if (!auth) return;
    const init = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => {
      clearInterval(timer);
      clearTimeout(init);
    };
  }, [auth]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => flash(''), 2800);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  async function run(op: string, fields: Record<string, unknown> = {}, label = 'Updated') {
    if (busy) return;
    wait(true);
    fail('');
    try {
      if (op === 'login') {
        await request('ops', { op: 'login', password });
        pass('');
        grant(true);
        return;
      }
      if (op === 'logout') {
        await request('ops', { op: 'logout' });
        show(null);
        set(blankOps());
        grant(false);
        pass('');
        return;
      }
      if (op === 'setStatus') {
        await request('ops', { op: 'setStatus', ...fields });
        await load();
        show(null);
        flash(label);
        return;
      }
      await load();
      if (op === 'inspect') return;
      show(null);
      flash(label);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function navigate(next: Section, value = 'All') {
    go(next);
    input('');
    choose(value);
    more(50);
    show(null);
    fail('');
    document.querySelector('.ops-content')?.scrollTo({ top: 0 });
  }
  const lookup = (id: string | null) => data.users.find((p) => p.id === id);
  function review(id: string) {
    show({ kind: 'account', id });
    fail('');
  }
  function search(...items: unknown[]) {
    return items.join(' ').toLowerCase().includes(q.trim().toLowerCase().replace(/^@/, ''));
  }
  const matches = (id: string | null) => {
    const u = lookup(id);
    return [id, u?.username, u?.name].join(' ');
  };
  const count = (key: string) =>
    key === 'Appeals'
      ? data.users.filter((u) => u.appeal).length
      : key === 'Reports'
        ? data.reports.filter((r) => !r.resolved).length
        : 0;
  const alerts = data.history.filter((l) => /failed|denied|blocked/i.test(l.event));
  const profiles = data.users.filter(
    (u) =>
      search(matches(u.id), u.reason, u.bio) &&
      (section === 'Appeals'
        ? !!u.appeal
        : filter === 'All' || filter === accountStatus(u, tick) || (filter === 'Guests' && !u.username)),
  );
  const flags = data.reports.filter(
    (r) =>
      search(matches(r.subject), matches(r.reporter), r.category, r.kind, r.note, r.id) &&
      (filter === 'All' || (filter === 'Resolved') === !!r.resolved),
  );
  const threads = data.threads.filter(
    (r) => search(matches(r.a), matches(r.b)) && (filter === 'All' || (filter === 'Couples') === r.couple),
  );
  const posts = data.posts.filter(
    (p) =>
      search(matches(p.by), p.text, p.place, p.id, ...p.comments.map((c) => c.text)) &&
      (filter === 'All' || (filter === 'Highlights' ? !!p.highlighted : tick - p.at < dayMs)),
  );
  const calls = data.calls.filter(
    (c) =>
      search(matches(c.caller), matches(c.recipient), c.status, c.id) &&
      (filter === 'All' || filter === c.status),
  );
  const logs = data.history.filter((l) => {
    if (!search(l.actor, l.ip, l.location, l.device, l.detail, l.event, l.id, matches(l.account)))
      return false;
    const audit = l.actor === 'Operator' || l.actor === 'Community';
    if (audit !== (section === 'Audit trail')) return false;
    if (filter === 'All') return true;
    const patterns: Record<string, RegExp> = {
      Successful: /Signed in|Registered/,
      Failed: /failed/,
      Blocked: /blocked/,
      Devices: /device/i,
      Reviews: /review|report/i,
      Decisions: /Restricted|Suspended|Restored|Banned|removed|declined|revoked/,
      Staff: /Staff/,
    };
    return !!patterns[filter]?.test(l.event);
  });
  const resultCount = section === 'App Status' ? 0 : {
    Accounts: profiles,
    Appeals: profiles,
    Reports: flags,
    Messages: threads,
    Moments: posts,
    Calls: calls,
    'Access log': logs,
    'Audit trail': logs,
  }[section as Exclude<Section, 'App Status'>].length;
  const stats = [
    {
      title: 'Accounts',
      icon: Users,
      value: data.users.length,
      caption: `${data.users.reduce((n, u) => n + u.sessions, 0)} active sessions`,
      action: () => navigate('Accounts'),
    },
    {
      title: 'Open reports',
      icon: CircleAlert,
      value: count('Reports'),
      caption: `${count('Appeals')} appeals pending`,
      action: () => navigate('Reports', 'Open'),
    },
    {
      title: 'Enforcements',
      icon: Ban,
      value: data.users.filter((u) => accountStatus(u, tick) !== 'Active').length,
      caption: `${data.users.filter((u) => u.banned).length} permanent bans`,
      action: () => navigate('Accounts', 'Banned'),
    },
    {
      title: 'Sign-in alerts',
      icon: KeyRound,
      value: alerts.length,
      caption: 'Failed or blocked attempts',
      action: () => navigate('Access log', 'Failed'),
    },
  ];
  const back = (
    <a href={home} className="oa-home">
      <ArrowLeft size={17} />
      Return to App
    </a>
  );
  if (sample) return <BanGate lock={sample} preview logout={() => display(null)} />;
  if (!auth)
    return (
      <main className="ops ops-login">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run('login', { password });
          }}
        >
          <span className="ops-emblem">
            <LockKeyhole size={27} />
          </span>
          <h1>Staff sign in</h1>
          <p>bitchat · Trust & Safety</p>
          <label>
            Admin password
            <input
              aria-label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => pass(e.target.value)}
              required
            />
          </label>
          {error && <span className="oa-error">{error}</span>}
          <button className="oa-primary" disabled={busy}>
            Sign in <ArrowRight size={18} />
          </button>
          {back}
        </form>
      </main>
    );
  return (
    <main className="ops">
      <header className="ops-header">
        <span className="ops-emblem">
          <ShieldCheck size={20} />
        </span>
        <b>bitchat</b>
        <span className="ops-divider" />
        Operations
        <div />
        {back}
        <button className="oa-icon" title="Sign out" onClick={() => run('logout')}>
          <LogOut size={18} />
        </button>
      </header>
      <div className="ops-layout">
        <nav className="ops-nav">
          {sections.map(([name, I], i) => (
            <div key={name}>
              {[0, 3, 6].includes(i) && <h4>{i === 0 ? 'Moderation' : i === 3 ? 'Activity' : 'Security'}</h4>}
              <button key={name} aria-pressed={section === name} onClick={() => navigate(name)}>
                <I size={17} />
                {name}
                {count(name) > 0 && <span>{count(name)}</span>}
              </button>
            </div>
          ))}
          <div className="ops-preview">
            <button
              onClick={() =>
                display({ reason: reasonSample, reference: 'BA71F399', until: Date.now() + dayMs })
              }
            >
              <Eye size={17} />
              Preview suspension
            </button>
          </div>
        </nav>
        <div className="ops-content scroll">
          <div className="oa-main">
            <div className="oa-page">
              <div>
                <h1>{section}</h1>
                <p>
                  {section === 'Accounts'
                    ? 'Manage access, review activity and respond to reports.'
                    : section === 'Messages'
                      ? 'Reviewing a conversation requires a reason and is logged.'
                      : section === 'Calls'
                        ? 'Voice call history. Audio is never recorded.'
                        : section === 'Moments'
                          ? 'Active posts and saved Highlights.'
                          : section === 'Reports'
                            ? 'Review member reports and record a resolution.'
                            : section === 'Appeals'
                              ? 'Review requests for restored access.'
                              : section === 'Access log'
                                ? 'Sign-ins, attempts and device activity.'
                                : section === 'App Status'
                                  ? 'Control maintenance mode and app-wide announcements.'
                                  : 'Staff actions and moderation history.'}
                </p>
              </div>
              <button className="oa-btn" disabled={busy} onClick={() => void load()}>
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>
            {section === 'Accounts' && (
              <div className="oa-stats">
                {stats.map(({ icon: I, title, caption, value, action }) => (
                  <button key={title} onClick={action}>
                    <div>
                      <I size={17} />
                      {title}
                      <ArrowUpRight size={15} />
                    </div>
                    <strong>{value}</strong>
                    <small>{caption}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="oa-list">
              <div className="oa-tools">
                <label>
                  <Search size={17} />
                  <input
                    value={q}
                    aria-label="Search records"
                    onChange={(e) => {
                      input(e.target.value);
                      more(50);
                    }}
                    placeholder={'Search ' + section.toLowerCase()}
                  />
                  {q && (
                    <button onClick={() => input('')}>
                      <X size={16} />
                    </button>
                  )}
                </label>
                <div />
                {filters[section].length > 1 && (
                  <select
                    aria-label="Filter"
                    value={filter}
                    onChange={(e) => {
                      choose(e.target.value);
                      more(50);
                    }}
                  >
                    {filters[section].map((f) => (
                      <option key={f} value={f}>
                        {f === 'All' ? 'All ' + section.toLowerCase() : f}
                      </option>
                    ))}
                  </select>
                )}
                <span>
                  {resultCount} {resultCount === 1 ? 'record' : 'records'}
                </span>
              </div>
              {!resultCount && section !== 'App Status' ? (
                <div className="oa-empty">
                  <Search size={28} />
                  <h3>{emptyMessages[section]}</h3>
                </div>
              ) : section === 'App Status' ? (
                <div className="oa-status-panel">
                  <div className="oa-status-current">
                    <div className={`oa-status-badge oa-status-badge-${data.status?.mode || 'online'}`}>
                      {data.status?.mode === 'online' && <Wifi size={16} />}
                      {data.status?.mode === 'maintenance' && <Wrench size={16} />}
                      {data.status?.mode === 'announcement' && <Megaphone size={16} />}
                      {data.status?.mode === 'restricted' && <ShieldCheck size={16} />}
                      <span>{data.status?.mode || 'online'}</span>
                    </div>
                    {data.status?.updatedAt && (
                      <small>Updated {stamp(data.status.updatedAt)}</small>
                    )}
                  </div>
                  
                  <div className="oa-status-form">
                    <h3>Change Status</h3>
                    <div className="oa-status-modes">
                      <button
                        type="button"
                        className={`oa-status-mode-btn ${statusMode === 'online' ? 'active' : ''}`}
                        onClick={() => setStatusMode('online')}
                      >
                        <Wifi size={20} />
                        <span>Online</span>
                        <small>Normal operation</small>
                      </button>
                      <button
                        type="button"
                        className={`oa-status-mode-btn oa-status-mode-maintenance ${statusMode === 'maintenance' ? 'active' : ''}`}
                        onClick={() => setStatusMode('maintenance')}
                      >
                        <Wrench size={20} />
                        <span>Maintenance</span>
                        <small>Full screen overlay</small>
                      </button>
                      <button
                        type="button"
                        className={`oa-status-mode-btn oa-status-mode-announcement ${statusMode === 'announcement' ? 'active' : ''}`}
                        onClick={() => setStatusMode('announcement')}
                      >
                        <Megaphone size={20} />
                        <span>Announcement</span>
                        <small>Banner or overlay</small>
                      </button>
                      <button
                        type="button"
                        className={`oa-status-mode-btn oa-status-mode-restricted ${statusMode === 'restricted' ? 'active' : ''}`}
                        onClick={() => setStatusMode('restricted')}
                      >
                        <WifiOff size={20} />
                        <span>Restricted</span>
                        <small>Block all access</small>
                      </button>
                    </div>
                    
                    <label className="oa-status-field">
                      <span>Title (optional)</span>
                      <input
                        type="text"
                        value={statusTitle}
                        onChange={(e) => setStatusTitle(e.target.value)}
                        placeholder="Custom title for the status message"
                        maxLength={100}
                      />
                    </label>
                    
                    <label className="oa-status-field">
                      <span>Message (optional)</span>
                      <textarea
                        value={statusMessage}
                        onChange={(e) => setStatusMessage(e.target.value)}
                        placeholder="Custom message to display to users"
                        maxLength={500}
                        rows={3}
                      />
                    </label>
                    
                    <button
                      className="oa-btn oa-status-apply"
                      disabled={busy}
                      onClick={() => {
                        void run('setStatus', {
                          mode: statusMode,
                          title: statusTitle || undefined,
                          message: statusMessage || undefined,
                        }, 'Status updated');
                      }}
                    >
                      Apply Status
                    </button>
                  </div>
                </div>
              ) : section === 'Accounts' || section === 'Appeals' ? (
                <Table
                  head={[
                    'Account',
                    'Access',
                    section === 'Accounts' ? 'Sessions' : 'Appeal',
                    'Last seen',
                    'Location',
                    '',
                  ]}
                >
                  {profiles.slice(0, limit).map((u) => {
                    const last = data.history.find(
                      (l) => l.account === u.id && l.actor !== 'Operator' && l.actor !== 'Community',
                    );
                    return (
                      <tr key={u.id} onClick={() => review(u.id)}>
                        <td>
                          <Identity user={u} />
                        </td>
                        <td>
                          {statusBadge(u, tick)}
                          {u.appeal && <small>Appeal pending</small>}
                        </td>
                        <td>{section === 'Accounts' ? u.sessions : <p>{u.appeal}</p>}</td>
                        <td suppressHydrationWarning>
                          {stamp(last?.at || u.created)}
                          <small>{last?.device}</small>
                        </td>
                        <td>{last?.location || 'Unknown'}</td>
                        <td>
                          <button title={'Review ' + u.name} className="oa-icon">
                            <ChevronRight size={17} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </Table>
              ) : section === 'Reports' ? (
                <Table head={['Reason', 'Account', 'Reported by', 'Status', 'Date', '']}>
                  {flags.slice(0, limit).map((r) => (
                    <tr key={r.id} onClick={() => show({ kind: 'report', id: r.id })}>
                      <td>
                        <b>{r.category}</b>
                        <small>{r.kind}</small>
                      </td>
                      <td>
                        <Identity user={lookup(r.subject)} />
                      </td>
                      <td>{handleOf(lookup(r.reporter))}</td>
                      <td>
                        <span className={'oa-tag ' + (r.resolved ? 'active' : 'restricted')}>
                          {r.resolved ? 'Resolved' : 'Open'}
                        </span>
                      </td>
                      <td>{stamp(r.at)}</td>
                      <td>
                        <button className="oa-btn">Review</button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : section === 'Messages' ? (
                <Table head={['Participant', 'Participant', 'Type', 'Messages', 'Activity', '']}>
                  {threads.slice(0, limit).map((t) => (
                    <tr key={t.a + t.b} onClick={() => show({ kind: 'thread', id: t.a, peer: t.b })}>
                      <td>
                        <Identity user={lookup(t.a)} />
                      </td>
                      <td>
                        <Identity user={lookup(t.b)} />
                      </td>
                      <td>{t.couple ? 'Couple' : 'Direct'}</td>
                      <td>{t.total}</td>
                      <td>{stamp(t.changed)}</td>
                      <td>
                        <button className="oa-btn">Review</button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : section === 'Calls' ? (
                <Table head={['Caller', 'Recipient', 'Status', 'Duration', 'Started', '']}>
                  {calls.slice(0, limit).map((c) => (
                    <tr key={c.id} onClick={() => review(c.caller)}>
                      <td>
                        <Identity user={lookup(c.caller)} />
                      </td>
                      <td>
                        <Identity user={lookup(c.recipient)} />
                      </td>
                      <td>{c.status}</td>
                      <td>{c.answered && c.ended ? duration((c.ended - c.answered) / 1000) : '—'}</td>
                      <td>{stamp(c.started)}</td>
                      <td>
                        <button title="View caller" className="oa-icon">
                          <ChevronRight size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : section === 'Moments' ? (
                <div className="oa-moments">
                  {posts.slice(0, limit).map((p) => (
                    <button key={p.id} onClick={() => show({ kind: 'post', id: p.id })}>
                      <img src={asset(p.pic)} alt="" />
                      <div>
                        <b>{handleOf(lookup(p.by))}</b>
                        <small>
                          {p.highlighted ? 'Highlight' : stamp(p.at)} · {p.comments.length} comments
                        </small>
                        <p>{p.text || p.place}</p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <LogTable logs={logs.slice(0, limit)} open={(id) => show({ kind: 'event', id })} />
              )}
              {resultCount > limit && (
                <button className="oa-more" onClick={() => more(limit + 50)}>
                  Load more
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {panel && (
        <Drawer
          key={JSON.stringify(panel)}
          data={data}
          busy={busy}
          panel={panel}
          show={show}
          run={run}
          display={display}
          now={tick}
        />
      )}
      {(notice || error) && (
        <button
          className={'oa-toast ' + (error ? 'warning' : '')}
          onClick={() => {
            flash('');
            fail('');
          }}
        >
          {error || notice}
          <X size={15} />
        </button>
      )}
    </main>
  );
}
