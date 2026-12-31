import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DailyReflectionCard } from './DailyReflectionCard';
import { createEmptyReflection } from '../lib/dailyReflections';

describe('DailyReflectionCard', () => {
  it('renders science-backed Morning (3 prompts) and End of Day (4 prompts) and saves edits', async () => {
    const onSaveReflection = vi.fn().mockResolvedValue(true);
    const todayStr = '2026-12-28';
    const seed = createEmptyReflection(todayStr);

    render(
      <DailyReflectionCard
        todayStr={todayStr}
        reflections={[seed]}
        saving={false}
        needsMigration={false}
        onSaveReflection={onSaveReflection}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Both/i }));

    expect(screen.getByText(/1\. Label my exact state/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. What is my desired outcome today/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. If \[exact cue or urge happens\]/i)).toBeInTheDocument();

    expect(screen.getByText(/1\. What did I learn\?/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. What did I disagree with\?/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Where do I see this in my life\?/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. What will I do differently\?/i)).toBeInTheDocument();

    const learnedInput = screen.getByRole('textbox', { name: /1\. What did I learn\?/i });
    fireEvent.change(learnedInput, {
      target: { value: 'Free recall strengthens retrieval paths.' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save reflection/i }));
    expect(onSaveReflection).toHaveBeenCalledWith(
      todayStr,
      expect.objectContaining({
        evening_learned: 'Free recall strengthens retrieval paths.',
      }),
    );
  });
});
