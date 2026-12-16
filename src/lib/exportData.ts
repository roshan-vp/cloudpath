import type { Task } from '../types';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTasksCsv(tasks: Task[], dateStr: string) {
  const headers = [
    'id',
    'title',
    'status',
    'priority',
    'category',
    'due_date',
    'is_must_do',
    'notes',
    'completed_at',
    'created_at',
  ];
  const rows = tasks.map((t) =>
    [
      t.id,
      t.title,
      t.status,
      t.priority,
      t.category,
      t.due_date ?? '',
      t.is_must_do,
      t.notes,
      t.completed_at ?? '',
      t.created_at,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  downloadFile(`cloudpath-tasks-${dateStr}.csv`, [headers.join(','), ...rows].join('\n'), 'text/csv');
}

export function exportBackupJson(payload: Record<string, unknown>, dateStr: string) {
  downloadFile(
    `cloudpath-backup-${dateStr}.json`,
    JSON.stringify({ exportedAt: new Date().toISOString(), ...payload }, null, 2),
    'application/json',
  );
}
