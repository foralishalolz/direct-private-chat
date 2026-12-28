import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from './symbols';
import { Icon } from './icons';

export function useEscape(close: () => void) {
  const current = useRef(close);
  useEffect(() => {
    current.current = close;
  }, [close]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        current.current();
      }
    }
    const node = document.querySelectorAll('[data-layer]');
    const last = node[node.length - 1];
    const handle = (e: KeyboardEvent) => {
      const nodes = document.querySelectorAll('[data-layer]');
      if (nodes[nodes.length - 1] === last) key(e);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
}
export function Sheet({
  title,
  close,
  children,
  tools,
  back,
  className = '',
  large = false,
  locked = false,
  onDismiss,
  guardOpeningClick = false,
  inlineCloseForm,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  tools?: ReactNode;
  back?: () => void;
  className?: string;
  large?: boolean;
  locked?: boolean;
  onDismiss?: () => void;
  guardOpeningClick?: boolean;
  /** Render on the server too. Before hydration, Close submits this navigation form. */
  inlineCloseForm?: string;
}) {
  const [out, setOut] = useState(false),
    [drag, setDrag] = useState(0),
    start = useRef(0),
    root = useRef<HTMLDivElement>(null),
    pressed = useRef(false);
  function dismiss() {
    if (out || locked) return;
    onDismiss?.();
    if (root.current?.closest('.reduced') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close();
      return;
    }
    setOut(true);
    setTimeout(close, 210);
  }
  useEscape(back || dismiss);
  useEffect(() => {
    const last = document.activeElement as HTMLElement | null;
    if (!root.current?.contains(last)) root.current?.focus({ preventScroll: true });
    return () => {
      if (last?.isConnected) last.focus({ preventScroll: true });
    };
  }, []);
  const layer = (
    <div
      data-layer
      className={'sheet-layer ' + (out ? 'sheet-out ' : '') + className}
      onPointerDownCapture={() => {
        pressed.current = true;
      }}
      onClickCapture={(e) => {
        // A long-press can open a sheet while the original touch is still
        // held. Ignore its retargeted release click, not the next real tap.
        if (guardOpeningClick && !pressed.current && e.detail !== 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        className={'sheet ' + (large ? 'large' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={root}
        tabIndex={-1}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return;
          const els = root.current?.querySelectorAll<HTMLElement>(
            'button:enabled,input:not([hidden]),textarea,select,a[href]',
          );
          if (els?.length) {
            const first = els[0],
              last = els[els.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              last.focus();
              e.preventDefault();
            } else if (!e.shiftKey && document.activeElement === last) {
              first.focus();
              e.preventDefault();
            }
          }
        }}
      >
        <div
          className="sheet-head"
          onPointerDown={(e) => {
            if (locked || (e.target as Element).closest('button')) return;
            start.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(Math.max(0, e.clientY - start.current));
          }}
          onPointerCancel={() => setDrag(0)}
          onPointerUp={() => {
            if (drag > 85) dismiss();
            setDrag(0);
          }}
        >
          <i className="grabber" />
          {back && (
            <button type="button" className="sheet-back" aria-label="Back" onClick={back}>
              <Icon name="back" size={21} />
            </button>
          )}
          <h2>{title}</h2>
          {tools}
          <button
            type={inlineCloseForm ? 'submit' : 'button'}
            form={inlineCloseForm}
            className="sheet-x"
            aria-label="Close"
            disabled={locked}
            onClick={(event) => {
              event.preventDefault();
              dismiss();
            }}
          >
            <X size={18} strokeWidth={2.7} />
          </button>
        </div>
        <div className="sheet-body scroll">{children}</div>
      </div>
    </div>
  );
  return inlineCloseForm ? layer : createPortal(layer, document.querySelector('.app-canvas') || document.body);
}
