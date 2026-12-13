'use client';

import { resolveMarkdownLink } from '@/lib/documentation';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function isSafeHref(href) {
  return /^(https?:\/\/|\/(?![\/\\])|#)/i.test(String(href || '').trim());
}

function inlineTokens(text, keyPrefix, current, base) {
  const parts = [];
  const tokenRe = /(\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${idx++}`;
    if (match[2] && match[3]) {
      const href = resolveMarkdownLink(match[3].trim(), current, base);
      parts.push(
        isSafeHref(href) ? (
          <a
            key={key}
            href={href}
            target={href.startsWith('http') ? '_blank' : undefined}
            rel={href.startsWith('http') ? 'noreferrer' : undefined}
            className="text-[#C8F65D] underline decoration-[#C8F65D]/40 underline-offset-2 hover:decoration-[#C8F65D]"
          >
            {match[2]}
          </a>
        ) : (
          <span key={key}>{match[2]}</span>
        ),
      );
    } else if (match[4]) {
      parts.push(
        <code key={key} className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] text-[#C8F65D]">
          {match[4]}
        </code>,
      );
    } else if (match[5]) {
      parts.push(
        <strong key={key} className="font-semibold text-zinc-100">
          {match[5]}
        </strong>,
      );
    } else if (match[6]) {
      parts.push(
        <em key={key} className="italic text-zinc-200">
          {match[6]}
        </em>,
      );
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-white/[0.08] bg-[#090A0D]">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#101218] px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          {lang || 'text'}
        </span>
        <button
          type="button"
          onClick={copyCode}
          className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 hover:text-zinc-100"
        >
          {copied ? <Check size={11} className="text-[#C8F65D]" /> : <Copy size={11} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function parseBlocks(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```(\S*)/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(\*\s*\*\s*\*|-{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2].trim() });
      i++;
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*$/.test(lines[i + 1])) {
      const parseRow = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', lines: quoteLines });
      continue;
    }

    // Unordered / Task list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*+]\s+/, '');
        const taskMatch = raw.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          items.push({ task: true, checked: taskMatch[1].toLowerCase() === 'x', text: taskMatch[2] });
        } else {
          items.push({ task: false, text: raw });
        }
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'p', text: paraLines.join(' ') });
  }

  return blocks;
}

export default function MarkdownViewer({ content, filePath, base }) {
  const renderInline = (text, key) => inlineTokens(text, key, filePath, base);
  if (!String(content || '').trim()) {
    return (
      <div className="py-12 text-center text-xs text-zinc-500">
        This document is empty.
      </div>
    );
  }

  const blocks = parseBlocks(content);

  return (
    <article className="space-y-4 text-[15px] leading-7 text-zinc-300 [overflow-wrap:anywhere]">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return <CodeBlock key={idx} lang={block.lang} code={block.code} />;
        }
        if (block.type === 'hr') {
          return <hr key={idx} className="my-4 border-white/[0.08]" />;
        }
        if (block.type === 'heading') {
          const classes = {
            1: 'border-b border-white/[0.08] pb-3 text-2xl tracking-tight font-semibold text-zinc-100',
            2: 'mt-6 text-xl font-semibold text-zinc-100',
            3: 'mt-4 text-base font-semibold text-zinc-100',
            4: 'mt-2 text-xs font-semibold uppercase tracking-wider text-zinc-300',
          }[block.level];
          const Tag = `h${block.level}`;
          return (
            <Tag key={idx} id={block.text.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-')} className={classes}>
              {renderInline(block.text, `h-${idx}`)}
            </Tag>
          );
        }
        if (block.type === 'table') {
          return (
            <div key={idx} className="my-3 overflow-x-auto rounded-lg border border-white/[0.08]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#0C0D10] text-zinc-200">
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="border-b border-white/[0.08] px-3 py-2 font-semibold">
                        {renderInline(h, `th-${idx}-${hIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-white/[0.02]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-zinc-300">
                          {renderInline(cell, `td-${idx}-${rIdx}-${cIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote key={idx} className="border-l-2 border-[#C8F65D] bg-[#C8F65D]/5 px-3 py-2 text-zinc-200">
              {block.lines.map((line, lIdx) => (
                <p key={lIdx}>{renderInline(line, `q-${idx}-${lIdx}`)}</p>
              ))}
            </blockquote>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1 pl-4">
              {block.items.map((item, iIdx) => (
                <li key={iIdx} className={item.task ? 'flex items-start gap-2 list-none -ml-4' : 'list-disc'}>
                  {item.task && (
                    <input
                      type="checkbox"
                      checked={item.checked}
                      readOnly
                      aria-label={item.text}
                      className="mt-0.5 accent-[#C8F65D]"
                    />
                  )}
                  <span className={item.checked ? 'text-zinc-500 line-through' : ''}>
                    {renderInline(item.text, `ul-${idx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal space-y-1 pl-5">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInline(item, `ol-${idx}-${iIdx}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInline(block.text, `p-${idx}`)}</p>;
      })}
    </article>
  );
}
