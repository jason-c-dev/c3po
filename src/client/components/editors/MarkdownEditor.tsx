import React, { useState, useCallback, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTheme } from '../../contexts/ThemeContext';

type ViewMode = 'edit' | 'preview' | 'split';

interface MarkdownEditorProps {
  content: string;
  onChange: (content: string) => void;
  onSave: () => void;
  saving: boolean;
}

// ---- Toolbar button icon SVGs ---------------------------------------------

function ToolbarButton({ title, onClick, children }: { title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-1.5 rounded text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
    >
      {children}
    </button>
  );
}

export default function MarkdownEditor({ content, onChange, onSave, saving }: MarkdownEditorProps) {
  const { resolvedTheme } = useTheme();
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const editorRef = useRef<any>(null);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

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

  // Insert markdown formatting at cursor
  const insertFormat = useCallback((prefix: string, suffix = '') => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = editor.getSelection();
    const model = editor.getModel();
    if (!selection || !model) return;

    const selectedText = model.getValueInRange(selection);
    const replacement = `${prefix}${selectedText || 'text'}${suffix}`;

    editor.executeEdits('toolbar', [{
      range: selection,
      text: replacement,
    }]);
    editor.focus();
  }, []);

  const insertLine = useCallback((prefix: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const position = editor.getPosition();
    if (!position) return;
    const model = editor.getModel();
    if (!model) return;

    const lineContent = model.getLineContent(position.lineNumber);
    const replacement = lineContent.length === 0 ? prefix : `\n${prefix}`;

    editor.executeEdits('toolbar', [{
      range: {
        startLineNumber: position.lineNumber,
        startColumn: lineContent.length + 1,
        endLineNumber: position.lineNumber,
        endColumn: lineContent.length + 1,
      },
      text: replacement,
    }]);
    editor.focus();
  }, []);

  const modeButtons: { mode: ViewMode; label: string }[] = [
    { mode: 'edit', label: 'Edit' },
    { mode: 'split', label: 'Split' },
    { mode: 'preview', label: 'Preview' },
  ];

  return (
    <div className="flex flex-col gap-3" onKeyDown={handleKeyDown}>
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center bg-surface-tertiary rounded-lg p-0.5 border border-border-secondary">
            {modeButtons.map(({ mode, label }) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  viewMode === mode
                    ? 'bg-accent-gold text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Formatting toolbar - only show in edit/split modes */}
          {viewMode !== 'preview' && (
            <div className="flex items-center gap-0.5 border-l border-border-secondary pl-2 ml-1">
              <ToolbarButton title="Bold (Ctrl+B)" onClick={() => insertFormat('**', '**')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Italic (Ctrl+I)" onClick={() => insertFormat('*', '*')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Heading 1" onClick={() => insertLine('# ')}>
                <span className="text-xs font-bold">H1</span>
              </ToolbarButton>
              <ToolbarButton title="Heading 2" onClick={() => insertLine('## ')}>
                <span className="text-xs font-bold">H2</span>
              </ToolbarButton>
              <ToolbarButton title="Heading 3" onClick={() => insertLine('### ')}>
                <span className="text-xs font-bold">H3</span>
              </ToolbarButton>
              <ToolbarButton title="Code block" onClick={() => insertFormat('```\n', '\n```')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Inline code" onClick={() => insertFormat('`', '`')}>
                <span className="text-xs font-mono">`c`</span>
              </ToolbarButton>
              <ToolbarButton title="Unordered list" onClick={() => insertLine('- ')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Ordered list" onClick={() => insertLine('1. ')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Link" onClick={() => insertFormat('[', '](url)')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/></svg>
              </ToolbarButton>
              <ToolbarButton title="Horizontal rule" onClick={() => insertLine('\n---\n')}>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M2 11h20v2H2z"/></svg>
              </ToolbarButton>
            </div>
          )}
        </div>

        <button
          onClick={onSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-accent-gold hover:bg-amber-600 disabled:bg-accent-gold/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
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
          <div className="rounded-lg overflow-hidden border border-border-secondary min-h-[500px]">
            <Editor
              height="100%"
              language="markdown"
              theme={resolvedTheme === 'dark' ? 'vs-dark' : 'light'}
              value={content}
              onChange={(val) => { if (val !== undefined) onChange(val); }}
              onMount={handleEditorMount}
              options={{
                minimap: { enabled: false },
                wordWrap: 'on',
                lineNumbers: 'off',
                scrollBeyondLastLine: false,
                fontSize: 14,
                tabSize: 2,
                automaticLayout: true,
                padding: { top: 12 },
              }}
            />
          </div>
        )}

        {/* Preview pane */}
        {(viewMode === 'preview' || viewMode === 'split') && (
          <div className="w-full h-full min-h-[500px] p-6 bg-surface-secondary border border-border-secondary rounded-lg overflow-auto">
            <div className="markdown-preview prose prose-invert prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
