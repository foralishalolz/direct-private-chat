import type { PieceSymbol } from 'chess.js';

// Original vector pieces, drawn for small phone squares. The outline keeps both sides legible.
export function Piece({ role, white }: { role: PieceSymbol; white: boolean }) {
  const ink = white ? '#233750' : '#101a2a';
  const fill = white ? '#fffdf5' : '#223651';
  const relief = white ? '#b1bdcf' : '#526685';
  return (
    <svg
      role="presentation"
      className={'piece ' + (white ? 'snow' : 'slate')}
      viewBox="0 0 48 48"
      fill={fill}
      stroke={ink}
      strokeWidth="1.9"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {role === 'p' ? (
        <>
          <path d="M14 36c4-5 5.9-10 5.1-14.7a7.3 7.3 0 1 1 9.8 0c-.8 4.7 1.1 9.7 5.1 14.7Z" />
          <path d="M15 34q6-5 6-11h3q1 7-4 11" stroke="none" fill={relief} />
          <path d="M18 23h12" stroke={white ? ink : relief} strokeWidth="2.6" />
        </>
      ) : null}
      {role === 'r' ? (
        <>
          <path d="M11 16V6h6v5h4V6h6v5h4V6h6v10l-4 4v11l3 5H12l3-5V20Z" />
          <path d="M14 18h20M16 31h16" stroke={white ? ink : relief} />
          <path d="M17 20h4v9h-4z" fill={relief} stroke="none" />
        </>
      ) : null}
      {role === 'n' ? (
        <>
          <path d="M12 36c1-6 5-8 10-12l1-5-9 8q-2 2-4 .4L7 25l3-7 8-8 1-5 6 3q13 1 13 28Z" />
          <path d="M25 11q10 3 10 22h-5q4-14-5-22" fill={relief} stroke="none" />
          <path d="m18 14 2-1m-9 11 1-1" stroke={white ? ink : '#c7e0fa'} strokeWidth="2.7" />
        </>
      ) : null}
      {role === 'b' ? (
        <>
          <circle cx="24" cy="6" r="3" />
          <path d="M17 26c-8-7-1-13 7-18 8 5 15 11 7 18l-2 2 5 8H14l5-8Z" />
          <path d="m30 13-8 8M16 27h16M20 30h8" stroke={white ? ink : relief} strokeWidth="2.3" />
        </>
      ) : null}
      {role === 'q' ? (
        <>
          <path d="M14 36l1-7L8 12l10 8 1-11 5 10 5-10 1 11 10-8-7 17 1 7Z" />
          {[
            [8, 12],
            [19, 8],
            [29, 8],
            [40, 12],
          ].map(([x, y]) => (
            <circle cx={x} cy={y} r="2.65" key={x} />
          ))}
          <path d="M15 28q9-3 18 0M16 32q8-3 16 0" stroke={white ? ink : relief} />
        </>
      ) : null}
      {role === 'k' ? (
        <>
          <path d="M24 3v10m-4-7h8" strokeWidth="2.7" />
          <path d="M15 36v-7C-1 16 17 10 21 18c-4-6 2-8 3-8s7 2 3 8c4-8 22-2 6 11v7Z" />
          <path d="M15 28q9-4 18 0M15 32q9-4 18 0M24 16v9" stroke={white ? ink : relief} />
        </>
      ) : null}
      <path d="M12 35q12-2 24 0l2 4v3H10v-3Z" />
      <path d="M13 39.4h22" stroke={relief} strokeWidth="2.1" />
    </svg>
  );
}
