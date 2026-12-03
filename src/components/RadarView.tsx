import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCheck,
  ExternalLink,
  Flame,
  Gift,
  Newspaper,
  RefreshCw,
  Sparkles,
  Wrench,
  X
} from 'lucide-react';
import type { NewsTag, RadarItem } from '../shared/types';

interface SummarizeActionResult {
  error?: string;
  notice?: string;
}

interface RadarViewProps {
  items: RadarItem[];
  hasApiKey: boolean;
  geminiModel: string;
  lastSyncAt: string | null;
  onRefresh: () => Promise<void>;
  onSummarizeUnread: () => Promise<SummarizeActionResult>;
  onSummarizeSingle: (itemId: string) => Promise<SummarizeActionResult>;
  onMarkRead: (itemId?: string) => Promise<void>;
  onOpenSettings: () => void;
}

const TAG_STYLE: Record<NewsTag, { label: string; bg: string; border: string; text: string }> = {
  'new-model': {
    label: '🔥 新模型',
    bg: 'var(--hub-rose-bg)',
    border: 'var(--hub-rose-border)',
    text: 'var(--hub-rose-text)'
  },
  'ultra-perk': {
    label: '🎁 Ultra 福利',
    bg: 'var(--hub-amber-bg)',
    border: 'var(--hub-amber-border)',
    text: 'var(--hub-amber-text)'
  },
  'new-tool': {
    label: '🛠️ 新工具',
    bg: 'var(--hub-emerald-bg)',
    border: 'var(--hub-emerald-border)',
    text: 'var(--hub-emerald-text)'
  },
  general: {
    label: '📰 官方动态',
    bg: 'var(--hub-hover)',
    border: 'var(--hub-border)',
    text: 'var(--hub-muted)'
  }
};

function formatRelative(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (Number.isNaN(diffMs)) return '';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)} 分钟前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} 小时前`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} 天前`;
  return iso.slice(0, 10);
}

export const RadarView: React.FC<RadarViewProps> = ({
  items,
  hasApiKey,
  geminiModel,
  lastSyncAt,
  onRefresh,
  onSummarizeUnread,
  onSummarizeSingle,
  onMarkRead,
  onOpenSettings
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | NewsTag>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [singleLoadingId, setSingleLoadingId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  const unreadCount = useMemo(() => items.filter((i) => !i.isRead).length, [items]);
  const unsummarizedCount = useMemo(() => items.filter((i) => !i.aiProcessed).length, [items]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'unread') return !item.isRead;
      if (filter !== 'all') return item.tag === filter;
      return true;
    });
  }, [items, filter]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await onSummarizeUnread();
      if (res.error) setErrorBanner(res.error);
      if (res.notice) setNoticeBanner(res.notice);
    } finally {
      setSummarizing(false);
    }
  };

  const handleSingleSummarize = async (itemId: string) => {
    setSingleLoadingId(itemId);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await onSummarizeSingle(itemId);
      if (res.error) setErrorBanner(res.error);
      if (res.notice) setNoticeBanner(res.notice);
    } finally {
      setSingleLoadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2.5">
            动态监控流
            {unreadCount > 0 && (
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold border"
                style={{
                  backgroundColor: 'var(--hub-rose-bg)',
                  borderColor: 'var(--hub-rose-border)',
                  color: 'var(--hub-rose-text)'
                }}
              >
                {unreadCount} 条未读
              </span>
            )}
          </h2>
          <p className="text-sm text-[var(--hub-muted)] mt-1">
            监控 Google Blog（AI / Gemini / Google One / Chrome）、DeepMind 与 Developers 官方动态
            {lastSyncAt ? ` · 上次同步：${formatRelative(lastSyncAt)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasApiKey && unsummarizedCount > 0 && (
            <button
              type="button"
              onClick={handleSummarize}
              disabled={summarizing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${summarizing ? 'animate-spin' : ''}`} />
              {summarizing ? 'Gemini 解读中...' : `Gemini 中文总结 (${Math.min(6, unsummarizedCount)})`}
            </button>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkRead()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hub-border)] px-3.5 py-2 text-sm font-medium text-[var(--hub-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover)]"
            >
              <CheckCheck className="w-4 h-4" />
              全部标为已读
            </button>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? '拉取中...' : '立即拉取最新动态'}
          </button>
        </div>
      </div>

      {/* Summarizing Progress Banner */}
      {summarizing && (
        <div
          className="flex items-center gap-3 rounded-2xl border p-4 text-sm font-medium"
          style={{
            backgroundColor: 'var(--hub-blue-bg)',
            borderColor: 'var(--hub-blue-border)',
            color: 'var(--hub-blue-text)'
          }}
        >
          <Sparkles className="w-5 h-5 animate-spin shrink-0" />
          <span>
            正在调用 <strong>{geminiModel}</strong> 翻译并分析（每批 3 条，遇谷歌 503 拥堵将自动退避重试并跨模型切换，完成后实时刷新）...
          </span>
        </div>
      )}

      {/* Friendly Notice / Auto-Fallback Banner */}
      {noticeBanner && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--hub-emerald-bg)',
            borderColor: 'var(--hub-emerald-border)',
            color: 'var(--hub-emerald-text)'
          }}
        >
          <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
            <Sparkles className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed font-medium">{noticeBanner}</div>
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="p-1.5 rounded-lg hover:bg-[var(--hub-hover)] shrink-0"
            title="关闭提示"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Persistent Error Diagnostic Banner */}
      {errorBanner && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--hub-rose-bg)',
            borderColor: 'var(--hub-rose-border)',
            color: 'var(--hub-rose-text)'
          }}
        >
          <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">Gemini 中文总结失败</div>
              <div className="text-xs break-all opacity-95">{errorBanner}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-[var(--hub-hover)]"
              style={{ borderColor: 'var(--hub-rose-border)' }}
            >
              检查 API / 换个模型
            </button>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="p-1.5 rounded-lg hover:bg-[var(--hub-hover)]"
              title="关闭提示"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* API Key Prompt if missing */}
      {!hasApiKey && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--hub-amber-bg)',
            borderColor: 'var(--hub-amber-border)',
            color: 'var(--hub-amber-text)'
          }}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span>
              你还没有填入 <strong>Gemini API Key</strong>。填入后，每条英文公告都会自动翻译成中文，并标注「对 Ultra 会员有没有用 / 需要领什么」。
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-xl bg-amber-500 text-slate-950 font-semibold px-4 py-2 hover:bg-amber-400 shrink-0 text-xs"
          >
            去填 API Key（用每月免费额度）
          </button>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: '全部动态', icon: Newspaper },
          { id: 'unread', label: `未读 (${unreadCount})`, icon: CheckCheck },
          { id: 'new-model', label: '🔥 新模型', icon: Flame },
          { id: 'ultra-perk', label: '🎁 Ultra 福利', icon: Gift },
          { id: 'new-tool', label: '🛠️ 新工具', icon: Wrench }
        ].map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as typeof filter)}
              className="px-3.5 py-2 rounded-full text-xs font-semibold border transition"
              style={
                active
                  ? {
                      backgroundColor: 'var(--hub-blue-bg)',
                      borderColor: 'var(--hub-blue-border)',
                      color: 'var(--hub-blue-text)'
                    }
                  : {
                      backgroundColor: 'var(--hub-card)',
                      borderColor: 'var(--hub-border)',
                      color: 'var(--hub-muted)'
                    }
              }
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* News Feed List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--hub-border)] bg-[var(--hub-card)]/60 p-12 text-center text-base text-[var(--hub-muted)]">
          暂无动态，点击右上角「立即拉取最新动态」获取谷歌官方最新博客消息。
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleItems.map((item) => {
            const tagInfo = TAG_STYLE[item.tag] || TAG_STYLE.general;
            return (
              <div
                key={item.id}
                className="rounded-2xl border p-5 transition"
                style={{
                  backgroundColor: 'var(--hub-card)',
                  borderColor: item.isRead ? 'var(--hub-border)' : 'var(--hub-blue-border)',
                  opacity: item.isRead ? 0.82 : 1
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {!item.isRead && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />
                      )}
                      <span
                        className="px-2.5 py-0.5 rounded-full border font-medium"
                        style={{
                          backgroundColor: tagInfo.bg,
                          borderColor: tagInfo.border,
                          color: tagInfo.text
                        }}
                      >
                        {tagInfo.label}
                      </span>
                      <span className="text-[var(--hub-muted)] font-medium">{item.sourceName}</span>
                      <span className="text-[var(--hub-subtle)]">· {formatRelative(item.publishedAt)}</span>
                      {item.aiProcessed && (
                        <span
                          className="px-2 py-0.5 rounded-md border font-medium"
                          style={{
                            backgroundColor: 'var(--hub-blue-bg)',
                            borderColor: 'var(--hub-blue-border)',
                            color: 'var(--hub-blue-text)'
                          }}
                        >
                          ✨ AI 中文解读
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold leading-snug">
                      {item.titleZh || item.title}
                    </h3>
                    {item.titleZh && (
                      <p className="text-xs text-[var(--hub-subtle)]">{item.title}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasApiKey && !item.aiProcessed && (
                      <button
                        type="button"
                        onClick={() => void handleSingleSummarize(item.id)}
                        disabled={singleLoadingId === item.id || summarizing}
                        className="inline-flex items-center gap-1 rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-300 hover:bg-purple-600/30 px-3 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        <Sparkles
                          className={`w-3.5 h-3.5 ${singleLoadingId === item.id ? 'animate-spin' : ''}`}
                        />
                        {singleLoadingId === item.id ? '解读中...' : 'AI 总结'}
                      </button>
                    )}
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => void onMarkRead(item.id)}
                        className="rounded-xl border border-[var(--hub-border)] px-3 py-2 text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover)]"
                      >
                        标为已读
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void window.ultraHub.openExternalUrl(item.link, true);
                        if (!item.isRead) void onMarkRead(item.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
                      style={{
                        backgroundColor: 'var(--hub-blue-bg)',
                        borderColor: 'var(--hub-blue-border)',
                        color: 'var(--hub-blue-text)'
                      }}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      阅读原文
                    </button>
                  </div>
                </div>

                <p className="mt-3 text-sm text-[var(--hub-muted)] leading-relaxed">
                  {item.summaryZh || item.rawSnippet}
                </p>

                {(item.ultraRelevance || item.actionHint) && (
                  <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-medium">
                    {item.ultraRelevance && (
                      <span
                        className="rounded-xl border px-3 py-1.5"
                        style={{
                          backgroundColor: 'var(--hub-amber-bg)',
                          borderColor: 'var(--hub-amber-border)',
                          color: 'var(--hub-amber-text)'
                        }}
                      >
                        💎 Ultra 关联：{item.ultraRelevance}
                      </span>
                    )}
                    {item.actionHint && (
                      <span
                        className="rounded-xl border px-3 py-1.5"
                        style={{
                          backgroundColor: 'var(--hub-emerald-bg)',
                          borderColor: 'var(--hub-emerald-border)',
                          color: 'var(--hub-emerald-text)'
                        }}
                      >
                        👉 建议：{item.actionHint}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
