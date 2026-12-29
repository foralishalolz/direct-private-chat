import { useRef, useLayoutEffect, useState, type ReactNode } from 'react';

// Include day headings in the offsets so scrolling stays accurate across days.
export function RecentList({ rows }: { rows: { key: string; heading?: string; render: () => ReactNode }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [slice, show] = useState([0, 20]);
  const heights = [0];
  for (const row of rows) heights.push(heights.at(-1)! + 72 + (row.heading ? 38 : 0));
  const shape = heights.join(',');
  useLayoutEffect(() => {
    const el = ref.current,
      scroller = el?.closest('.scroll');
    if (!el || !scroller || rows.length < 30) return;
    const stops = shape.split(',').map(Number);
    let frame = 0;
    function update() {
      if (!el || !scroller) return;
      const offset = scroller.getBoundingClientRect().top - el.getBoundingClientRect().top;
      const start = Math.max(
        0,
        stops.findLastIndex((v) => v <= offset - 360),
      );
      const end = stops.findIndex((v) => v >= offset + scroller.clientHeight + 360);
      const finish = end < 0 ? stops.length - 1 : end;
      show((last) => (last[0] === start && last[1] === finish ? last : [start, finish]));
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    const ro = new ResizeObserver(schedule);
    ro.observe(scroller);
    ro.observe(el);
    scroller.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      scroller.removeEventListener('scroll', schedule);
    };
  }, [shape, rows.length]);
  const start = rows.length < 30 ? 0 : Math.min(slice[0], rows.length - 1),
    end = rows.length < 30 ? rows.length : Math.min(rows.length, slice[1]);
  return (
    <div
      ref={ref}
      role="list"
      aria-label="Recent calls"
      className="recent-window"
      style={{
        paddingTop: heights[start],
        paddingBottom: heights[rows.length] - heights[end],
      }}
    >
      {rows.slice(start, end).map(({ key, heading, render }, i) => (
        <div role="listitem" key={key} aria-setsize={rows.length} aria-posinset={start + i + 1}>
          {heading && <h3 className="call-day">{heading}</h3>}
          {render()}
        </div>
      ))}
    </div>
  );
}
