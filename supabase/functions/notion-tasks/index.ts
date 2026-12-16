import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { NOTION_CONFIG } from './config.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

interface NotionProperty {
  type: string;
  title?: Array<{ plain_text?: string }>;
  rich_text?: Array<{ plain_text?: string }>;
  status?: { name?: string } | null;
  select?: { name?: string } | null;
  date?: { start?: string | null } | null;
}

interface NotionPage {
  id: string;
  url: string;
  properties: Record<string, NotionProperty>;
}

function extractTitle(prop?: NotionProperty): string {
  if (!prop) return 'Untitled';
  const parts = prop.title ?? prop.rich_text ?? [];
  const text = parts.map((p) => p.plain_text ?? '').join('').trim();
  return text || 'Untitled';
}

function extractStatus(prop?: NotionProperty): string {
  if (!prop) return 'No status';
  return prop.status?.name ?? prop.select?.name ?? 'No status';
}

function extractDueDate(prop?: NotionProperty): string | null {
  if (!prop?.date?.start) return null;
  return prop.date.start.slice(0, 10);
}

async function resolveDataSourceId(
  databaseId: string,
  notionToken: string,
): Promise<string> {
  const res = await fetch(`${NOTION_CONFIG.apiBaseUrl}/databases/${databaseId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${notionToken}`,
      'Notion-Version': NOTION_CONFIG.notionVersion,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Notion database lookup failed (${res.status}): ${errText}`);
  }

  const dbData = await res.json();
  const dataSources = Array.isArray(dbData?.data_sources) ? dbData.data_sources : [];
  if (dataSources.length > 0 && typeof dataSources[0]?.id === 'string') {
    return dataSources[0].id;
  }

  // Fallback for single-source or older Notion responses
  return databaseId;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(JSON.stringify({ error: 'Supabase env is not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace('Bearer ', '').trim();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const notionToken = Deno.env.get('NOTION_TOKEN');
    const notionDatabaseId = Deno.env.get('NOTION_DATABASE_ID');
    const explicitDataSourceId = Deno.env.get('NOTION_DATA_SOURCE_ID');

    if (!notionToken || (!notionDatabaseId && !explicitDataSourceId)) {
      return new Response(
        JSON.stringify({
          error:
            'NOTION_TOKEN and NOTION_DATABASE_ID secrets must be configured in Supabase Edge Function secrets.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const dataSourceId =
      explicitDataSourceId ||
      (await resolveDataSourceId(notionDatabaseId!, notionToken));

    const queryRes = await fetch(
      `${NOTION_CONFIG.apiBaseUrl}/data_sources/${dataSourceId}/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${notionToken}`,
          'Notion-Version': NOTION_CONFIG.notionVersion,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          page_size: NOTION_CONFIG.pageSize,
          sorts: [
            {
              property: NOTION_CONFIG.properties.dueDate,
              direction: 'ascending',
            },
          ],
        }),
      },
    );

    if (!queryRes.ok) {
      const errBody = await queryRes.text();
      return new Response(
        JSON.stringify({
          error: `Notion API error (${queryRes.status})`,
          details: errBody,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    const payload = await queryRes.json();
    const results: NotionPage[] = Array.isArray(payload?.results) ? payload.results : [];

    const tasks = results.map((page) => {
      const props = page.properties ?? {};
      return {
        id: page.id,
        title: extractTitle(props[NOTION_CONFIG.properties.title]),
        status: extractStatus(props[NOTION_CONFIG.properties.status]),
        dueDate: extractDueDate(props[NOTION_CONFIG.properties.dueDate]),
        url: page.url,
      };
    });

    return new Response(JSON.stringify({ tasks, fetchedAt: new Date().toISOString() }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
