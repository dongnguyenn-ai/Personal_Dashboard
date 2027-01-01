'use client';

import React, { useRef, useState } from 'react';
import { Bold, Eye, Italic, Link2, List, Underline } from 'lucide-react';
import { cn, isSafeHttpUrl } from '@/lib/utils';

interface RichNoteEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

const INLINE_TOKEN_RE =
  /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*)/g;

export function stripNoteFormatting(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*-\s+/gm, '• ')
    .trim();
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_TOKEN_RE.lastIndex = 0;

  while ((match = INLINE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const key = `${keyPrefix}-${match.index}`;
    if (match[2] && match[3] && isSafeHttpUrl(match[3])) {
      nodes.push(
        <a
          key={key}
          href={match[3]}
          target="_blank"
          rel="noreferrer"
          className="text-[var(--accent)] underline hover:opacity-80"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      nodes.push(<strong key={key}>{match[4]}</strong>);
    } else if (match[5]) {
      nodes.push(
        <span key={key} className="underline">
          {match[5]}
        </span>
      );
    } else if (match[6]) {
      nodes.push(<em key={key}>{match[6]}</em>);
    } else {
      nodes.push(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export function renderFormattedNote(text: string): React.ReactNode {
  if (!text.trim()) return null;
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];

  const flushList = (idx: number) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc space-y-0.5 pl-5">
          {listItems}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line, idx) => {
    const bullet = line.match(/^\s*-\s+(.*)$/);
    if (bullet) {
      listItems.push(<li key={`li-${idx}`}>{renderInline(bullet[1], `li-${idx}`)}</li>);
    } else {
      flushList(idx);
      if (line.trim() === '') {
        blocks.push(<div key={`br-${idx}`} className="h-2" />);
      } else {
        blocks.push(
          <p key={`p-${idx}`} className="leading-relaxed">
            {renderInline(line, `p-${idx}`)}
          </p>
        );
      }
    }
  });
  flushList(lines.length);

  return <div className="space-y-1 text-xs">{blocks}</div>;
}

export function RichNoteEditor({
  value,
  onChange,
  placeholder = 'Ghi chú...',
}: RichNoteEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const wrapSelection = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertBulletList = () => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value && !value.endsWith('\n') ? '\n' : ''}- `);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end);
    const formatted = selected
      ? selected
          .split('\n')
          .map((line) => (line.startsWith('- ') ? line : `- ${line}`))
          .join('\n')
      : '- ';
    const prefix = start > 0 && value[start - 1] !== '\n' && !selected ? '\n' : '';
    const next = `${value.slice(0, start)}${prefix}${formatted}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + formatted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!isSafeHttpUrl(cleanUrl)) return;
    const label = linkLabel.trim() || cleanUrl;
    const markdown = `[${label}](${cleanUrl})`;
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${value ? ' ' : ''}${markdown}`);
    } else {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      onChange(`${value.slice(0, start)}${markdown}${value.slice(end)}`);
    }
    setLinkUrl('');
    setLinkLabel('');
    setLinkOpen(false);
  };

  return (
    <div className="overflow-hidden rounded-2xl border bg-[var(--surface-muted)]/35">
      {/* Thanh công cụ định dạng */}
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
        <button
          type="button"
          onClick={() => wrapSelection('**', '**', 'chữ đậm')}
          title="In đậm"
          className="liquid-pill rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('*', '*', 'chữ nghiêng')}
          title="In nghiêng"
          className="liquid-pill rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('__', '__', 'gạch dưới')}
          title="Gạch dưới"
          className="liquid-pill rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={insertBulletList}
          title="Danh sách"
          className="liquid-pill rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setLinkOpen((v) => !v)}
          title="Chèn đường liên kết"
          className={cn(
            'liquid-pill rounded-lg p-1.5',
            linkOpen
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]'
          )}
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>

        {value.trim() && (
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            title="Xem trước định dạng"
            className={cn(
              'liquid-pill ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]',
              showPreview
                ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface)]'
            )}
          >
            <Eye className="h-3 w-3" /> {showPreview ? 'Soạn thảo' : 'Xem trước'}
          </button>
        )}
      </div>

      {/* Hộp chèn đường liên kết */}
      {linkOpen && (
        <div className="animate-pop-in flex flex-wrap items-center gap-2 border-b bg-[var(--surface)] px-2.5 py-2 text-xs">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="min-w-[160px] flex-1 rounded-lg border bg-transparent px-2.5 py-1 outline-none focus:border-[var(--accent)]"
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Tên hiển thị"
            className="w-32 rounded-lg border bg-transparent px-2.5 py-1 outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={handleInsertLink}
            disabled={!isSafeHttpUrl(linkUrl.trim())}
            className="rounded-lg bg-[var(--accent)] px-3 py-1 font-medium text-white disabled:opacity-45"
          >
            Chèn
          </button>
        </div>
      )}

      {showPreview ? (
        <div className="min-h-[84px] bg-[var(--surface)]/50 px-3 py-2.5">
          {renderFormattedNote(value)}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full resize-y bg-transparent px-3 py-2.5 text-sm outline-none"
        />
      )}
    </div>
  );
}
