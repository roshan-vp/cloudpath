// Notion API configuration — update property names here if your Notion database columns differ.

export const NOTION_CONFIG = {
  // Notion API version supporting multi-source databases & /v1/data_sources/{id}/query
  notionVersion: '2026-03-11',
  apiBaseUrl: 'https://api.notion.com/v1',
  properties: {
    title: 'Name',
    status: 'Status',
    dueDate: 'Due',
  },
  pageSize: 50,
} as const;
