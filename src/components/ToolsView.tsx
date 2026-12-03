import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  Laptop,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2
} from 'lucide-react';
import type {
  AppSettings,
  CatalogTool,
  DetectedAppStatus,
  PreferredLaunchMode,
  ToolCategory,
  UserToolPreferences
} from '../shared/types';
import { CATEGORY_META, getToolIcon } from './toolMeta';

export type ToolsFilter = 'all' | 'favorites' | 'ultra' | 'local' | 'new' | ToolCategory;

const CATEGORY_ORDER: ToolCategory[] = [
  'ai',
  'dev',
  'creative',
  'workspace',
  'lifestyle',
  'membership'
];

interface ToolsViewProps {
  tools: CatalogTool[];
  settings: AppSettings;
  preferences: UserToolPreferences;
  detectedApps: Record<string, DetectedAppStatus>;
  newToolIds: string[];
  activeFilter: ToolsFilter;
  onFilterChange: (filter: ToolsFilter) => void;
  onLaunch: (tool: CatalogTool, overrideMode?: 'local' | 'chrome-app' | 'browser') => Promise<void>;
  onToggleFavorite: (toolId: string) => Promise<void>;
  onToggleHidden: (toolId: string) => Promise<void>;
  onSetLaunchMode: (toolId: string, mode: PreferredLaunchMode) => Promise<void>;
  onBindLocalPath: (toolId: string) => Promise<void>;
  onRescanLocal: () => Promise<void>;
  onOpenAddModal: () => void;
  onEditCustomTool: (tool: CatalogTool) => void;
  onDeleteCustomTool: (toolId: string) => Promise<void>;
  onClearNewBadge: (toolId: string) => Promise<void>;
}

export const ToolsView: React.FC<ToolsViewProps> = ({
  tools,
  settings,
  preferences,
  detectedApps,
  newToolIds,
  activeFilter,
  onFilterChange,
  onLaunch,
  onToggleFavorite,
  onToggleHidden,
  onSetLaunchMode,
  onBindLocalPath,
  onRescanLocal,
  onOpenAddModal,
  onEditCustomTool,
  onDeleteCustomTool,
  onClearNewBadge
}) => {
  const [query, setQuery] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const favSet = useMemo(() => new Set(preferences.favorites), [preferences.favorites]);
  const hiddenSet = useMemo(() => new Set(preferences.hiddenIds), [preferences.hiddenIds]);
  const newSet = useMemo(() => new Set(newToolIds), [newToolIds]);

  const visibleBaseTools = useMemo(() => {
    return tools.filter((t) => showHidden || !hiddenSet.has(t.id));
  }, [tools, showHidden, hiddenSet]);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleBaseTools
      .filter((t) => {
        if (activeFilter === 'favorites' && !favSet.has(t.id)) return false;
        if (activeFilter === 'ultra' && t.tier === 'free') return false;
        if (activeFilter === 'local' && t.launchKind === 'web') return false;
        if (activeFilter === 'new' && !newSet.has(t.id)) return false;
        if (
          activeFilter !== 'all' &&
          activeFilter !== 'favorites' &&
          activeFilter !== 'ultra' &&
          activeFilter !== 'local' &&
          activeFilter !== 'new' &&
          t.category !== activeFilter
        ) {
          return false;
        }
        if (q) {
          const note = settings.ultraTier === 'ultra-20x' ? t.ultra20xNote : t.ultra5xNote;
          const haystack = `${t.name} ${t.subtitle} ${note || ''} ${t.badge || ''}`.toLowerCase();
          return haystack.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const aFav = favSet.has(a.id) ? 0 : 1;
        const bFav = favSet.has(b.id) ? 0 : 1;
        if (aFav !== bFav) return aFav - bFav;
        const aNew = newSet.has(a.id) ? 0 : 1;
        const bNew = newSet.has(b.id) ? 0 : 1;
        return aNew - bNew;
      });
  }, [visibleBaseTools, activeFilter, favSet, newSet, query, settings.ultraTier]);

  const isGroupedMode = activeFilter === 'all' && query.trim() === '';

  const favoriteSectionTools = useMemo(
    () => visibleBaseTools.filter((t) => favSet.has(t.id)),
    [visibleBaseTools, favSet]
  );

  const groupedSections = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      meta: CATEGORY_META[cat],
      items: visibleBaseTools.filter((t) => t.category === cat)
    })).filter((g) => g.items.length > 0);
  }, [visibleBaseTools]);

  const handleScan = async () => {
    setScanning(true);
    try {
      await onRescanLocal();
    } finally {
      setScanning(false);
    }
  };

  const quickTabs: Array<{ id: ToolsFilter; label: string }> = [
    { id: 'all', label: '全部分组视图' },
    { id: 'favorites', label: '⭐ 常用置顶' },
    { id: 'ultra', label: '💎 Ultra 权益' },
    { id: 'local', label: '💻 本地软件' },
    ...(newToolIds.length > 0 ? [{ id: 'new' as ToolsFilter, label: `🆕 新增 (${newToolIds.length})` }] : [])
  ];

  const hiddenCount = preferences.hiddenIds.length;

  const renderCard = (tool: CatalogTool, keyPrefix = 'grid') => {
    const Icon = getToolIcon(tool.icon);
    const detected = detectedApps[tool.id];
    const isFav = favSet.has(tool.id);
    const isHidden = hiddenSet.has(tool.id);
    const isNew = newSet.has(tool.id);
    const menuKey = `${keyPrefix}-${tool.id}`;
    const override = preferences.launchModeOverrides[tool.id] || 'auto';
    const ultraNote =
      settings.ultraTier === 'ultra-20x'
        ? tool.ultra20xNote || tool.ultra5xNote
        : tool.ultra5xNote || tool.ultra20xNote;

    const willUseLocal =
      override === 'local'
        ? Boolean(detected?.installed)
        : override === 'auto' &&
          (tool.launchKind === 'local' ||
            (tool.launchKind === 'hybrid' && Boolean(detected?.installed)));

    return (
      <div
        key={menuKey}
        className={`relative flex flex-col justify-between rounded-2xl border p-5 transition ${
          isHidden
            ? 'opacity-55 border-dashed border-[var(--hub-border)] bg-[var(--hub-card)]/50'
            : 'border-[var(--hub-border)] bg-[var(--hub-card)] hover:bg-[var(--hub-card-hover)] shadow-sm'
        }`}
      >
        <div>
          {/* Card Top Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border border-[var(--hub-border)]"
                style={{ backgroundColor: `${tool.accentColor}22`, color: tool.accentColor }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-base leading-snug">{tool.name}</h3>
                  {isNew && (
                    <button
                      type="button"
                      onClick={() => void onClearNewBadge(tool.id)}
                      title="点击消除 NEW 标记"
                      className="px-2 py-0.5 text-xs font-bold rounded-md border"
                      style={{
                        backgroundColor: 'var(--hub-emerald-bg)',
                        borderColor: 'var(--hub-emerald-border)',
                        color: 'var(--hub-emerald-text)'
                      }}
                    >
                      NEW
                    </button>
                  )}
                  {!isNew && tool.badge && (
                    <span
                      className="px-2 py-0.5 text-xs font-medium rounded-md border"
                      style={{
                        backgroundColor: 'var(--hub-blue-bg)',
                        borderColor: 'var(--hub-blue-border)',
                        color: 'var(--hub-blue-text)'
                      }}
                    >
                      {tool.badge}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[var(--hub-muted)] mt-1.5 leading-relaxed">
                  {tool.subtitle}
                </p>
              </div>
            </div>

            {/* Favorite & More */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void onToggleFavorite(tool.id)}
                title={isFav ? '取消置顶' : '设为常用置顶'}
                className={`p-2 rounded-lg transition ${
                  isFav ? 'text-amber-400' : 'text-[var(--hub-subtle)] hover:bg-[var(--hub-hover)]'
                }`}
                style={isFav ? { backgroundColor: 'var(--hub-amber-bg)' } : undefined}
              >
                <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenuId((cur) => (cur === menuKey ? null : menuKey))}
                  title="更多操作与打开方式设置"
                  className="p-2 rounded-lg text-[var(--hub-subtle)] hover:bg-[var(--hub-hover)] transition"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {openMenuId === menuKey && (
                  <div
                    onMouseLeave={() => setOpenMenuId(null)}
                    className="absolute right-0 top-10 z-30 w-56 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-sidebar)] p-2 shadow-2xl text-sm space-y-1"
                  >
                    {tool.launchKind !== 'local' && (
                      <>
                        <div className="px-2.5 py-1 text-xs font-semibold text-[var(--hub-subtle)]">
                          默认打开方式
                        </div>
                        {(
                          [
                            ['auto', '智能默认'],
                            ...(tool.launchKind === 'hybrid'
                              ? [['local', '优先本地客户端'] as const]
                              : []),
                            ['chrome-app', 'Chrome 独立 App 窗'],
                            ['browser', '系统默认浏览器标签']
                          ] as const
                        ).map(([modeVal, label]) => (
                          <button
                            key={modeVal}
                            type="button"
                            onClick={() => {
                              void onSetLaunchMode(tool.id, modeVal);
                              setOpenMenuId(null);
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[var(--hub-hover)] ${
                              override === modeVal ? 'font-semibold' : ''
                            }`}
                            style={
                              override === modeVal ? { color: 'var(--hub-blue-text)' } : undefined
                            }
                          >
                            <span>{label}</span>
                            {override === modeVal && <CheckCircle2 className="w-4 h-4" />}
                          </button>
                        ))}
                        <div className="my-1 border-t border-[var(--hub-border)]" />
                      </>
                    )}

                    {tool.launchKind !== 'web' && (
                      <button
                        type="button"
                        onClick={() => {
                          void onBindLocalPath(tool.id);
                          setOpenMenuId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--hub-hover)]"
                      >
                        <FolderOpen className="w-4 h-4" style={{ color: 'var(--hub-amber-text)' }} />
                        <span>绑定本地 .exe / .lnk</span>
                      </button>
                    )}

                    {tool.downloadUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          void window.ultraHub.openExternalUrl(tool.downloadUrl!, false);
                          setOpenMenuId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--hub-hover)]"
                      >
                        <ExternalLink className="w-4 h-4" style={{ color: 'var(--hub-blue-text)' }} />
                        <span>前往官网下载客户端</span>
                      </button>
                    )}

                    {tool.isCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onEditCustomTool(tool);
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--hub-hover)]"
                        >
                          <Pencil className="w-4 h-4" />
                          <span>编辑自定义应用</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteCustomTool(tool.id);
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--hub-hover)]"
                          style={{ color: 'var(--hub-rose-text)' }}
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>删除自定义应用</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        void onToggleHidden(tool.id);
                        setOpenMenuId(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--hub-muted)] hover:bg-[var(--hub-hover)]"
                    >
                      {isHidden ? (
                        <>
                          <Eye className="w-4 h-4" />
                          <span>恢复显示此工具</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-4 h-4" />
                          <span>暂不使用（隐藏）</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Ultra Note */}
          {ultraNote && (
            <div
              className="mt-3.5 rounded-xl border px-3 py-2 text-xs font-medium leading-snug"
              style={{
                backgroundColor: 'var(--hub-amber-bg)',
                borderColor: 'var(--hub-amber-border)',
                color: 'var(--hub-amber-text)'
              }}
            >
              💎 {ultraNote}
            </div>
          )}
        </div>

        {/* Card Bottom Action Bar */}
        <div className="mt-4 pt-3.5 border-t border-[var(--hub-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium min-w-0">
            {tool.launchKind === 'web' ? (
              <span
                className="inline-flex items-center gap-1.5 truncate"
                style={{ color: 'var(--hub-blue-text)' }}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                Chrome 独立窗口
              </span>
            ) : detected?.installed ? (
              <span
                className="inline-flex items-center gap-1.5 truncate"
                style={{ color: 'var(--hub-emerald-text)' }}
                title={detected.exePath}
              >
                <Laptop className="w-3.5 h-3.5 shrink-0" />
                本地客户端已就绪
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 truncate"
                style={{ color: 'var(--hub-amber-text)' }}
              >
                <Laptop className="w-3.5 h-3.5 shrink-0" />
                {tool.launchKind === 'hybrid' ? '未装客户端（可打开网页）' : '未检测到本地安装'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {tool.launchKind === 'hybrid' && detected?.installed && tool.url && (
              <button
                type="button"
                onClick={() => void onLaunch(tool, settings.defaultWebMode)}
                title="改用 Chrome 独立窗口打开网页版"
                className="rounded-xl border border-[var(--hub-border)] px-3 py-2 text-xs font-medium text-[var(--hub-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover)] transition"
              >
                网页版
              </button>
            )}

            {tool.launchKind === 'local' && !detected?.installed ? (
              <button
                type="button"
                onClick={() => void onBindLocalPath(tool.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition"
                style={{
                  backgroundColor: 'var(--hub-amber-bg)',
                  borderColor: 'var(--hub-amber-border)',
                  color: 'var(--hub-amber-text)'
                }}
              >
                <FolderOpen className="w-4 h-4" />
                定位程序
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onLaunch(tool)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-sm font-semibold shadow-sm transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {willUseLocal ? '启动客户端' : '打开'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Search & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[260px] max-w-lg">
          <Search className="w-4 h-4 text-[var(--hub-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索谷歌工具、Antigravity、Flow、API 额度... (Ctrl+K)"
            className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-card)] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowHidden((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition"
              style={
                showHidden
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
              {showHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              已隐藏 ({hiddenCount})
            </button>
          )}

          <button
            type="button"
            onClick={handleScan}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--hub-muted)] hover:text-[var(--hub-text)] hover:bg-[var(--hub-hover)] transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            扫描本地软件
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            添加本地/自定义应用
          </button>
        </div>
      </div>

      {/* Quick Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {quickTabs.map((tabItem) => {
          const active = activeFilter === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => onFilterChange(tabItem.id)}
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
              {tabItem.label}
            </button>
          );
        })}
      </div>

      {/* Content: Grouped Sections or Single Filtered Grid */}
      {isGroupedMode ? (
        <div className="space-y-8">
          {favoriteSectionTools.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[var(--hub-border)]">
                <div className="flex items-center gap-2.5">
                  <Star className="w-5 h-5 text-amber-400 fill-current" />
                  <h2 className="text-lg font-bold">常用置顶</h2>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--hub-hover)] text-[var(--hub-muted)]">
                    {favoriteSectionTools.length}
                  </span>
                </div>
                <span className="text-xs text-[var(--hub-subtle)]">
                  点击卡片右上角星标可随时增减置顶工具
                </span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
                {favoriteSectionTools.map((tool) => renderCard(tool, 'fav'))}
              </div>
            </section>
          )}

          {groupedSections.map(({ category, meta, items }) => (
            <section key={category} className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[var(--hub-border)]">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-bold">{meta.label}</h2>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--hub-hover)] text-[var(--hub-muted)]">
                    {items.length}
                  </span>
                </div>
                <span className="text-xs text-[var(--hub-subtle)]">{meta.description}</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
                {items.map((tool) => renderCard(tool, category))}
              </div>
            </section>
          ))}
        </div>
      ) : filteredTools.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--hub-border)] bg-[var(--hub-card)]/60 p-12 text-center">
          <p className="text-base text-[var(--hub-muted)]">当前筛选条件下没有找到匹配的工具。</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              onFilterChange('all');
            }}
            className="mt-3 text-sm font-medium hover:underline"
            style={{ color: 'var(--hub-blue-text)' }}
          >
            查看全部工具
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
          {filteredTools.map((tool) => renderCard(tool, 'filtered'))}
        </div>
      )}
    </div>
  );
};
