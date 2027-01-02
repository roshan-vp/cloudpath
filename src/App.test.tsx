import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'test-user-1', email: 'builder@example.com' },
    session: null,
    loading: false,
    submitting: false,
    authError: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

vi.mock('./lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {
    from: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('Cloudpath proof-driven flow', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('shows next task, submits proof, unlocks next node, and persists across refresh', async () => {
    const firstRender = render(<App />);

    // Next task at top is Phase 0 first node
    const nextSection = screen.getByRole('region', { name: /Next task/i });
    expect(nextSection).toHaveTextContent('Commits, Branches & HEAD');

    // Submit Proof modal
    fireEvent.click(screen.getAllByRole('button', { name: /Submit Proof/i })[0]);

    fireEvent.change(screen.getByLabelText(/GitHub or Screenshot Link/i), {
      target: { value: 'https://github.com/example/git-practice' },
    });
    fireEvent.change(screen.getByLabelText(/3 lines in my own words/i), {
      target: {
        value:
          'Broke HEAD state when editing wrong file.\nInspected git status and git diff carefully.\nRestored clean state and committed branch.',
      },
    });
    fireEvent.click(screen.getByLabelText(/Done without AI or a tutorial open/i));
    fireEvent.click(screen.getByRole('button', { name: /Pass & Unlock Next/i }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Next task/i })).toHaveTextContent(
        'Remotes, Push, Pull & Pull Requests',
      );
    });

    // Unmount & re-mount (simulating page refresh)
    firstRender.unmount();
    render(<App />);

    expect(screen.getByRole('region', { name: /Next task/i })).toHaveTextContent(
      'Remotes, Push, Pull & Pull Requests',
    );
  });
});
