import { useMemo, useState, useRef, type PointerEvent, type CSSProperties } from 'react';
import { Chess, type Square, type PieceSymbol } from 'chess.js';
import { RotateCw, Star, Circle, X } from 'lucide-react';
import { destinations, track, safe, ludoPoint } from './board';
import type { Match } from './match';
import { Piece } from './Pieces';

type Props = {
  match: Match;
  can: boolean;
  me: string;
  local: boolean;
  move: (v: string) => void;
  roll: () => void;
};
function Chessboard({ match: m, can, me, move }: Props) {
  const [picked, pick] = useState(''),
    [reversed, flip] = useState(m.players[1] === me),
    [promote, setPromote] = useState('');
  const down = useRef(''),
    dragged = useRef(false);
  const chess = useMemo(() => new Chess(m.fen), [m.fen]);
  const selected = picked as Square;
  const moves = useMemo(
    () => (selected ? chess.moves({ square: selected, verbose: true }) : []),
    [chess, selected],
  );
  const last = m.moves.at(-1) || '';
  function select(s: Square) {
    if (!can || promote) return;
    const dest = moves.find((p) => p.to === s);
    if (dest) {
      const key = selected + s;
      if (dest.promotion) setPromote(key);
      else move(key);
      pick('');
    } else if (chess.get(s)?.color === chess.turn()) pick(picked === s ? '' : s);
    else pick('');
  }
  function start(e: PointerEvent<HTMLButtonElement>, square: Square) {
    dragged.current = false;
    down.current = square;
    if (!can || chess.get(square)?.color !== chess.turn()) return;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    if (!can || !dragged.current) return;
    const key = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest('[data-square]')
      ?.getAttribute('data-square');
    if (key && key !== down.current) select(key as Square);
  }
  const files = reversed ? 'hgfedcba' : 'abcdefgh';
  return (
    <div className="chess-game">
      <div className="chessboard" aria-label="Chess board">
        {Array.from({ length: 64 }, (_, i) => {
          const file = files[i % 8],
            rank = reversed ? 1 + Math.floor(i / 8) : 8 - Math.floor(i / 8),
            square = (file + rank) as Square;
          const piece = chess.get(square),
            to = can && moves.some((t) => t.to === square),
            marked = last.slice(0, 2) === square || last.slice(2, 4) === square,
            check = chess.isCheck() && piece?.type === 'k' && piece.color === chess.turn();
          return (
            <button
              type="button"
              aria-label={square}
              data-square={square}
              key={square}
              className={`${(i + Math.floor(i / 8)) % 2 ? 'alt' : ''} ${marked ? 'last-move' : ''} ${can && selected === square ? 'chosen' : ''} ${check ? 'in-check' : ''}`}
              onPointerDown={(e) => start(e, square)}
              onPointerMove={(e) => {
                if (e.buttons && can && e.currentTarget.hasPointerCapture(e.pointerId) && !dragged.current) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (
                    e.clientX < rect.left ||
                    e.clientX > rect.right ||
                    e.clientY < rect.top ||
                    e.clientY > rect.bottom
                  ) {
                    pick(square);
                    dragged.current = true;
                  }
                }
              }}
              onPointerUp={end}
              onClick={() => {
                if (!dragged.current) select(square);
                dragged.current = false;
              }}
            >
              {i % 8 === 0 && <small>{rank}</small>}
              {i >= 56 && <em>{file}</em>}
              {piece && <Piece role={piece.type} white={piece.color === 'w'} />}
              {to && <i className={piece ? 'take' : ''} />}
            </button>
          );
        })}
      </div>
      <div className="board-log">
        <button aria-label="Flip board" onClick={() => flip(!reversed)}>
          <RotateCw size={17} />
        </button>
        <span>
          {m.moves.length
            ? m.moves.slice(-4).map((v, i) => (
                <b key={i}>
                  {v.slice(0, 2)}–{v.slice(2)}
                </b>
              ))
            : 'White moves first'}
        </span>
      </div>
      {promote && (
        <div className="promotion">
          <b>Promote to</b>
          {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((role) => (
            <button
              key={role}
              aria-label={'Promote ' + role}
              onClick={() => {
                move(promote + role);
                setPromote('');
              }}
            >
              <Piece role={role} white={chess.turn() === 'w'} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function Dice({ n }: { n: number }) {
  return (
    <span className="ludo-die" aria-label={'Die ' + n}>
      {Array.from({ length: 9 }, (_, i) => (
        <i className={pips[n - 1].includes(i) ? 'dot' : ''} key={i} />
      ))}
    </span>
  );
}
function Ludo({ match: m, can, roll, move }: Props) {
  const valid = destinations(m),
    coordinates = m.cells.map((v, i) => ludoPoint(i, v));
  const percent = (n: number) => ((n + 0.5) * 100) / 15 + '%';
  return (
    <div className="ludo-game">
      <div className="ludo-board">
        {Array.from({ length: 225 }, (_, i) => {
          const x = i % 15,
            y = Math.floor(i / 15),
            n = track.findIndex(([xx, yy]) => xx === x && yy === y);
          const team =
            n === 0
              ? 'blue'
              : n === 13
                ? 'leaf'
                : n === 26
                  ? 'red'
                  : n === 39
                    ? 'gold'
                    : n >= 0
                      ? ''
                      : y === 7 && x > 0 && x < 7
                        ? 'blue'
                        : y === 7 && x > 7 && x < 14
                          ? 'red'
                          : x === 7 && y > 0 && y < 7
                            ? 'leaf'
                            : x === 7 && y > 7 && y < 14
                              ? 'gold'
                              : '';
          return (
            <div key={i} className={'ludo-tile ' + team}>
              {safe.has(n) && <Star fill="currentColor" size={12} />}
            </div>
          );
        })}
        {['blue', 'leaf', 'red', 'gold'].map((team, i) => (
          <div className={'yard ' + team} key={i}>
            <div>
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
        ))}
        <div className="ludo-goal">
          <Star fill="white" size={20} />
        </div>
        {coordinates.map(([x, y], i) => {
          const stacked = coordinates.flatMap(([a, b], k) => (a === x && b === y ? [k] : [])),
            place = stacked.indexOf(i),
            k = stacked.length;
          const style = {
            left: percent(x + (k > 1 ? (place % 2) * 0.56 - 0.28 : 0)),
            top: percent(y + (k > 2 ? Math.floor(place / 2) * 0.54 - 0.26 : 0)),
            '--pawn': i < 4 ? '#006dfb' : '#ff3b4f',
            '--shrink': k > 1 ? '.69' : '1',
          } as CSSProperties;
          return (
            <button
              className={'ludo-piece ' + (valid.includes(i) && can ? 'eligible' : '')}
              key={i}
              aria-label={(i < 4 ? 'Blue' : 'Red') + ' piece ' + (1 + (i % 4))}
              style={style}
              disabled={!can || !valid.includes(i)}
              onClick={() => move(String(i))}
            >
              <i />
            </button>
          );
        })}
      </div>
      <div className="roll-bar">
        <span className="score-count">
          <i className="blue-disc" />
          {m.cells.slice(0, 4).filter((v) => v === 56).length}/4
        </span>
        <button className="roll-btn" aria-label="Roll dice" disabled={!can || !!m.die} onClick={roll}>
          <Dice key={m.version} n={m.lastRoll || 6} />
          {m.die ? 'Move ' + m.die : can ? 'Roll dice' : m.lastRoll ? `Rolled ${m.lastRoll}` : 'Waiting'}
        </button>
        <span className="score-count">
          <i className="red-disc" />
          {m.cells.slice(4).filter((v) => v === 56).length}/4
        </span>
      </div>
    </div>
  );
}
function Four({ match: m, can, move }: Props) {
  const legal = destinations(m);
  return (
    <div className="four-board">
      {Array.from({ length: 7 }, (_, x) => (
        <button
          aria-label={'Column ' + (x + 1)}
          key={x}
          disabled={!can || !legal.includes(x)}
          onClick={() => move(String(x))}
        >
          {Array.from({ length: 6 }, (_, y) => {
            const i = x + 7 * y,
              v = m.cells[i];
            return (
              <i key={i} className={m.line?.includes(i) ? 'winner' : ''}>
                {v !== 0 && <span className={'chip player-' + v} />}
              </i>
            );
          })}
        </button>
      ))}
    </div>
  );
}
function Grid({ match: m, can, move }: Props) {
  return (
    <div className="quick-grid">
      {m.cells.map((v, i) => (
        <button
          disabled={!can || !!v}
          className={m.line?.includes(i) ? 'won' : ''}
          aria-label={'Cell ' + (i + 1)}
          key={i}
          onClick={() => move(String(i))}
        >
          {v === 2 ? (
            <Circle strokeWidth={3} size={50} />
          ) : v === 1 ? (
            <X size={64} strokeWidth={3.5} />
          ) : null}
        </button>
      ))}
    </div>
  );
}
function Flip({ match: m, can, move }: Props) {
  const legal = destinations(m);
  return (
    <div className="reversi-board">
      {m.cells.map((n, i) => (
        <button
          key={i}
          disabled={!can || !legal.includes(i)}
          aria-label={'Disc ' + (i + 1)}
          onClick={() => move(String(i))}
        >
          {!!n ? <i className={'f-disk team-' + n} key={i + ':' + n} /> : legal.includes(i) && <span />}
        </button>
      ))}
    </div>
  );
}
function Boxes({ match: m, can, move }: Props) {
  return (
    <div className="boxes-board">
      {m.cells.slice(24).map((n, i) => (
        <div
          key={i}
          className={'box-claimed team-' + n}
          style={{ top: (Math.floor(i / 3) * 100) / 3 + '%', left: ((i % 3) * 100) / 3 + '%' }}
        >
          {n ? (n === 1 ? '1' : '2') : ''}
        </div>
      ))}
      {m.cells.slice(0, 24).map((n, i) => {
        const hor = i < 12,
          k = hor ? i : i - 12,
          cols = hor ? 3 : 4;
        return (
          <button
            style={{ left: ((k % cols) * 100) / 3 + '%', top: (Math.floor(k / cols) * 100) / 3 + '%' }}
            disabled={!can || !!n}
            aria-label={'Edge ' + (i + 1)}
            key={i}
            onClick={() => move(String(i))}
            className={`${hor ? 'h-edge' : 'v-edge'} team-${n}`}
          >
            <i />
          </button>
        );
      })}
      {Array.from({ length: 16 }, (_, i) => (
        <span style={{ left: ((i % 4) * 100) / 3 + '%', top: (Math.floor(i / 4) * 100) / 3 + '%' }} key={i} />
      ))}
    </div>
  );
}
export default function Board(props: Props) {
  if(props.match.game==='light')return <div className="gx-stars"><div>{'⭐'.repeat(props.match.cells[0])||'Round over'}</div>{[1,2,3].map(n=><button key={n} disabled={!props.can||n>props.match.cells[0]} onClick={()=>props.move(String(n))}>Take {n}</button>)}</div>
  if(props.match.game==='line')return <div className="gx-line">{props.match.cells.map((v,n)=><button key={n} aria-label={'Tile '+(n+1)} className={props.match.line?.includes(n)?'won':''} disabled={!props.can||v!==0} onClick={()=>props.move(String(n))}>{v===1?'🌙':v===2?'☀️':''}</button>)}</div>
  const Game = { chess: Chessboard, ludo: Ludo, four: Four, grid: Grid, flip: Flip, boxes: Boxes }[
    props.match.game
  ];
  return <Game {...props} />;
}
