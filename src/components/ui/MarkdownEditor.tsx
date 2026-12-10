import React, { useRef, useState, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading,
  List,
  Quote,
  Code,
  PenLine,
  Eye,
} from 'lucide-react';
import { MarkdownView } from './MarkdownView';

interface MarkdownEditorProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  minHeight?: string;
  className?: string;
  disabled?: boolean;
}

export const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Write here... (Markdown, Bold, Italic, Underline supported)',
  rows = 4,
  minHeight = '120px',
  className = '',
  disabled = false,
}) => {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const applyFormat = useCallback(
    (type: 'bold' | 'italic' | 'underline' | 'strike' | 'heading' | 'list' | 'quote' | 'code') => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const selectedText = value.substring(start, end);

      let replacement = '';
      let cursorStart = start;
      let cursorEnd = end;

      switch (type) {
        case 'bold':
          if (selectedText) {
            replacement = `**${selectedText}**`;
            cursorStart = start + 2;
            cursorEnd = end + 2;
          } else {
            replacement = '**bold text**';
            cursorStart = start + 2;
            cursorEnd = start + 11;
          }
          break;
        case 'italic':
          if (selectedText) {
            replacement = `*${selectedText}*`;
            cursorStart = start + 1;
            cursorEnd = end + 1;
          } else {
            replacement = '*italic text*';
            cursorStart = start + 1;
            cursorEnd = start + 12;
          }
          break;
        case 'underline':
          if (selectedText) {
            replacement = `<u>${selectedText}</u>`;
            cursorStart = start + 3;
            cursorEnd = end + 3;
          } else {
            replacement = '<u>underlined text</u>';
            cursorStart = start + 3;
            cursorEnd = start + 18;
          }
          break;
        case 'strike':
          if (selectedText) {
            replacement = `~~${selectedText}~~`;
            cursorStart = start + 2;
            cursorEnd = end + 2;
          } else {
            replacement = '~~strikethrough~~';
            cursorStart = start + 2;
            cursorEnd = start + 15;
          }
          break;
        case 'heading':
          replacement = `\n### ${selectedText || 'Heading'}\n`;
          cursorStart = start + 5;
          cursorEnd = start + 5 + (selectedText ? selectedText.length : 7);
          break;
        case 'list':
          replacement = `\n- ${selectedText || 'List item'}\n`;
          cursorStart = start + 3;
          cursorEnd = start + 3 + (selectedText ? selectedText.length : 9);
          break;
        case 'quote':
          replacement = `\n> ${selectedText || 'Quote'}\n`;
          cursorStart = start + 3;
          cursorEnd = start + 3 + (selectedText ? selectedText.length : 5);
          break;
        case 'code':
          if (selectedText) {
            replacement = `\`${selectedText}\``;
            cursorStart = start + 1;
            cursorEnd = end + 1;
          } else {
            replacement = '`code`';
            cursorStart = start + 1;
            cursorEnd = start + 5;
          }
          break;
      }

      const newValue = value.substring(0, start) + replacement + value.substring(end);
      onChange(newValue);

      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(cursorStart, cursorEnd);
      }, 0);
    },
    [value, onChange]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyFormat('bold');
      } else if (key === 'i') {
        e.preventDefault();
        applyFormat('italic');
      } else if (key === 'u') {
        e.preventDefault();
        applyFormat('underline');
      }
    }
  };

  return (
    <div className={`rounded-xl border border-white/10 bg-black/40 overflow-hidden ${className}`}>
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between px-3 py-2 bg-white/[0.03] border-b border-white/10 gap-2 flex-wrap">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => applyFormat('bold')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Bold (Ctrl+B)"
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('italic')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Italic (Ctrl+I)"
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('underline')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Underline (Ctrl+U)"
          >
            <UnderlineIcon size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('strike')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Strikethrough"
          >
            <Strikethrough size={15} />
          </button>

          <div className="w-[1px] h-4 bg-white/10 mx-1" />

          <button
            type="button"
            onClick={() => applyFormat('heading')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Heading"
          >
            <Heading size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('list')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Bulleted List"
          >
            <List size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('quote')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Quote"
          >
            <Quote size={15} />
          </button>
          <button
            type="button"
            onClick={() => applyFormat('code')}
            disabled={disabled || tab === 'preview'}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
            title="Inline Code"
          >
            <Code size={15} />
          </button>
        </div>

        {/* Write / Preview Tab Switcher */}
        <div className="flex items-center gap-1 bg-black/50 p-0.5 rounded-lg border border-white/5">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === 'write'
                ? 'bg-primary/20 text-primary border border-primary/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <PenLine size={13} />
            <span>Write</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              tab === 'preview'
                ? 'bg-primary/20 text-primary border border-primary/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Eye size={13} />
            <span>Preview</span>
          </button>
        </div>
      </div>

      {/* Editor Body */}
      {tab === 'write' ? (
        <textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={rows}
          disabled={disabled}
          style={{ minHeight }}
          className="w-full bg-transparent px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-0 resize-y font-sans leading-relaxed custom-scrollbar"
        />
      ) : (
        <div
          style={{ minHeight }}
          className="w-full px-4 py-3 bg-white/[0.01] overflow-y-auto custom-scrollbar"
        >
          {value.trim() ? (
            <MarkdownView content={value} />
          ) : (
            <p className="text-xs text-muted-foreground italic">Nothing to preview yet. Switch to Write tab to add text.</p>
          )}
        </div>
      )}
    </div>
  );
};
