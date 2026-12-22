import type { TimerPhase } from './focusTimerState';

export interface FocusQuote {
  text: string;
  author?: string;
}

const WORK_QUOTES: FocusQuote[] = [
  { text: "You don't have to be great to start, but you have to start to be great.", author: 'Zig Ziglar' },
  { text: 'Amateurs sit and wait for inspiration; the rest of us just get up and go to work.', author: 'Stephen King' },
  { text: 'You do not rise to the level of your goals. You fall to the level of your systems.', author: 'James Clear' },
  { text: 'Concentrate all your thoughts upon the work in hand. The sun’s rays do not burn until brought to a focus.', author: 'Alexander Graham Bell' },
  { text: 'He who has a why to live can bear almost any how.', author: 'Friedrich Nietzsche' },
  { text: 'Discipline is choosing between what you want now and what you want most.', author: 'Abraham Lincoln' },
  { text: 'Small daily improvements over time lead to stunning results.', author: 'Robin Sharma' },
  { text: 'Build without permission. Debug until you understand the system underneath.' },
];

const SHORT_BREAK_QUOTES: FocusQuote[] = [
  { text: 'Stand up, drop your shoulders, drink water, and let your eyes rest away from the screen.' },
  { text: 'Almost everything will work again if you unplug it for a few minutes, including you.', author: 'Anne Lamott' },
  { text: 'Rest is not idleness; it is how your brain consolidates what you just built.' },
  { text: 'Breathe in slowly. You earned a clean five minutes off the keyboard.' },
];

const LONG_BREAK_QUOTES: FocusQuote[] = [
  { text: 'Deep cycle complete. Step outside, walk around, and let the big picture settle.' },
  { text: 'Take rest; a field that has rested gives a bountiful crop.', author: 'Ovid' },
  { text: 'Consistent focused blocks beat late-night marathons every single week.' },
  { text: 'Silence the noise for fifteen minutes. Next cycle starts fresher.' },
];

const STOPWATCH_QUOTES: FocusQuote[] = [
  { text: 'Real engineering progress is measured in problems solved, not hours stared at a screen.' },
  { text: 'Stay with the hard bug ten minutes longer than feels comfortable.' },
  { text: 'Every clean commit compounds into proof of what you can build.' },
];

export function getQuotesForMode(mode: 'stopwatch' | TimerPhase): FocusQuote[] {
  if (mode === 'stopwatch') return STOPWATCH_QUOTES;
  if (mode === 'short_break') return SHORT_BREAK_QUOTES;
  if (mode === 'long_break') return LONG_BREAK_QUOTES;
  return WORK_QUOTES;
}

export function pickFocusQuote(mode: 'stopwatch' | TimerPhase, index: number): FocusQuote {
  const pool = getQuotesForMode(mode);
  const safeIdx = ((index % pool.length) + pool.length) % pool.length;
  return pool[safeIdx];
}
