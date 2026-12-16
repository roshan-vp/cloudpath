export type ProposedAction =
  | {
      id?: string;
      type: 'create_task';
      title: string;
      priority: 'low' | 'medium' | 'high';
      category?: string;
      due_date?: string | null;
      notes?: string;
    }
  | {
      id?: string;
      type: 'update_task';
      task_id: string;
      status?: 'todo' | 'doing' | 'done';
      priority?: 'low' | 'medium' | 'high';
      is_must_do?: boolean;
    }
  | {
      id?: string;
      type: 'create_card';
      front: string;
      back: string;
      tags?: string[];
    }
  | {
      id?: string;
      type: 'create_error_log';
      topic: string;
      what_happened: string;
      why?: string;
      fix?: string;
    }
  | {
      id?: string;
      type: 'set_tomorrow_action';
      action: string;
    };

function cleanString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function validateProposedActions(raw: unknown): ProposedAction[] {
  if (!Array.isArray(raw)) return [];
  const valid: ProposedAction[] = [];

  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    const id = crypto.randomUUID();
    switch (obj.type) {
      case 'create_task': {
        const title = cleanString(obj.title, 200);
        if (!title) break;
        const priority =
          obj.priority === 'low' || obj.priority === 'high' ? obj.priority : 'medium';
        const category = cleanString(obj.category, 50) || 'General';
        const due_date = isIsoDate(obj.due_date) ? obj.due_date : null;
        const notes = cleanString(obj.notes, 500);
        valid.push({ id, type: 'create_task', title, priority, category, due_date, notes });
        break;
      }
      case 'update_task': {
        const task_id = cleanString(obj.task_id, 64);
        if (!task_id) break;
        const action: ProposedAction & { id: string } = { id, type: 'update_task', task_id };
        if (obj.status === 'todo' || obj.status === 'doing' || obj.status === 'done') {
          action.status = obj.status;
        }
        if (obj.priority === 'low' || obj.priority === 'medium' || obj.priority === 'high') {
          action.priority = obj.priority;
        }
        if (typeof obj.is_must_do === 'boolean') {
          action.is_must_do = obj.is_must_do;
        }
        valid.push(action);
        break;
      }
      case 'create_card': {
        const front = cleanString(obj.front, 500);
        const back = cleanString(obj.back, 1000);
        if (!front || !back) break;
        const tags = Array.isArray(obj.tags)
          ? obj.tags
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.trim().slice(0, 30))
              .filter(Boolean)
              .slice(0, 5)
          : [];
        valid.push({ id, type: 'create_card', front, back, tags });
        break;
      }
      case 'create_error_log': {
        const topic = cleanString(obj.topic, 100);
        const what_happened = cleanString(obj.what_happened, 600);
        if (!topic || !what_happened) break;
        const why = cleanString(obj.why, 600);
        const fix = cleanString(obj.fix, 600);
        valid.push({ id, type: 'create_error_log', topic, what_happened, why, fix });
        break;
      }
      case 'set_tomorrow_action': {
        const action = cleanString(obj.action, 300);
        if (!action) break;
        valid.push({ id, type: 'set_tomorrow_action', action });
        break;
      }
    }
  }

  return valid;
}

export function extractProposedActions(fullText: string): {
  cleanText: string;
  proposedActions: ProposedAction[];
} {
  const regex = /```proposed_actions\s*([\s\S]*?)```/i;
  const match = fullText.match(regex);
  if (!match) {
    return { cleanText: fullText.trim(), proposedActions: [] };
  }

  let parsed: unknown = [];
  try {
    parsed = JSON.parse(match[1].trim());
  } catch {
    parsed = [];
  }

  const cleanText = fullText.replace(regex, '').trim();
  return {
    cleanText,
    proposedActions: validateProposedActions(parsed),
  };
}
