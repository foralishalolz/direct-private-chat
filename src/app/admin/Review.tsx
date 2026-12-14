import { Bin } from '@/ui/icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Ban, Check, ChevronRight, Eye, KeyRound, LockKeyhole, ShieldAlert, X } from 'lucide-react';
import { scopes, type Lock, type Scope } from '@/lib/model';
import {
  accountStatus,
  asset,
  handleOf,
  reasonSample,
  type Dashboard,
  type Evidence,
  type Log,
  type Profile,
} from '@/lib/ops';
import { request } from '@/ui/api';
import { examples } from './demo';

export type Selection = {
  kind: 'account' | 'event' | 'report' | 'thread' | 'post';
  id: string;
  peer?: string;
  reason?: string;
  item?: string;
};
type Control = {
  data: Dashboard;
  panel: Selection;
  busy: boolean;
  now: number;
  removed: string[];
  preview: boolean;
  display: (sample: Lock) => void;
  show: (item: Selection | null) => void;
  run: (op: string, fields: Record<string, unknown>, label?: string) => Promise<void>;
};
export const stamp = (at: number) =>
  new Date(at).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
export const statusBadge = (u: Profile, now: number) => {
  const s = accountStatus(u, now);
  return <span className={'oa-tag ' + s.toLowerCase()}>{s}</span>;
};
export function Identity({ user }: { user?: Profile }) {
  return user ? (
    <span className="oa-id">
      <img src={asset(user.pic)} alt="" />
      <span>
        <b>{user.name}</b>
        <small>{handleOf(user)}</small>
      </span>
    </span>
  ) : (
    <span className="oa-muted">Deleted account</span>
  );
}
export function LogTable({ logs, open }: { logs: Log[]; open: (id: string) => void }) {
  return (
    <div className="oa-table">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Actor</th>
            <th>Location</th>
            <th>Device</th>
            <th>When</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id} onClick={() => open(l.id)}>
              <td>
                <b className={/failed|denied|blocked|ban|suspend/i.test(l.event) ? 'flag' : ''}>{l.event}</b>
                {l.detail && <small>{l.detail}</small>}
              </td>
              <td>
                {l.actor}
                {l.account && <small>{l.account.slice(0, 8)}</small>}
              </td>
              <td>
                {l.location}
                <small>{l.ip}</small>
              </td>
              <td>{l.device}</td>
              <td>{stamp(l.at)}</td>
              <td>
                <button aria-label="Event details" className="oa-icon">
                  <ChevronRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      {children}
    </section>
  );
}
function Summary({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="oa-detail">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Reason({
  value,
  onChange,
  label = 'Reason',
  placeholder = 'Describe the decision',
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={350}
        required
        minLength={5}
      />
    </label>
  );
}
function Account({ control, u }: { control: Control; u: Profile }) {
  const { run, data, now, display, busy, show } = control;
  const [mode, select] = useState<'restrict' | 'suspend' | 'ban'>('restrict'),
    [hours, setHours] = useState(24),
    [reason, write] = useState(''),
    [confirm, type] = useState(''),
    [extra, ask] = useState(''),
    [exception, explain] = useState('');
  const [list, pick] = useState<Scope[]>(['Messages']);
  const current = accountStatus(u, now),
    history = data.history.filter((l) => l.account === u.id),
    last = history.find((l) => !['Operator', 'Community'].includes(l.actor));
  const threads = data.threads.filter((t) => t.a === u.id || t.b === u.id),
    calls = data.calls.filter((c) => [c.caller, c.recipient].includes(u.id)),
    posts = data.posts.filter((p) => p.by === u.id);
  const labels = { restrict: 'Restrict features', suspend: 'Suspend account', ban: 'Ban permanently' };
  const ready =
    !busy &&
    reason.trim().length >= 5 &&
    (mode !== 'restrict' || list.length > 0) &&
    (mode !== 'ban' || confirm === 'BAN');
  function preview() {
    display({
      reason: reason || u.reason || reasonSample,
      until: mode === 'ban' || u.banned ? null : u.until || Date.now() + hours * 3600000,
      banned: mode === 'ban' || u.banned,
      reference: u.id.slice(0, 8).toUpperCase(),
    });
  }
  return (
    <>
      <div className="oa-user-head">
        <Identity user={u} />
        {statusBadge(u, now)}
      </div>
      {u.bio && <p className="oa-bio">{u.bio}</p>}
      <div className="oa-user-count">
        <span>
          <b>{threads.reduce((n, t) => t.total + n, 0)}</b>Messages
        </span>
        <span>
          <b>{calls.length}</b>Calls
        </span>
        <span>
          <b>{posts.length}</b>Moments
        </span>
        <span>
          <b>{data.reports.filter((v) => v.subject === u.id).length}</b>Reports
        </span>
      </div>
      {current !== 'Active' && (
        <div className="oa-decision">
          <ShieldAlert size={18} />
          <div>
            <b>
              {current}
              {u.restriction ? ' · ' + u.restriction.scopes.join(', ') : ''}
            </b>
            <p>{u.reason || u.restriction?.reason}</p>
            <small>
              {u.banned
                ? 'Permanent'
                : u.until || u.restriction?.until
                  ? 'Until ' + stamp((u.until || u.restriction!.until)!)
                  : 'Until reviewed'}
            </small>
          </div>
        </div>
      )}
      {u.appeal && (
        <Section title="Appeal">
          <small>{u.appealedAt && stamp(u.appealedAt)}</small>
          <p>{u.appeal}</p>
          <button className="oa-btn" onClick={() => ask('deny')}>
            Decline Appeal
          </button>
        </Section>
      )}
      {current !== 'Active' && (
        <button
          className="oa-btn restore"
          disabled={busy}
          onClick={() => run('restore', { id: u.id }, 'Access restored')}
        >
          <Check size={17} />
          Restore access
        </button>
      )}
      {extra === 'deny' && (
        <div className="oa-form">
          <Reason label="Decision note" value={exception} onChange={explain} />
          <button
            className="oa-btn"
            disabled={busy || exception.trim().length < 5}
            onClick={() => run('deny', { id: u.id, reason: exception }, 'Appeal declined')}
          >
            Confirm decision
          </button>
        </div>
      )}
      <Section title="Enforcement">
        <div className="oa-segments">
          {(['restrict', 'suspend', 'ban'] as const).map((k) => (
            <button
              key={k}
              aria-pressed={mode === k}
              onClick={() => {
                select(k);
                type('');
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <form
          className="oa-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready)
              void run(
                mode,
                { id: u.id, reason, hours, scopes: list, confirmation: confirm },
                'Enforcement updated',
              );
          }}
        >
          {mode === 'restrict' ? (
            <div className="oa-scopes">
              {scopes.map((scope) => (
                <label key={scope}>
                  <input
                    type="checkbox"
                    checked={list.includes(scope)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...list, scope] : list.filter((s) => s !== scope))
                    }
                  />
                  {scope}
                </label>
              ))}
            </div>
          ) : (
            <p>
              {mode === 'suspend'
                ? 'Pause all account access until the selected period ends.'
                : 'Disable access permanently. Only a staff decision can lift the ban.'}
            </p>
          )}
          {mode !== 'ban' && (
            <label>
              Duration
              <select aria-label="Duration" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                <option value={1}>1 hour</option>
                <option value={24}>24 hours</option>
                <option value={72}>3 days</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
                <option value={8760}>1 year</option>
              </select>
            </label>
          )}
          <Reason
            label="Reason visible to the account owner"
            value={reason}
            onChange={write}
            placeholder="Explain the policy decision"
          />
          {mode === 'ban' && (
            <label>
              Confirm permanent ban
              <input
                value={confirm}
                placeholder="Type BAN to confirm"
                onChange={(e) => type(e.target.value)}
              />
            </label>
          )}
          <button className={'oa-primary ' + (mode === 'restrict' ? '' : 'warn')} disabled={!ready}>
            <Ban size={16} />
            {labels[mode]}
          </button>
        </form>
      </Section>
      <Section title="Account details">
        <Summary
          items={[
            ['Account ID', u.id],
            ['Joined', stamp(u.created)],
            ['Last active', last ? stamp(last.at) : 'No recent activity'],
            ['Network', last?.ip || 'Unknown'],
            ['Region', last?.location || 'Unknown'],
            ['Device', last?.device || 'Unknown'],
            ['Sessions', u.sessions],
            ['Latest expiry', u.sessions && u.expires ? stamp(u.expires) : '—'],
          ]}
        />
        <div className="oa-row">
          <button className="oa-btn" onClick={preview}>
            <Eye size={15} />
            Preview notice
          </button>
          <button
            className="oa-btn"
            disabled={!u.sessions || !u.username || busy}
            onClick={() => ask('revoke')}
          >
            <KeyRound size={15} />
            End sessions
          </button>
        </div>
        {extra === 'revoke' && (
          <button
            className="oa-btn warn"
            disabled={busy}
            onClick={() => run('revoke', { id: u.id }, 'Sessions revoked')}
          >
            Confirm sign out on all devices
          </button>
        )}
      </Section>
      {threads.length > 0 && (
        <Section title="Conversations">
          {threads.map((t) => {
            const peer = u.id === t.a ? t.b : t.a;
            return (
              <button
                key={peer}
                className="oa-timeline"
                onClick={() => show({ kind: 'thread', id: t.a, peer: t.b })}
              >
                <b>{handleOf(data.users.find((v) => v.id === peer))}</b>
                <small>{t.total} messages</small>
                <ChevronRight size={15} />
              </button>
            );
          })}
        </Section>
      )}
      <Section title="Account events">
        {history.slice(0, 30).map((l) => (
          <button key={l.id} className="oa-timeline" onClick={() => show({ kind: 'event', id: l.id })}>
            <b>{l.event}</b>
            <small>{stamp(l.at)}</small>
            <ChevronRight size={15} />
          </button>
        ))}
        {!history.length && <p>No matching events</p>}
      </Section>
    </>
  );
}
function Thread({ control: c }: { control: Control }) {
  const { panel, preview, run, data, removed, show } = c;
  const [reason, set] = useState(panel.reason || ''),
    [items, load] = useState<Evidence[] | null>(null),
    [pending, wait] = useState(false),
    [error, fail] = useState('');
  const [target, choose] = useState(''),
    [note, write] = useState('');
  const a = panel.id,
    b = panel.peer!,
    who = (id: string) => data.users.find((p) => p.id === id);
  async function review() {
    if (reason.trim().length < 5 || pending) return;
    wait(true);
    fail('');
    try {
      if (preview) {
        await run('inspect', { id: a, peer: b, reason });
        load(examples(a, b).filter((m) => !removed.includes(m.id)));
      } else {
        const r = await request<{ letters: Evidence[] }>('ops', { op: 'inspect', id: a, peer: b, reason });
        load(r.letters);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="oa-summary-users">
        {[a, b].map((id) => (
          <button key={id} onClick={() => show({ kind: 'account', id })}>
            <Identity user={who(id)} />
          </button>
        ))}
      </div>
      {!items ? (
        <Section title="Review conversation">
          <div className="oa-form">
            <p>Each review is recorded. Deleted, vanishing and view-once messages are excluded.</p>
            <Reason
              label="Review reason"
              placeholder="Report number or moderation concern"
              value={reason}
              onChange={set}
            />
            {error && <span className="oa-error">{error}</span>}
            <button
              className="oa-primary"
              disabled={pending || reason.trim().length < 5}
              onClick={() => void review()}
            >
              <LockKeyhole size={16} />
              Open messages
            </button>
          </div>
        </Section>
      ) : (
        <>
          <p>{items.length} messages · Review logged</p>
          <div className="oa-messages">
            {items.map((m) => (
              <div key={m.id} className={'oa-message ' + (panel.item === m.id ? 'target' : '')}>
                <div>
                  <b>{handleOf(who(m.by))}</b>
                  <small>
                    {stamp(m.at)} {m.edited ? '· edited' : ''}
                  </small>
                  <button
                    className="oa-icon"
                    title="Remove message"
                    onClick={() => choose(m.id === target ? '' : m.id)}
                  >
                    <Bin size={17} />
                  </button>
                </div>
                <p>{m.text}</p>
                {target === m.id && (
                  <div className="oa-form">
                    <Reason value={note} onChange={write} />
                    <button
                      className="oa-btn warn"
                      disabled={c.busy || note.trim().length < 5}
                      onClick={() =>
                        run(
                          'removeMessage',
                          { id: a, peer: b, item: m.id, reason: note },
                          'Message removed for both users',
                        )
                      }
                    >
                      Remove for both
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
function Case({ c }: { c: Control }) {
  const { data, show, panel, run, busy } = c;
  const report = data.reports.find((r) => r.id === panel.id);
  const [note, write] = useState('');
  if (!report) return <p>This report is no longer available.</p>;
  const target = data.users.find((p) => p.id === report.subject),
    thread = data.threads.find(
      (t) => [t.a, t.b].includes(report.subject) && [t.a, t.b].includes(report.reporter || ''),
    );
  const reporter = data.users.find((p) => p.id === report.reporter);
  const post = data.posts.find((p) => p.id === report.item);
  return (
    <>
      <Identity user={target} />
      <Section title={report.category}>
        <p>{report.note || 'No additional notes'}</p>
        <Summary
          items={[
            ['Report ID', report.id],
            ['Reported by', handleOf(reporter)],
            ['Content', report.kind],
            ['Received', stamp(report.at)],
          ]}
        />
        {report.kind === 'Message' &&
          (thread ? (
            <button
              className="oa-btn"
              onClick={() =>
                show({
                  kind: 'thread',
                  id: thread.a,
                  peer: thread.b,
                  reason: 'Report ' + report.id,
                  item: report.item || undefined,
                })
              }
            >
              Review conversation
            </button>
          ) : (
            <p>Message unavailable</p>
          ))}
        {report.kind === 'Moment' &&
          (post ? (
            <button className="oa-btn" onClick={() => show({ kind: 'post', id: post.id })}>
              View Moment
            </button>
          ) : (
            <p>Moment unavailable</p>
          ))}
      </Section>
      {target && (
        <button className="oa-btn" onClick={() => show({ kind: 'account', id: target.id })}>
          Review account <ChevronRight size={17} />
        </button>
      )}
      {report.resolved ? (
        <Section title="Resolved">
          <p>{report.resolution}</p>
          <small>{stamp(report.resolved)}</small>
        </Section>
      ) : (
        <div className="oa-form">
          <Reason
            label="Resolution"
            placeholder="Document the result of this review"
            value={note}
            onChange={write}
          />
          <button
            disabled={busy || note.trim().length < 5}
            className="oa-primary"
            onClick={() => run('resolve', { id: report.id, reason: note }, 'Report resolved')}
          >
            Resolve report
          </button>
        </div>
      )}
    </>
  );
}
function Post({ c }: { c: Control }) {
  const { data, panel, show, run, busy } = c;
  const p = data.posts.find((p) => p.id === panel.id);
  const [note, write] = useState(''),
    [target, select] = useState('');
  if (!p) return <p>This Moment is no longer available.</p>;
  const who = (id: string) => data.users.find((u) => u.id === id);
  return (
    <>
      <button className="oa-timeline" onClick={() => show({ kind: 'account', id: p.by })}>
        <Identity user={who(p.by)} />
        <ChevronRight size={17} />
      </button>
      <img className="oa-cover" src={asset(p.pic)} alt={p.text} />
      <p>{p.text}</p>
      <small>
        {stamp(p.at)} · {p.hearts.length} likes{p.highlighted ? ' · Highlight' : ''}
      </small>
      <button className="oa-btn" onClick={() => select('post')}>
        <Bin size={16} />
        Remove moment
      </button>
      {p.comments.length > 0 && (
        <Section title="Comments">
          {p.comments.map((m) => (
            <div key={m.id} className="oa-comment">
              <div>
                <b>{handleOf(who(m.by))}</b>
                <p>{m.text}</p>
              </div>
              <button className="oa-icon" title="Remove comment" onClick={() => select(m.id)}>
                <Bin size={17} />
              </button>
            </div>
          ))}
        </Section>
      )}
      {target && (
        <div className="oa-form">
          <Reason
            label={'Remove ' + (target === 'post' ? 'moment' : 'comment')}
            value={note}
            onChange={write}
          />
          <button
            className="oa-btn warn"
            disabled={busy || note.trim().length < 5}
            onClick={() =>
              run(
                'removePost',
                { id: p.id, comment: target === 'post' ? undefined : target, reason: note },
                'Content removed',
              )
            }
          >
            Confirm removal
          </button>
        </div>
      )}
    </>
  );
}
function EventDetail({ c }: { c: Control }) {
  const item = c.data.history.find((l) => l.id === c.panel.id);
  if (!item) return null;
  return (
    <>
      <Section title={item.event}>
        <p>{item.detail}</p>
        <Summary
          items={[
            ['Time', new Date(item.at).toLocaleString()],
            ['Event', item.id],
            ['Actor', item.actor],
            ['Account', item.account || '—'],
            ['IP address', item.ip],
            ['Location', item.location],
            ['Device', item.device],
          ]}
        />
      </Section>
      {c.data.users.some((p) => p.id === item.account) && (
        <button className="oa-btn" onClick={() => c.show({ kind: 'account', id: item.account! })}>
          Review account
        </button>
      )}
    </>
  );
}
export function Drawer(c: Control) {
  const { panel, show, data } = c,
    u = data.users.find((v) => v.id === panel.id);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [show]);
  const title = {
    account: 'Account review',
    thread: 'Messages',
    report: 'Report details',
    event: 'Event details',
    post: 'Moment review',
  }[panel.kind];
  return (
    <div
      className="oa-shade"
      onClick={(e) => {
        if (e.target === e.currentTarget) show(null);
      }}
    >
      <aside className="oa-drawer scroll" role="dialog" aria-modal="true" aria-label={title}>
        <div className="oa-drawer-head">
          <h2>{title}</h2>
          <button className="oa-icon" aria-label="Close" onClick={() => show(null)}>
            <X size={18} />
          </button>
        </div>
        {panel.kind === 'account' ? (
          u ? (
            <Account control={c} u={u} />
          ) : (
            <p>Account unavailable</p>
          )
        ) : panel.kind === 'thread' ? (
          <Thread control={c} />
        ) : panel.kind === 'report' ? (
          <Case c={c} />
        ) : panel.kind === 'post' ? (
          <Post c={c} />
        ) : (
          <EventDetail c={c} />
        )}
      </aside>
    </div>
  );
}
