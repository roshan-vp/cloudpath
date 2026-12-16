import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToastItem } from '../types';
import { useTasks } from './useTasks';

const mockDbRows = vi.hoisted(() => ({
  tasks: [] as Array<Record<string, unknown>>,
}));

vi.mock('../lib/supabase', () => {
  const from = vi.fn(() => ({
    select: () => ({
      order: () => ({
        order: async () => ({ data: [...mockDbRows.tasks], error: null }),
      }),
    }),
    insert: (row: Record<string, unknown>) => ({
      select: () => ({
        single: async () => {
          const saved = {
            created_at: new Date().toISOString(),
            ...row,
          };
          mockDbRows.tasks.push(saved);
          return { data: saved, error: null };
        },
      }),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: async (_col: string, id: string) => {
        const idx = mockDbRows.tasks.findIndex((t) => t.id === id);
        if (idx >= 0) mockDbRows.tasks[idx] = { ...mockDbRows.tasks[idx], ...patch };
        return { error: null };
      },
    }),
    delete: () => ({
      eq: async (_col: string, id: string) => {
        mockDbRows.tasks = mockDbRows.tasks.filter((t) => t.id !== id);
        return { error: null };
      },
    }),
  }));

  return {
    isSupabaseConfigured: true,
    supabase: { from },
  };
});

describe('useTasks', () => {
  beforeEach(() => {
    mockDbRows.tasks = [];
    vi.useRealTimers();
  });

  it('creates, edits, and deletes a task with undo support', async () => {
    const showToast = vi.fn<
      (toast: Omit<ToastItem, 'id'>, durationMs?: number) => string
    >(() => 'toast-1');
    const { result } = renderHook(() => useTasks('user-1', showToast));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.tasks).toHaveLength(0);

    // Create task
    await act(async () => {
      await result.current.createTask({ title: 'Build Terraform S3 module', priority: 'high' });
    });
    expect(result.current.tasks).toHaveLength(1);
    const createdId = result.current.tasks[0].id;
    expect(result.current.tasks[0].title).toBe('Build Terraform S3 module');

    // Edit task title & notes
    await act(async () => {
      await result.current.updateTask(createdId, {
        title: 'Build Terraform S3 + CloudFront module',
        notes: 'Include OAC',
      });
    });
    expect(result.current.tasks[0].title).toBe('Build Terraform S3 + CloudFront module');
    expect(result.current.tasks[0].notes).toBe('Include OAC');

    // Delete with 5s Undo toast
    vi.useFakeTimers();
    act(() => {
      result.current.deleteTask(createdId);
    });
    expect(result.current.tasks).toHaveLength(0);
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ actionLabel: 'Undo' }),
      5000,
    );

    // Trigger Undo before 5 seconds
    const undoCall = showToast.mock.calls.find((c) => c[0]?.actionLabel === 'Undo');
    act(() => {
      undoCall?.[0]?.onAction?.();
    });
    expect(result.current.tasks).toHaveLength(1);

    // Delete again and let 5 seconds elapse
    act(() => {
      result.current.deleteTask(createdId);
    });
    expect(result.current.tasks).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(mockDbRows.tasks).toHaveLength(0);
  });
});
