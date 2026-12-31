import { describe, expect, it } from 'vitest';
import {
  EVENING_QUESTIONS,
  MORNING_QUESTIONS,
  countEveningAnswered,
  countMorningAnswered,
  createEmptyReflection,
  getDefaultReflectionMode,
  hasAnyReflectionContent,
  normalizeReflectionRow,
} from './dailyReflections';

describe('dailyReflections', () => {
  it('defines 3 morning prompts and the exact 4 end-of-day questions', () => {
    expect(MORNING_QUESTIONS).toHaveLength(3);
    expect(EVENING_QUESTIONS.map((q) => q.prompt)).toEqual([
      'What did I learn?',
      'What did I disagree with?',
      'Where do I see this in my life?',
      'What will I do differently?',
    ]);
  });

  it('chooses morning before noon and evening from noon onward', () => {
    expect(getDefaultReflectionMode(new Date(2026, 11, 28, 7, 30))).toBe('morning');
    expect(getDefaultReflectionMode(new Date(2026, 11, 28, 11, 59))).toBe('morning');
    expect(getDefaultReflectionMode(new Date(2026, 11, 28, 12, 0))).toBe('evening');
    expect(getDefaultReflectionMode(new Date(2026, 11, 28, 22, 15))).toBe('evening');
  });

  it('counts answered morning and evening fields ignoring whitespace', () => {
    const empty = createEmptyReflection('2026-12-28');
    expect(countMorningAnswered(empty)).toBe(0);
    expect(countEveningAnswered(empty)).toBe(0);
    expect(hasAnyReflectionContent(empty)).toBe(false);

    const partial = normalizeReflectionRow({
      date: '2026-12-28',
      morning_grounding: '  Clear head, grateful for quiet morning. ',
      morning_priority: '   ',
      morning_guardrail: 'If phone distracts, put it outside.',
      evening_learned: 'Small consistent steps beat intensity.',
      evening_disagreed: 'Hustle without rest.',
      evening_life_link: 'How I handle late nights.',
      evening_differently: 'Shut screens at 10:30 PM.',
    });

    expect(countMorningAnswered(partial)).toBe(2);
    expect(countEveningAnswered(partial)).toBe(4);
    expect(hasAnyReflectionContent(partial)).toBe(true);
  });
});
