import type { ReactNode } from 'react';

interface MarkdownTextProps {
  text: string;
  className?: string;
}

type Block =
  | { type: 'heading'; text: string }
  | { type: 'code'; code: string }
  | { type: 'ol'; items: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'paragraph'; lines: string[] };

/** Normalize common LLM spacing quirks without altering URLs or code blocks. */
function normalizeSpacing(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\*\*([^*]+?):\*\*([A-Za-z0-9(“"'])/g, '**$1:** $2')
    .replace(/\*\*([^*]+?)\*\*:([A-Za-z0-9(“"'])/g, '**$1**: $2');
}

function parseBlocks(raw: string): Block[] {
  const lines = normalizeSpacing(raw).trim().split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    // Markdown heading (#, ##, ###) or standalone bold heading line
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', text: headingMatch[1].trim() });
      i++;
      continue;
    }

    const boldTitleMatch = trimmed.match(/^\*\*([^*\n]{2,90})\*\*$/);
    if (boldTitleMatch && !trimmed.includes('**', 2 + boldTitleMatch[1].length + 2)) {
      blocks.push({ type: 'heading', text: boldTitleMatch[1].trim() });
      i++;
      continue;
    }

    // Ordered list (1. item or 1) item)
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const match = cur.match(/^\d+[.)]\s+(.+)$/);
        if (match) {
          items.push(match[1]);
          i++;
        } else if (
          cur &&
          items.length > 0 &&
          !cur.startsWith('```') &&
          !/^#{1,3}\s+/.test(cur) &&
          !/^[-*•]\s+/.test(cur)
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Unordered list (- item, * item, • item)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        const match = cur.match(/^[-*•]\s+(.+)$/);
        if (match) {
          items.push(match[1]);
          i++;
        } else if (
          cur &&
          items.length > 0 &&
          !cur.startsWith('```') &&
          !/^#{1,3}\s+/.test(cur) &&
          !/^\d+[.)]\s+/.test(cur)
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${cur}`;
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Paragraph (stop before blank lines or special block starts)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        /^#{1,3}\s+/.test(cur) ||
        /^\*\*[^*\n]{2,90}\*\*$/.test(cur) ||
        /^\d+[.)]\s+/.test(cur) ||
        /^[-*•]\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paraLines });
    }
  }

  return blocks;
}

const INLINE_TOKEN_RE =
  /(`[^`\n]+`)|(\[[^\]]+\]\(https?:\/\/[^\s)]+\))|(\*\*(?:(?!\*\*).)+?\*\*)|(https?:\/\/[^\s<)]+)|(\*[^*\n]+?\*)/g;

function renderInline(text: string, keyPrefix = 'in'): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const re = new RegExp(INLINE_TOKEN_RE.source, 'g');

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (match[1]) {
      // `code`
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/10 font-mono text-[0.82em] break-all"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      // [label](url)
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-[#0a63e8]/60 text-[#0a63e8] dark:text-[#6cb2ff] hover:opacity-80 break-words"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (match[3]) {
      // **bold**
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--ink)]">
          {renderInline(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (match[4]) {
      // Bare URL (preserve trailing punctuation outside link)
      const trailingMatch = token.match(/([.,;:!?)]+)$/);
      const trailing = trailingMatch ? trailingMatch[1] : '';
      const cleanUrl = trailing ? token.slice(0, -trailing.length) : token;
      nodes.push(
        <a
          key={key}
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-[#0a63e8]/60 text-[#0a63e8] dark:text-[#6cb2ff] hover:opacity-80 break-all"
        >
          {cleanUrl}
        </a>,
      );
      if (trailing) nodes.push(trailing);
    } else if (match[5]) {
      // *italic*
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }

    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownText({ text, className = '' }: MarkdownTextProps) {
  const blocks = parseBlocks(text);

  return (
    <div className={`space-y-3 leading-relaxed break-words ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className="font-semibold text-[0.95rem] text-[var(--ink)] tracking-tight pt-1 first:pt-0"
            >
              {renderInline(block.text, `h-${idx}`)}
            </h4>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="rounded-xl bg-[#0b0d12] text-white/95 p-3 text-xs font-mono overflow-x-auto border border-white/10"
            >
              <code>{block.code}</code>
            </pre>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol
              key={idx}
              className="space-y-2 pl-5 list-decimal marker:text-[var(--mut)] marker:font-semibold"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1">
                  {renderInline(item, `ol-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-5 list-disc marker:text-[var(--mut)]">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1">
                  {renderInline(item, `ul-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderInline(block.lines.join(' '), `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
