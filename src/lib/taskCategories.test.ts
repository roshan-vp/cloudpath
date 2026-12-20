import { describe, expect, it } from 'vitest';
import { groupTasksByCategory } from './taskCategories';

describe('groupTasksByCategory', () => {
  it('separates tasks into distinct category boards without colliding', () => {
    const tasks = [
      { id: '1', category: 'Networking' },
      { id: '2', category: 'aws' },
      { id: '3', category: 'Networking' },
      { id: '4', category: 'Linux' },
    ];

    const groups = groupTasksByCategory(tasks, ['AWS', 'Networking', 'Coding']);
    expect(groups).toEqual([
      { category: 'AWS', tasks: [{ id: '2', category: 'aws' }] },
      {
        category: 'Networking',
        tasks: [
          { id: '1', category: 'Networking' },
          { id: '3', category: 'Networking' },
        ],
      },
      { category: 'Coding', tasks: [] },
      { category: 'Linux', tasks: [{ id: '4', category: 'Linux' }] },
    ]);
  });
});
