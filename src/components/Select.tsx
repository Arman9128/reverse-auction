import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { I } from './Icon';

export interface SelectOption {
  value: string;
  label: string;
  /** Second line under the label (city, rating…). */
  hint?: ReactNode;
  /** Icon or small picture on the left. */
  icon?: ReactNode;
}

/**
 * Dropdown in the widget's own style instead of the native <select>.
 * Keyboard: ↑/↓ move, Home/End jump, Enter/Space choose, Esc close, letters jump to a matching option.
 * Closes on an outside click; opens upwards when there is no room below.
 */
export function Select({
  value,
  options,
  onChange,
  label,
  className,
  align = 'left',
  display,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Accessible name (visible labels should point here with aria-labelledby instead). */
  label?: string;
  className?: string;
  align?: 'left' | 'right';
  /** Custom content of the closed button (default: the chosen option's icon and label). */
  display?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const [shift, setShift] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const current = options.find((o) => o.value === value) ?? options[0];

  // Close on outside click / focus leaving the widget.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Decide the direction and keep the active option in view.
  useLayoutEffect(() => {
    if (!open || !root.current || !list.current) return;
    const r = root.current.getBoundingClientRect();
    const h = list.current.offsetHeight;
    setUp(window.innerHeight - r.bottom < h + 12 && r.top > h + 12);
    // Keep the menu inside the screen horizontally (e.g. a right-aligned menu on a phone).
    setShift(0);
    const m = list.current.getBoundingClientRect();
    const margin = 12;
    if (m.left < margin) setShift(margin - m.left);
    else if (m.right > window.innerWidth - margin) setShift(window.innerWidth - margin - m.right);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => {
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  };
  const choose = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
    button.current?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!open) return show();
        setActive((i) => (e.key === 'ArrowDown' ? Math.min(last, i + 1) : Math.max(0, i - 1)));
        return;
      }
      case 'Home':
      case 'End':
        if (!open) return;
        e.preventDefault();
        setActive(e.key === 'Home' ? 0 : last);
        return;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (open) choose(active);
        else show();
        return;
      case 'Escape':
        if (open) {
          e.preventDefault();
          setOpen(false);
        }
        return;
      case 'Tab':
        setOpen(false);
        return;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const t = typed.current;
          const now = Date.now();
          t.text = (now - t.at < 700 ? t.text : '') + e.key.toLowerCase();
          t.at = now;
          const i = options.findIndex((o) =>
            o.label
              .toLowerCase()
              .replace(/^[^\p{L}\p{N}]+/u, '')
              .startsWith(t.text),
          );
          if (i >= 0) {
            if (!open) show();
            setActive(i);
          }
        }
    }
  };

  return (
    <div ref={root} className={`ra-dd${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}>
      <button
        ref={button}
        type="button"
        className="ra-dd__btn"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-label={label}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        {display ?? (
          <>
            {current?.icon && <span className="ra-dd__icon">{current.icon}</span>}
            <span className="ra-dd__value">{current?.label}</span>
          </>
        )}
        <I name="down" className="ra-dd__chev" />
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          className={`ra-dd__menu ra-dd__menu--${align}${up ? ' is-up' : ''}`}
          style={shift ? { marginLeft: shift, marginRight: -shift } : undefined}
          aria-label={label}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`ra-dd__opt${i === active ? ' is-active' : ''}${o.value === value ? ' is-selected' : ''}`}
              onPointerMove={() => setActive(i)}
              onClick={() => choose(i)}
            >
              {o.icon && <span className="ra-dd__icon">{o.icon}</span>}
              <span className="ra-dd__text">
                <span className="ra-dd__label">{o.label}</span>
                {o.hint && <span className="ra-dd__hint">{o.hint}</span>}
              </span>
              {o.value === value && <I name="ok" className="ra-dd__check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
