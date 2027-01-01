import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusEngine } from '../hooks/useFocusEngine';
import { getDefaultPersistedTimerState } from '../lib/focusTimerState';
import { FocusFullscreenOverlay } from './FocusFullscreenOverlay';
import { FocusMiniPlayer } from './FocusMiniPlayer';
import { FocusStartConfirmModal } from './FocusStartConfirmModal';
import { FocusTimerCard } from './FocusTimerCard';

describe('FocusFullscreenOverlay & Engine', () => {
  it('renders wheel, phase counters, controls, and quote cleanly when open', () => {
    const base = getDefaultPersistedTimerState();
    render(
      <FocusFullscreenOverlay
        open={true}
        timerState={{ ...base, timerRunning: true, phase: 'work' }}
        timeText="24:52"
        secondsLeft={1492}
        elapsedMs={0}
        stopwatchText="00:00.0"
        savingSw={false}
        linkedTask={null}
        activeQuote={{ text: "You don't have to be great to start.", author: 'Zig Ziglar' }}
        pipOpen={false}
        onPauseResume={vi.fn()}
        onStop={vi.fn()}
        onSkipBreak={vi.fn()}
        onSelectPhase={vi.fn()}
        onChangeLongBreakInterval={vi.fn()}
        onMinimize={vi.fn()}
        onCycleQuote={vi.fn()}
        onTogglePip={vi.fn()}
      />,
    );

    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByText('52')).toBeInTheDocument();
    expect(screen.getByText('Focus session')).toBeInTheDocument();
    expect(screen.getByText(/You don't have to be great to start/)).toBeInTheDocument();
  });

  it('selects Rain and 40Hz soundscapes from fullscreen header popover', () => {
    const base = getDefaultPersistedTimerState();
    const setMode = vi.fn();
    render(
      <FocusFullscreenOverlay
        open={true}
        timerState={{ ...base, timerRunning: true, phase: 'work' }}
        timeText="24:52"
        secondsLeft={1492}
        elapsedMs={0}
        stopwatchText="00:00.0"
        savingSw={false}
        linkedTask={null}
        activeQuote={{ text: "You don't have to be great to start.", author: 'Zig Ziglar' }}
        pipOpen={false}
        ambient={{
          mode: 'off',
          volume: 0.35,
          followTimer: true,
          isPlaying: false,
          setMode,
          setVolume: vi.fn(),
          setFollowTimer: vi.fn(),
        }}
        onPauseResume={vi.fn()}
        onStop={vi.fn()}
        onSkipBreak={vi.fn()}
        onSelectPhase={vi.fn()}
        onChangeLongBreakInterval={vi.fn()}
        onMinimize={vi.fn()}
        onCycleQuote={vi.fn()}
        onTogglePip={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Soundscape/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Rain' }));
    fireEvent.click(screen.getByRole('button', { name: '40Hz' }));

    expect(setMode).toHaveBeenCalledWith('rain');
    expect(setMode).toHaveBeenCalledWith('focus40');
  });

  it('prompts confirmation before starting and tracks 2/day emergency exits cleanly', () => {
    const { result, rerender: rerenderHook } = renderHook(
      ({ tick }: { tick: number }) =>
        useFocusEngine({
          tasks: [],
          onSessionComplete: async () => {
            void tick;
            return null;
          },
          onAfterWorkSession: () => {
            void tick;
          },
        }),
      { initialProps: { tick: 0 } },
    );

    const renderAll = () => (
      <>
        <FocusTimerCard tasks={[]} engine={result.current} />
        <FocusStartConfirmModal
          pending={result.current.pendingStart}
          emergenciesRemaining={result.current.emergenciesRemaining}
          onConfirm={result.current.confirmPendingStart}
          onCancel={result.current.cancelPendingStart}
        />
        <FocusFullscreenOverlay
          open={result.current.showFullscreen}
          timerState={result.current.timerState}
          timeText={result.current.timeText}
          secondsLeft={result.current.secondsLeft}
          elapsedMs={result.current.elapsedMs}
          stopwatchText={result.current.stopwatchText}
          savingSw={result.current.savingSw}
          linkedTask={result.current.linkedTask}
          activeQuote={result.current.activeQuote}
          pipOpen={result.current.pipOpen}
          emergenciesRemaining={result.current.emergenciesRemaining}
          onPauseResume={result.current.toggleTimer}
          onStop={result.current.stopTimer}
          onEmergencyExit={() => void result.current.triggerEmergencyExit()}
          onSkipBreak={result.current.skipBreak}
          onSelectPhase={result.current.setPhase}
          onChangeLongBreakInterval={result.current.setLongBreakInterval}
          onMinimize={result.current.minimizeFullscreen}
          onCycleQuote={result.current.cycleQuote}
          onTogglePip={() => void result.current.togglePip()}
        />
        <FocusMiniPlayer
          visible={result.current.showMiniPlayer}
          timerState={result.current.timerState}
          timeText={result.current.timeText}
          stopwatchText={result.current.stopwatchText}
          secondsLeft={result.current.secondsLeft}
          elapsedMs={result.current.elapsedMs}
          linkedTask={result.current.linkedTask}
          pipOpen={result.current.pipOpen}
          onTogglePlayPause={result.current.toggleTimer}
          onExpand={result.current.expandFullscreen}
          onTogglePip={() => void result.current.togglePip()}
        />
      </>
    );

    const { rerender } = render(renderAll());

    // Clicking Start opens confirmation dialog without starting yet
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    rerender(renderAll());
    expect(result.current.timerState.timerRunning).toBe(false);
    expect(screen.getByRole('dialog', { name: 'Confirm focus session start' })).toBeInTheDocument();
    expect(screen.getByText('2 / 2 left today')).toBeInTheDocument();

    // Confirming starts the timer and opens full-screen wheel
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Start' }));
    rerender(renderAll());
    expect(result.current.showFullscreen).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Full-screen focus timer' })).toBeInTheDocument();
    rerenderHook({ tick: 1 });
    rerenderHook({ tick: 2 });
    expect(result.current.showFullscreen).toBe(true);
  });
});
