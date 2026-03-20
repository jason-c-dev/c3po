import React, { useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type ViewMode = 'edit' | 'preview' | 'split';

interface MarkdownEditorProps {
  content: string;
  onChange: (content: string) => void;
  onSave: () => void;
  saving: boolean;
}

export default function MarkdownEditor({ content, onChange, onSave, saving }: MarkdownEditorProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('split');

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        if (!saving) {
          onSave();
        }
      }
    },
    [onSave, saving],
  );

  const modeButtons: { mode: ViewMode; label: string }[] = [
    { mode: 'edit', label: 'Edit' },
    { mode: 'split', label: 'Split' },
    { mode: 'preview', label: 'Preview' },
  ];

  return (
    <div className="flex flex-col gap-3" onKeyDown={handleKeyDown}>
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center bg-gray-800 rounded-lg p-0.5 border border-gray-700">
          {modeButtons.map(({ mode, label }) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                viewMode === mode
                  ? 'bg-gray-600 text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={onSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
        >
          {saving && (
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          )}
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      {/* Editor / Preview panes */}
      <div
        className={`grid gap-3 ${
          viewMode === 'split' ? 'grid-cols-2' : 'grid-cols-1'
        }`}
        style={{ minHeight: '500px' }}
      >
        {/* Editor pane */}
        {(viewMode === 'edit' || viewMode === 'split') && (
          <textarea
            value={content}
            onChange={(e) => onChange(e.target.value)}
            className="w-full h-full min-h-[500px] p-4 bg-gray-900 border border-gray-700 rounded-lg text-gray-200 text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder-gray-600"
            placeholder="Write your markdown here..."
            spellCheck={false}
          />
        )}

        {/* Preview pane */}
        {(viewMode === 'preview' || viewMode === 'split') && (
          <div className="w-full h-full min-h-[500px] p-6 bg-gray-900 border border-gray-700 rounded-lg overflow-auto">
            <div className="markdown-preview prose prose-invert prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>

      {/* Inline styles for markdown preview */}
      <style>{`
        .markdown-preview h1 {
          font-size: 1.75rem;
          font-weight: 700;
          margin-bottom: 0.75rem;
          margin-top: 1.5rem;
          padding-bottom: 0.5rem;
          border-bottom: 1px solid #374151;
          color: #f3f4f6;
        }
        .markdown-preview h2 {
          font-size: 1.375rem;
          font-weight: 600;
          margin-bottom: 0.5rem;
          margin-top: 1.25rem;
          color: #e5e7eb;
        }
        .markdown-preview h3 {
          font-size: 1.125rem;
          font-weight: 600;
          margin-bottom: 0.5rem;
          margin-top: 1rem;
          color: #d1d5db;
        }
        .markdown-preview p {
          margin-bottom: 0.75rem;
          line-height: 1.7;
          color: #d1d5db;
        }
        .markdown-preview ul, .markdown-preview ol {
          margin-bottom: 0.75rem;
          padding-left: 1.5rem;
          color: #d1d5db;
        }
        .markdown-preview ul {
          list-style-type: disc;
        }
        .markdown-preview ol {
          list-style-type: decimal;
        }
        .markdown-preview li {
          margin-bottom: 0.25rem;
          line-height: 1.6;
        }
        .markdown-preview code {
          background-color: #1f2937;
          color: #f472b6;
          padding: 0.15rem 0.4rem;
          border-radius: 0.25rem;
          font-size: 0.85em;
        }
        .markdown-preview pre {
          background-color: #111827;
          border: 1px solid #374151;
          border-radius: 0.5rem;
          padding: 1rem;
          overflow-x: auto;
          margin-bottom: 0.75rem;
        }
        .markdown-preview pre code {
          background: none;
          color: #e5e7eb;
          padding: 0;
          font-size: 0.85em;
        }
        .markdown-preview blockquote {
          border-left: 3px solid #4b5563;
          padding-left: 1rem;
          margin-bottom: 0.75rem;
          color: #9ca3af;
          font-style: italic;
        }
        .markdown-preview a {
          color: #60a5fa;
          text-decoration: underline;
        }
        .markdown-preview a:hover {
          color: #93bbfd;
        }
        .markdown-preview table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 0.75rem;
        }
        .markdown-preview th, .markdown-preview td {
          border: 1px solid #374151;
          padding: 0.5rem 0.75rem;
          text-align: left;
          color: #d1d5db;
        }
        .markdown-preview th {
          background-color: #1f2937;
          font-weight: 600;
          color: #e5e7eb;
        }
        .markdown-preview hr {
          border: none;
          border-top: 1px solid #374151;
          margin: 1.5rem 0;
        }
        .markdown-preview img {
          max-width: 100%;
          border-radius: 0.5rem;
        }
        .markdown-preview input[type="checkbox"] {
          margin-right: 0.5rem;
        }
      `}</style>
    </div>
  );
}
