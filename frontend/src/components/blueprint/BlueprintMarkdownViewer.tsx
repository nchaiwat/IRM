'use client';

import React, { useEffect, useId, useState } from 'react';

interface MermaidBlockProps {
  chart: string;
}

function MermaidBlock({ chart }: MermaidBlockProps) {
  const uniqueId = useId().replace(/:/g, '_');
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function renderDiagram() {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: 'neutral',
          securityLevel: 'strict',
        });
        const { svg: renderedSvg } = await mermaid.render(`mermaid_${uniqueId}`, chart);
        if (active) {
          setSvg(renderedSvg);
          setError(null);
        }
      } catch (err: any) {
        if (active) {
          setError(err?.message || 'Unable to render Mermaid diagram');
        }
      }
    }
    renderDiagram();
    return () => {
      active = false;
    };
  }, [chart, uniqueId]);

  if (error || !svg) {
    return (
      <div className="my-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="text-[11px] font-semibold text-slate-500 mb-2">
          Mermaid Diagram {error ? '(Code View)' : '(Rendering...)'}
        </div>
        <pre className="text-xs font-mono text-slate-700 overflow-x-auto whitespace-pre-wrap">{chart}</pre>
      </div>
    );
  }

  return (
    <div
      className="my-4 p-4 rounded-xl border border-slate-200 bg-white overflow-x-auto flex justify-center shadow-2xs"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function renderInline(text: string, searchQuery?: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 text-sky-800 border border-slate-200 font-mono text-[11px]"
        >
          {highlightText(part.slice(1, -1), searchQuery)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {highlightText(part.slice(2, -2), searchQuery)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{highlightText(part, searchQuery)}</React.Fragment>;
  });
}

function highlightText(text: string, searchQuery?: string): React.ReactNode {
  const q = (searchQuery || '').trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const segments = text.split(regex);
  return segments.map((seg, i) =>
    regex.test(seg) ? (
      <mark key={i} className="bg-amber-200 text-slate-900 rounded px-0.5">
        {seg}
      </mark>
    ) : (
      <React.Fragment key={i}>{seg}</React.Fragment>
    )
  );
}

interface BlueprintMarkdownViewerProps {
  markdown: string;
  searchQuery?: string;
}

export function BlueprintMarkdownViewer({ markdown, searchQuery }: BlueprintMarkdownViewerProps) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks (including mermaid)
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      const codeContent = codeLines.join('\n');
      if (lang === 'mermaid') {
        elements.push(<MermaidBlock key={`m-${i}`} chart={codeContent} />);
      } else {
        elements.push(
          <pre
            key={`pre-${i}`}
            className="my-3 p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed"
          >
            <code>{codeContent}</code>
          </pre>
        );
      }
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${i}`} className="text-sm font-bold text-slate-800 mt-5 mb-2">
          {renderInline(trimmed.slice(4), searchQuery)}
        </h3>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      elements.push(
        <h2
          key={`h2-${i}`}
          className="text-base font-extrabold text-slate-900 mt-6 mb-3 pb-1.5 border-b border-slate-200"
        >
          {renderInline(trimmed.slice(3), searchQuery)}
        </h2>
      );
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h1 key={`h1-${i}`} className="text-xl font-extrabold text-slate-900 mb-3">
          {renderInline(trimmed.slice(2), searchQuery)}
        </h1>
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={`hr-${i}`} className="my-4 border-slate-200" />);
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3 pl-4 pr-3 py-2.5 border-l-4 border-sky-500 bg-sky-50/60 text-xs text-slate-700 rounded-r-lg space-y-1"
        >
          {quoteLines.map((ql, idx) => (
            <div key={idx}>{renderInline(ql, searchQuery)}</div>
          ))}
        </blockquote>
      );
      continue;
    }

    // Markdown Table
    if (trimmed.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|') && lines[i + 1].includes('---')) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(lines[i]);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      elements.push(
        <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3.5 py-2.5 font-bold text-slate-700 whitespace-nowrap">
                    {renderInline(h, searchQuery)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/80">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2 text-slate-700 align-top leading-relaxed">
                      {renderInline(cell, searchQuery)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Lists (bullet or numbered)
    if (/^([-*]|\d+\.)\s+/.test(trimmed)) {
      const isOrdered = /^\d+\.\s+/.test(trimmed);
      const listItems: string[] = [];
      while (i < lines.length && /^([-*]|\d+\.)\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^([-*]|\d+\.)\s+/, ''));
        i += 1;
      }
      const ListTag = isOrdered ? 'ol' : 'ul';
      elements.push(
        <ListTag
          key={`list-${i}`}
          className={`my-2.5 pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed ${
            isOrdered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, searchQuery)}</li>
          ))}
        </ListTag>
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('|') &&
      !lines[i].trim().startsWith('> ') &&
      !lines[i].trim().startsWith('---') &&
      !/^([-*]|\d+\.)\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    elements.push(
      <p key={`p-${i}`} className="my-2 text-xs text-slate-700 leading-relaxed">
        {renderInline(paraLines.join(' '), searchQuery)}
      </p>
    );
  }

  return <div className="space-y-1">{elements}</div>;
}
