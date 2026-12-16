import { addDaysStr, formatLocalDate } from './dates';

export type ReviewRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy
export type ConfidenceLevel = 1 | 2 | 3; // 1=Guessing, 2=Unsure, 3=Confident

export interface SM2State {
  ease_factor: number;
  interval_days: number;
  repetitions: number;
}

export interface SM2Result extends SM2State {
  next_due: string;
}

export function calculateSM2(
  state: SM2State,
  rating: ReviewRating,
  todayStr: string = formatLocalDate(),
): SM2Result {
  let ease = Number(state.ease_factor) || 2.5;
  let interval = Number(state.interval_days) || 0;
  let reps = Number(state.repetitions) || 0;

  if (rating === 1) {
    // Forgot -> reset repetitions and review tomorrow
    reps = 0;
    interval = 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (rating === 2) {
    // Hard
    if (reps === 0) {
      interval = 1;
    } else {
      interval = Math.max(1, Math.round(interval * 1.2));
    }
    reps += 1;
    ease = Math.max(1.3, Number((ease - 0.15).toFixed(2)));
  } else if (rating === 3) {
    // Good
    if (reps === 0) {
      interval = 1;
    } else if (reps === 1) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(interval * ease));
    }
    reps += 1;
  } else {
    // Easy (4)
    if (reps === 0) {
      interval = 4;
    } else if (reps === 1) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(interval * ease * 1.3));
    }
    reps += 1;
    ease = Number((ease + 0.15).toFixed(2));
  }

  return {
    ease_factor: ease,
    interval_days: interval,
    repetitions: reps,
    next_due: addDaysStr(todayStr, interval),
  };
}

export interface CalibrationBucket {
  confidence: ConfidenceLevel;
  label: string;
  total: number;
  correct: number;
  accuracyPct: number;
}

export function computeCalibration(
  reviews: Array<{ confidence: number; rating: number }>,
): CalibrationBucket[] {
  const labels: Record<ConfidenceLevel, string> = {
    1: 'Guessing',
    2: 'Unsure',
    3: 'Confident',
  };

  return ([1, 2, 3] as ConfidenceLevel[]).map((conf) => {
    const matching = reviews.filter((r) => r.confidence === conf);
    const correct = matching.filter((r) => r.rating >= 3).length;
    const total = matching.length;
    return {
      confidence: conf,
      label: labels[conf],
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  });
}
