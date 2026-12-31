import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DailyReflectionCard } from './DailyReflectionCard';
import { createEmptyReflection } from '../lib/dailyReflections';

describe('DailyReflectionCard', () => {
  it('renders both Morning (3 prompts) and End of Day (4 prompts) and saves edits', async () => {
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

    // Switch to Both view so Morning + End of Day are visible simultaneously
    fireEvent.click(screen.getByRole('tab', { name: /Both/i }));

    expect(
      screen.getByText(/1\. How is my mind right now, what am I grateful for/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/2\. What is today’s #1 win/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Where could I slip or get distracted today/i)).toBeInTheDocument();

    expect(screen.getByText(/1\. What did I learn\?/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. What did I disagree with\?/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Where do I see this in my life\?/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. What will I do differently\?/i)).toBeInTheDocument();

    const learnedInput = screen.getByPlaceholderText(/Today I realized or learned/i);
    fireEvent.change(learnedInput, { target: { value: 'Chunking work lowers activation energy.' } });

    fireEvent.click(screen.getByRole('button', { name: /Save reflection/i }));
    expect(onSaveReflection).toHaveBeenCalledWith(
      todayStr,
      expect.objectContaining({
        evening_learned: 'Chunking work lowers activation energy.',
      }),
    );
  });
});
