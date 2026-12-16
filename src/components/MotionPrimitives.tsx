import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { Check, Loader2, Search, X } from 'lucide-react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Subtle cursor-following pull on hover-capable desktop pointers.
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.24) {
  const ref = useRef<T | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0, active: false });

  const onPointerMove = useCallback(
    (e: PointerEvent<T>) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      setOffset({
        x: Math.round(dx * strength * 10) / 10,
        y: Math.round(dy * strength * 10) / 10,
        active: true,
      });
    },
    [strength],
  );

  const onPointerLeave = useCallback(() => {
    setOffset({ x: 0, y: 0, active: false });
  }, []);

  const style: CSSProperties = {
    transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
    transition: offset.active
      ? 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
    willChange: 'transform',
  };

  return {
    ref,
    style,
    handlers: { onPointerMove, onPointerLeave },
  };
}

interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  holdMs?: number;
  disabled?: boolean;
  className?: string;
  fillClassName?: string;
  holdLabel?: string;
  title?: string;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Requires holding pointer or Space/Enter key before triggering an action,
 * filling a progress bar smoothly during the hold.
 */
export function HoldToConfirmButton({
  onConfirm,
  holdMs = 700,
  disabled = false,
  className = '',
  fillClassName = 'bg-current/20',
  holdLabel,
  title,
  ariaLabel,
  children,
}: HoldToConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => cancelHold, [cancelHold]);

  const startHold = useCallback(() => {
    if (disabled || holding) return;
    if (prefersReducedMotion()) {
      onConfirm();
      return;
    }

    completedRef.current = false;
    setHolding(true);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / holdMs);
      setProgress(pct);
      if (pct >= 1) {
        completedRef.current = true;
        cancelHold();
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [cancelHold, disabled, holdMs, holding, onConfirm]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.repeat) return;
      e.preventDefault();
      startHold();
    }
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!completedRef.current) cancelHold();
    }
  };

  return (
    <button
      type="button"
      disabled={disabled}
      title={title ?? 'Press and hold to confirm'}
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={`relative overflow-hidden select-none touch-none transition-transform duration-150 ${
        holding ? 'scale-[0.97]' : ''
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 transition-none ${fillClassName}`}
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 w-full">
        {holding && holdLabel ? holdLabel : children}
      </span>
    </button>
  );
}

export type ButtonProgressState = 'idle' | 'loading' | 'success';

interface ProgressActionButtonProps {
  status: ButtonProgressState;
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  idleIcon?: ReactNode;
  type?: 'button' | 'submit';
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Morphs cleanly from idle CTA -> inline loading progress sweep -> brief checkmark state.
 */
export function ProgressActionButton({
  status,
  idleLabel,
  loadingLabel = 'Saving…',
  successLabel = 'Saved',
  idleIcon,
  type = 'submit',
  disabled = false,
  onClick,
  className = '',
}: ProgressActionButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || status === 'loading'}
      onClick={onClick}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 transition-all duration-200 ${className}`}
    >
      {status === 'loading' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-2/5 bg-current/60 cp-progress-sweep"
        />
      )}
      {status === 'loading' ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : status === 'success' ? (
        <>
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{successLabel}</span>
        </>
      ) : (
        <>
          {idleIcon}
          <span>{idleLabel}</span>
        </>
      )}
    </button>
  );
}

export interface GlidingTabItem<T extends string> {
  id: T;
  label: ReactNode;
}

interface GlidingTabsProps<T extends string> {
  items: Array<GlidingTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  containerClassName?: string;
  pillClassName?: string;
  getTabClassName?: (active: boolean) => string;
  role?: 'tablist' | 'group';
}

/**
 * Tab/pill bar with a gliding background indicator pill that tracks active coordinates smoothly.
 */
export function GlidingTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  containerClassName = 'relative inline-flex flex-wrap items-center gap-1',
  pillClassName = 'bg-[#0b0d12] rounded-full',
  getTabClassName,
  role = 'tablist',
}: GlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(
    null,
  );

  const measure = useCallback(() => {
    const activeEl = buttonRefs.current[activeId];
    if (!activeEl) {
      setRect(null);
      return;
    }
    setRect({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    measure();
  }, [measure, items]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div ref={containerRef} role={role} aria-label={ariaLabel} className={`relative ${containerClassName}`}>
      {rect && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 ${pillClassName}`}
          style={{
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
            transition: prefersReducedMotion()
              ? 'none'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform, width, height',
          }}
        />
      )}

      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[item.id] = el;
            }}
            type="button"
            role={role === 'tablist' ? 'tab' : undefined}
            aria-selected={role === 'tablist' ? isActive : undefined}
            aria-pressed={role === 'group' ? isActive : undefined}
            onClick={() => onChange(item.id)}
            className={`relative z-10 ${getTabClassName ? getTabClassName(isActive) : ''}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  compactWidthClass?: string;
  expandedWidthClass?: string;
}

/**
 * Compact search pill that smoothly widens on focus or active query with clear action.
 */
export function ExpandableSearch({
  value,
  onChange,
  placeholder,
  ariaLabel,
  compactWidthClass = 'w-36 sm:w-44',
  expandedWidthClass = 'w-56 sm:w-72',
}: ExpandableSearchProps) {
  const [focused, setFocused] = useState(false);
  const expanded = focused || value.length > 0;

  return (
    <div
      className={`relative transition-[width] duration-300 ease-out motion-reduce:transition-none ${
        expanded ? expandedWidthClass : compactWidthClass
      }`}
    >
      <Search
        className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
          expanded ? 'text-[#2a93fb]' : 'text-[var(--mut)]'
        }`}
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full pl-8 pr-7 py-1.5 rounded-full border bg-[var(--bg)] text-xs transition-colors focus:outline-none ${
          expanded
            ? 'border-[#2a93fb] ring-2 ring-[#2a93fb]/20'
            : 'border-[var(--line)] hover:border-[var(--mut)]'
        }`}
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[var(--mut)] hover:text-[var(--ink)] transition"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function TaskQueueSkeleton() {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading tasks">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3.5 flex items-center gap-3"
        >
          <div className="w-5 h-5 rounded-full cp-skeleton shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/5 rounded-full cp-skeleton" />
            <div className="flex gap-1.5">
              <div className="h-4 w-14 rounded-full cp-skeleton" />
              <div className="h-4 w-20 rounded-full cp-skeleton" />
              <div className="h-4 w-16 rounded-full cp-skeleton" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecoverySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading recovery">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="rounded-[24px] p-5 bg-[var(--gray)] border border-[var(--line)] space-y-2.5"
          >
            <div className="h-3 w-20 rounded-full cp-skeleton" />
            <div className="h-8 w-16 rounded-xl cp-skeleton" />
            <div className="h-3 w-24 rounded-full cp-skeleton" />
          </div>
        ))}
      </div>
      <div className="h-48 rounded-[24px] border border-[var(--line)] cp-skeleton" />
    </div>
  );
}

export function AppBootSkeleton() {
  return (
    <div
      className="min-h-screen bg-[var(--bg)] text-[var(--ink)] px-3 sm:px-5 pt-3.5 pb-12"
      aria-busy="true"
      aria-label="Loading Cloudpath"
    >
      <div className="max-w-[1380px] mx-auto space-y-4">
        <div className="h-36 rounded-[24px] border border-[var(--line)] cp-skeleton" />
        <div className="flex justify-center gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 w-28 rounded-full cp-skeleton" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 h-56 rounded-[24px] cp-skeleton" />
          <div className="lg:col-span-4 h-56 rounded-[24px] cp-skeleton" />
          <div className="lg:col-span-4 h-56 rounded-[24px] cp-skeleton" />
        </div>
      </div>
    </div>
  );
}
