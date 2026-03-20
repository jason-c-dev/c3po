import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Badge from '../shared/Badge';
import CollapsibleSection from '../shared/CollapsibleSection';

interface SessionMessage {
  type: string;
  uuid?: string;
  timestamp: string;
  message: any;
  model?: string;
}

interface SessionData {
  messages: SessionMessage[];
  total: number;
  hasMore: boolean;
}

export default function SessionViewer() {
  const { id: instanceId, sessionId } = useParams<{ id: string; sessionId: string }>();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showThinking, setShowThinking] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchMessages = useCallback(
    async (page = 0) => {
      if (!instanceId || !sessionId) return;

      const isInitial = page === 0;
      if (isInitial) setLoading(true);
      else setLoadingMore(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '50',
        });
        const res = await fetch(`/api/sessions/${instanceId}/${sessionId}?${params}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Failed to fetch session (${res.status})`);
        }

        const data: SessionData = await res.json();
        // Reverse so newest message is first in the array
        const reversed = [...data.messages].reverse();

        if (isInitial) {
          setMessages(reversed);
        } else {
          // Older pages append at the end (below newest)
          setMessages((prev) => [...prev, ...reversed]);
        }

        setTotalCount(data.total);
        setHasMore(data.hasMore);
        setCurrentPage(page);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load session');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [instanceId, sessionId],
  );

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Ctrl+F to toggle search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        setShowSearch((prev) => !prev);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
      if (e.key === 'Escape') {
        setShowSearch(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredMessages = searchQuery
    ? messages.filter((msg) => {
        const text = typeof msg.message === 'string' ? msg.message : JSON.stringify(msg.message);
        return text.toLowerCase().includes(searchQuery.toLowerCase());
      })
    : messages;

  const formatTimestamp = (ts: string) => {
    try {
      return new Date(ts).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return ts;
    }
  };

  const getMessageContent = (msg: SessionMessage): string => {
    if (typeof msg.message === 'string') return msg.message;
    if (msg.message?.content && typeof msg.message.content === 'string') return msg.message.content;
    if (Array.isArray(msg.message?.content)) {
      return msg.message.content
        .map((block: any) => {
          if (typeof block === 'string') return block;
          if (block.type === 'text') return block.text;
          if (block.type === 'tool_use') return `[Tool: ${block.name}]`;
          if (block.type === 'tool_result') return `[Tool Result]`;
          if (block.type === 'thinking') return block.thinking || '';
          return '';
        })
        .filter(Boolean)
        .join('\n');
    }
    return JSON.stringify(msg.message, null, 2);
  };

  const getThinkingBlocks = (msg: SessionMessage): string[] => {
    if (!Array.isArray(msg.message?.content)) return [];
    return msg.message.content
      .filter((block: any) => block.type === 'thinking')
      .map((block: any) => block.thinking || '');
  };

  const hasThinkingBlocks = (msg: SessionMessage): boolean => {
    if (!Array.isArray(msg.message?.content)) return false;
    return msg.message.content.some((block: any) => block.type === 'thinking');
  };

  const getToolUseBlocks = (msg: SessionMessage): any[] => {
    if (!Array.isArray(msg.message?.content)) return [];
    return msg.message.content.filter((block: any) => block.type === 'tool_use');
  };

  const getToolResultBlocks = (msg: SessionMessage): any[] => {
    if (!Array.isArray(msg.message?.content)) return [];
    return msg.message.content.filter((block: any) => block.type === 'tool_result');
  };

  const renderMessage = (msg: SessionMessage, index: number) => {
    const type = msg.type?.toLowerCase() || msg.message?.role || 'unknown';
    const thinkingBlocks = getThinkingBlocks(msg);
    const toolUseBlocks = getToolUseBlocks(msg);
    const toolResultBlocks = getToolResultBlocks(msg);

    // System messages
    if (type === 'system') {
      return (
        <div key={msg.uuid || index} className="flex justify-center my-2">
          <div className="max-w-2xl px-4 py-2 bg-yellow-900/20 border border-yellow-800/30 rounded-lg text-yellow-300/80 text-sm text-center">
            <span className="text-[10px] text-yellow-500/60 mr-2">{formatTimestamp(msg.timestamp)}</span>
            {getMessageContent(msg)}
          </div>
        </div>
      );
    }

    // User messages — check if it's actually a tool_result wrapped in user role
    if (type === 'user' || type === 'human') {
      const contentBlocks = Array.isArray(msg.message?.content) ? msg.message.content : [];
      const isToolResult = contentBlocks.length > 0 && contentBlocks.every(
        (b: any) => b.type === 'tool_result'
      );

      if (isToolResult) {
        // Render as tool results, not as user message
        return (
          <div key={msg.uuid || index} className="flex justify-start my-2">
            <div className="max-w-[75%]">
              {contentBlocks.map((result: any, i: number) => (
                <div key={i} className="mb-2">
                  <CollapsibleSection
                    title={`Tool Result${result.tool_use_id ? ` (${result.tool_use_id.slice(0, 12)}...)` : ''}`}
                    badge={
                      <Badge color={result.is_error ? 'red' : 'green'} size="sm">
                        {result.is_error ? 'error' : 'result'}
                      </Badge>
                    }
                  >
                    <pre className="p-2 bg-gray-900 rounded text-xs text-gray-300 overflow-auto max-h-64">
                      {typeof result.content === 'string'
                        ? result.content.substring(0, 2000)
                        : Array.isArray(result.content)
                          ? result.content.map((c: any) => c.text || JSON.stringify(c)).join('\n').substring(0, 2000)
                          : JSON.stringify(result.content, null, 2).substring(0, 2000)}
                    </pre>
                  </CollapsibleSection>
                </div>
              ))}
              <span className="text-[10px] text-gray-500">{formatTimestamp(msg.timestamp)}</span>
            </div>
          </div>
        );
      }

      // Regular user text message
      return (
        <div key={msg.uuid || index} className="flex justify-end my-2">
          <div className="max-w-[75%]">
            <div className="px-4 py-3 bg-blue-600/30 border border-blue-700/40 rounded-2xl rounded-br-md">
              <p className="text-sm text-gray-100 whitespace-pre-wrap break-words">
                {getMessageContent(msg)}
              </p>
            </div>
            <div className="flex justify-end mt-1 gap-1.5">
              <span className="text-[10px] text-gray-500">{formatTimestamp(msg.timestamp)}</span>
            </div>
          </div>
        </div>
      );
    }

    // Assistant messages
    if (type === 'assistant') {
      const textContent = getMessageContent(msg);

      return (
        <div key={msg.uuid || index} className="flex justify-start my-2">
          <div className="max-w-[75%]">
            {/* Thinking blocks — only show if there's actual content (Claude Code redacts these) */}
            {thinkingBlocks.some(t => t) && showThinking && (
              <div className="mb-2">
                {thinkingBlocks.filter(t => t).map((thinking, i) => (
                  <div
                    key={i}
                    className="px-3 py-2 mb-1 bg-purple-900/20 border border-purple-800/30 rounded-lg text-purple-300/70 text-xs font-mono whitespace-pre-wrap max-h-96 overflow-auto"
                  >
                    {thinking}
                  </div>
                ))}
              </div>
            )}

            {/* Main message content */}
            <div className="px-4 py-3 bg-gray-800 border border-gray-700 rounded-2xl rounded-bl-md">
              <p className="text-sm text-gray-200 whitespace-pre-wrap break-words">{textContent}</p>
            </div>

            {/* Tool use blocks */}
            {toolUseBlocks.map((tool, i) => (
              <div key={`tool-${i}`} className="mt-2">
                <CollapsibleSection
                  title={`Tool: ${tool.name}`}
                  badge={<Badge color="purple" size="sm">tool_use</Badge>}
                >
                  <div className="space-y-2">
                    <div>
                      <span className="text-xs text-gray-500 font-medium">Input:</span>
                      <pre className="mt-1 p-2 bg-gray-900 rounded text-xs text-gray-300 overflow-auto max-h-64">
                        {JSON.stringify(tool.input, null, 2)}
                      </pre>
                    </div>
                  </div>
                </CollapsibleSection>
              </div>
            ))}

            {/* Tool result blocks */}
            {toolResultBlocks.map((result, i) => (
              <div key={`result-${i}`} className="mt-2">
                <CollapsibleSection
                  title={`Tool Result${result.tool_use_id ? ` (${result.tool_use_id.slice(0, 8)}...)` : ''}`}
                  badge={
                    <Badge color={result.is_error ? 'red' : 'green'} size="sm">
                      {result.is_error ? 'error' : 'success'}
                    </Badge>
                  }
                >
                  <pre className="p-2 bg-gray-900 rounded text-xs text-gray-300 overflow-auto max-h-64">
                    {typeof result.content === 'string'
                      ? result.content
                      : JSON.stringify(result.content, null, 2)}
                  </pre>
                </CollapsibleSection>
              </div>
            ))}

            {/* Metadata */}
            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] text-gray-500">{formatTimestamp(msg.timestamp)}</span>
              {msg.model && <Badge color="blue" size="sm">{msg.model}</Badge>}
            </div>
          </div>
        </div>
      );
    }

    // Fallback for unknown message types
    return (
      <div key={msg.uuid || index} className="flex justify-center my-2">
        <div className="max-w-2xl px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-400 text-sm">
          <div className="flex items-center gap-2 mb-1">
            <Badge color="gray" size="sm">{type}</Badge>
            <span className="text-[10px] text-gray-500">{formatTimestamp(msg.timestamp)}</span>
          </div>
          <pre className="text-xs overflow-auto max-h-48">
            {typeof msg.message === 'string' ? msg.message : JSON.stringify(msg.message, null, 2)}
          </pre>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <svg className="w-8 h-8 animate-spin text-blue-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-8 text-center">
          <h2 className="text-lg font-semibold text-red-400">Session unavailable</h2>
          <p className="mt-2 text-sm text-gray-400">{error}</p>
          <button
            onClick={() => navigate(`/instance/${instanceId}`)}
            className="mt-4 rounded-lg bg-gray-800 px-4 py-2 text-sm text-gray-300 hover:bg-gray-700"
          >
            Back to instance
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 bg-gray-900/50 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(`/instance/${instanceId}`)}
            className="p-1.5 text-gray-400 hover:text-gray-200 hover:bg-gray-700 rounded-lg transition-colors"
            aria-label="Back to instance"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>

          <div>
            <h2 className="text-sm font-medium text-gray-200">Session</h2>
            <p className="text-xs text-gray-500 font-mono">{sessionId}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Badge color="gray" size="sm">{totalCount} messages</Badge>

          {/* Search toggle */}
          <button
            onClick={() => {
              setShowSearch((prev) => !prev);
              setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            className={`p-1.5 rounded-lg transition-colors ${
              showSearch
                ? 'text-blue-400 bg-blue-900/30'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700'
            }`}
            aria-label="Search messages"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
          </button>

          {/* Thinking toggle — hidden since Claude Code redacts thinking from JSONL */}
        </div>
      </div>

      {/* Search bar */}
      {showSearch && (
        <div className="px-4 py-2 border-b border-gray-700 bg-gray-900/30 shrink-0">
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"
              />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in conversation..."
              className="w-full pl-10 pr-8 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-gray-200 text-sm placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          {searchQuery && (
            <p className="mt-1 text-xs text-gray-500">
              {filteredMessages.length} result{filteredMessages.length !== 1 ? 's' : ''} found
            </p>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-auto px-4 py-4 space-y-1">
        {/* Rendered messages (newest first — page 0 is the latest messages) */}
        {filteredMessages.map((msg, index) => renderMessage(msg, index))}

        {/* Load older messages at the bottom */}
        {hasMore && (
          <div className="flex justify-center mt-4">
            <button
              onClick={() => fetchMessages(currentPage + 1)}
              disabled={loadingMore}
              className="flex items-center gap-2 px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {loadingMore ? (
                <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
              ) : (
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              )}
              Load older messages ({totalCount - messages.length} remaining)
            </button>
          </div>
        )}

        {/* Empty state */}
        {filteredMessages.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-gray-500">
            <svg className="w-12 h-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
              />
            </svg>
            <p className="text-sm">
              {searchQuery ? 'No messages match your search' : 'No messages in this session'}
            </p>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
