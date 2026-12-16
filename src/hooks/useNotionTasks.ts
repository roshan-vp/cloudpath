import { useCallback, useState } from 'react';
import { getEdgeFunctionErrorMessage, supabase } from '../lib/supabase';
import type { NotionTask } from '../types';

export function useNotionTasks() {
  const [items, setItems] = useState<NotionTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('notion-tasks', {
        method: 'GET',
      });
      if (fnError) {
        throw new Error(
          await getEdgeFunctionErrorMessage(fnError, 'Failed to invoke notion-tasks'),
        );
      }
      if (data?.error) {
        throw new Error(data.error);
      }
      setItems((data?.tasks ?? []) as NotionTask[]);
      setHasLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch Notion tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    items,
    loading,
    error,
    hasLoaded,
    refresh,
  };
}
