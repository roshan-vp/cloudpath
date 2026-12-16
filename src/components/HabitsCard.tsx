import { useState, type FormEvent } from 'react';
import { Check, Lock, Plus, RotateCcw, ShieldCheck, Trash2, Zap } from 'lucide-react';
import type { CreateHabitInput } from '../hooks/useGamification';
import type { HabitStreakStats } from '../lib/xp';
import { HABIT_ICON_OPTIONS } from '../lib/xpConfig';
import type { Habit, HabitType, XpConfig } from '../types';
import { HabitIcon } from './HabitIcon';
import { HoldToConfirmButton } from './MotionPrimitives';

interface HabitsCardProps {
  habits: Habit[];
  habitStreaks: Record<string, HabitStreakStats>;
  xpConfig: XpConfig;
  todayPenaltyTotal: number;
  recentSlipAt: string | null;
  badDayActive: boolean;
  migrationMissing: boolean;
  onToggleBuild: (habit: Habit) => Promise<void>;
  onToggleAvoidClean: (habit: Habit) => Promise<void>;
  onLogSlip: (habit: Habit) => Promise<void>;
  onCreateHabit: (input: CreateHabitInput) => Promise<Habit | null>;
  onDeleteHabit: (id: string) => Promise<void>;
}

export function HabitsCard({
  habits,
  habitStreaks,
  xpConfig,
  todayPenaltyTotal,
  recentSlipAt,
  badDayActive,
  migrationMissing,
  onToggleBuild,
  onToggleAvoidClean,
  onLogSlip,
  onCreateHabit,
  onDeleteHabit,
}: HabitsCardProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<HabitType>('build');
  const [icon, setIcon] = useState('sparkles');
  const [penalty, setPenalty] = useState<number>(xpConfig.defaultAvoidPenalty);
  const [isPrivate, setIsPrivate] = useState(false);
  const [neutralLabel, setNeutralLabel] = useState('Personal boundary');
  const [showRealPrivate, setShowRealPrivate] = useState(false);

  const activeHabits = habits.filter((h) => h.active);
  const buildHabits = activeHabits.filter((h) => h.type === 'build');
  const avoidHabits = activeHabits.filter((h) => h.type === 'avoid');

  const displayedBuild = badDayActive ? buildHabits.slice(0, 1) : buildHabits;
  const displayedAvoid = badDayActive ? avoidHabits.slice(0, 2) : avoidHabits;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = await onCreateHabit({
      name,
      type,
      icon,
      penalty: type === 'avoid' ? penalty : -10,
      is_private: isPrivate,
      neutral_label: neutralLabel,
    });
    if (created) {
      setName('');
      setIsPrivate(false);
      setShowAdd(false);
    }
  };

  const getDisplayName = (h: Habit) => {
    if (!h.is_private) return h.name;
    return showRealPrivate ? `${h.neutral_label || 'Private habit'} (${h.name})` : h.neutral_label || 'Private habit';
  };

  return (
    <div className="rounded-[24px] p-5 sm:p-6 bg-[var(--gray)] border border-[var(--line)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="mono-label text-[var(--mut)]">Daily Habits & Boundaries</span>
          <h3 className="font-medium text-xl tracking-tight">Build & Avoid Tracker</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mono-label text-[11px] px-3 py-1 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)]">
            Penalties today: {todayPenaltyTotal} / {xpConfig.dailyPenaltyCap}
          </span>
          {activeHabits.some((h) => h.is_private) && (
            <button
              type="button"
              onClick={() => setShowRealPrivate((v) => !v)}
              className="mono-label text-[11px] px-3 py-1 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)] inline-flex items-center gap-1"
            >
              <Lock className="w-3 h-3" />
              {showRealPrivate ? 'Mask private' : 'Peek private'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="mono-label text-xs px-3.5 py-1.5 rounded-full bg-[#d6ff4d] text-[#0b0d12] font-semibold inline-flex items-center gap-1 hover:brightness-95 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add habit
          </button>
        </div>
      </div>

      {migrationMissing && (
        <div className="rounded-2xl p-3.5 bg-amber-500/15 border border-amber-500/40 text-xs text-amber-900 dark:text-amber-200">
          Run <code>supabase/migrations/20261215_xp_habits_profile.sql</code> in Supabase SQL Editor
          to enable XP events, build/avoid habits, and server-side XP rules.
        </div>
      )}

      {recentSlipAt && (
        <div className="rounded-2xl p-3.5 bg-[#0a63e8]/15 border border-[#2a93fb]/40 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#2a93fb] shrink-0" />
            <span>
              <strong>Bounce-back window active:</strong> complete any focus session within 2 hours
              of your slip to earn <strong>+{xpConfig.bounceBackBonus} XP</strong>.
            </span>
          </div>
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl p-4 bg-[var(--bg)] border border-[var(--line)] space-y-3 origin-top-right cp-menu-in"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={type === 'build' ? 'Habit name (e.g., Cold shower, Walk)' : 'Avoid habit name (e.g., Late-night scrolling)'}
              className="sm:col-span-6 px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as HabitType)}
              aria-label="Habit type"
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            >
              <option value="build">Build (+{xpConfig.positiveHabit} XP)</option>
              <option value="avoid">Avoid (Clean / Slip)</option>
            </select>
            <select
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              aria-label="Habit icon"
              className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--gray)] text-sm"
            >
              {HABIT_ICON_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {type === 'avoid' && (
              <label className="inline-flex items-center gap-2">
                <span className="text-[var(--mut)]">Slip penalty (-5 to -20):</span>
                <input
                  type="number"
                  min={-20}
                  max={-5}
                  value={penalty}
                  onChange={(e) => setPenalty(Number(e.target.value))}
                  className="w-20 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--gray)]"
                />
              </label>
            )}

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
              />
              <span>Private habit (neutral label, excluded from Hero/AI/exports)</span>
            </label>

            {isPrivate && (
              <input
                type="text"
                value={neutralLabel}
                onChange={(e) => setNeutralLabel(e.target.value)}
                placeholder="Neutral display label"
                className="px-3 py-1 rounded-lg border border-[var(--line)] bg-[var(--gray)]"
              />
            )}

            <button
              type="submit"
              className="ml-auto px-4 py-1.5 rounded-full bg-[#0b0d12] text-[#d6ff4d] mono-label font-semibold"
            >
              Save habit
            </button>
          </div>
        </form>
      )}

      {badDayActive && (
        <p className="text-xs text-[var(--mut)]">
          Bad-day mode active: showing minimum habits only.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Build Habits */}
        <div className="rounded-2xl p-4 bg-[var(--bg)] border border-[var(--line)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="mono-label text-[#0a63e8] dark:text-[#7cc6ff]">
              Build Habits (+{xpConfig.positiveHabit} XP)
            </span>
            <span className="text-xs text-[var(--mut)]">{displayedBuild.length} active</span>
          </div>

          {displayedBuild.length === 0 ? (
            <p className="text-xs text-[var(--mut)] py-4 text-center">No build habits yet.</p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {displayedBuild.map((habit) => {
                const st = habitStreaks[habit.id] ?? { current: 0, best: 0, todayStatus: null };
                const isDone = st.todayStatus === 'done';
                return (
                  <div key={habit.id} className="py-2.5 flex items-center justify-between gap-2 group">
                    <button
                      type="button"
                      onClick={() => onToggleBuild(habit)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center border transition shrink-0 ${
                          isDone
                            ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                            : 'border-[var(--line)] bg-[var(--gray)] text-[var(--mut)]'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : <HabitIcon icon={habit.icon} className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-medium truncate ${isDone ? 'line-through opacity-60' : ''}`}>
                          {getDisplayName(habit)}
                        </p>
                        <p className="text-[11px] text-[var(--mut)]">
                          Streak {st.current}d · Best {st.best}d
                        </p>
                      </div>
                    </button>

                    <HoldToConfirmButton
                      onConfirm={() => onDeleteHabit(habit.id)}
                      holdMs={650}
                      ariaLabel={`Hold to delete ${getDisplayName(habit)}`}
                      title="Press and hold to delete habit"
                      fillClassName="bg-red-500/25"
                      className="row-actions p-1.5 rounded-full text-[var(--mut)] hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </HoldToConfirmButton>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Avoid Habits */}
        <div className="rounded-2xl p-4 bg-[var(--bg)] border border-[var(--line)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="mono-label text-[var(--mut)]">
              Avoid Habits (+{xpConfig.avoidClean} XP clean / Weekly Balance slip)
            </span>
          </div>

          {displayedAvoid.length === 0 ? (
            <p className="text-xs text-[var(--mut)] py-4 text-center">No avoid habits yet.</p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {displayedAvoid.map((habit) => {
                const st = habitStreaks[habit.id] ?? { current: 0, best: 0, todayStatus: null };
                const isClean = st.todayStatus === 'clean';
                const isSlip = st.todayStatus === 'slip';

                return (
                  <div
                    key={habit.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto sm:flex-1">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 ${
                          isClean
                            ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12]'
                            : isSlip
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-500'
                              : 'border-[var(--line)] bg-[var(--gray)] text-[var(--mut)]'
                        }`}
                      >
                        <HabitIcon icon={habit.icon} className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium flex items-center gap-1.5 flex-wrap break-words">
                          <span>{getDisplayName(habit)}</span>
                          {habit.is_private && (
                            <Lock className="w-3 h-3 text-[var(--mut)] shrink-0" aria-label="Private" />
                          )}
                        </p>
                        <p className="text-[11px] text-[var(--mut)] leading-snug">
                          Clean streak {st.current}d · Best {st.best}d · Slip {habit.penalty} WB
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pl-9 sm:pl-0 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleAvoidClean(habit)}
                        className={`px-3 py-1.5 sm:py-1 rounded-full text-[11px] mono-label border transition inline-flex items-center gap-1 whitespace-nowrap ${
                          isClean
                            ? 'bg-[#d6ff4d] border-[#d6ff4d] text-[#0b0d12] font-semibold'
                            : 'border-[var(--line)] bg-[var(--gray)] text-[var(--mut)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        {isClean ? 'Clean ✓' : 'Clean today?'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onLogSlip(habit)}
                        className={`px-3 py-1.5 sm:py-1 rounded-full text-[11px] mono-label border transition inline-flex items-center gap-1 whitespace-nowrap ${
                          isSlip
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-600 dark:text-amber-300'
                            : 'border-[var(--line)] text-[var(--mut)] hover:border-amber-500/50 hover:text-amber-500'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        Log a slip
                      </button>

                      <HoldToConfirmButton
                        onConfirm={() => onDeleteHabit(habit.id)}
                        holdMs={650}
                        ariaLabel={`Hold to delete ${getDisplayName(habit)}`}
                        title="Press and hold to delete habit"
                        fillClassName="bg-red-500/25"
                        className="row-actions ml-auto sm:ml-0 p-1.5 rounded-full text-[var(--mut)] hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </HoldToConfirmButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
