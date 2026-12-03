import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Briefcase,
  Clapperboard,
  Code2,
  Crown,
  Gift,
  LayoutGrid,
  Minus,
  Moon,
  Plus,
  Radio,
  Settings,
  Sparkles,
  Sun,
  Tv
} from 'lucide-react';
import type {
  AppSettings,
  BootstrapPayload,
  CatalogTool,
  FontSizePreset,
  PreferredLaunchMode,
  ToolCategory
} from './shared/types';
import { CustomToolModal } from './components/CustomToolModal';
import { getCurrentPeriodKey, PerksView } from './components/PerksView';
import { RadarView } from './components/RadarView';
import { SettingsView } from './components/SettingsView';
import { ToolsView, type ToolsFilter } from './components/ToolsView';
import { CATEGORY_META } from './components/toolMeta';

type MainTab = 'tools' | 'radar' | 'perks' | 'settings';

export const FONT_SIZE_ORDER: FontSizePreset[] = ['small', 'medium', 'large', 'xlarge'];

export const FONT_SIZE_MAP: Record<FontSizePreset, { px: number; label: string }> = {
  small: { px: 14, label: '小' },
  medium: { px: 16, label: '标准' },
  large: { px: 18, label: '大号' },
  xlarge: { px: 20, label: '超大' }
};

const CATEGORY_ICONS: Record<ToolCategory, React.ComponentType<{ className?: string }>> = {
  ai: Sparkles,
  dev: Code2,
  creative: Clapperboard,
  workspace: Briefcase,
  lifestyle: Tv,
  membership: Crown
};

const FILTER_HEADER_LABELS: Record<Exclude<ToolsFilter, ToolCategory>, { title: string; subtitle: string }> = {
  all: {
    title: '全部谷歌工具与权益',
    subtitle: '已按常用置顶与 6 大功能板块自动归类，点击即可启动本地程序或 Chrome 独立窗口'
  },
  favorites: {
    title: '常用置顶工具',
    subtitle: '你加了星标的常用入口，优先固定在这里方便一秒直达'
  },
  ultra: {
    title: 'Ultra 会员专属 & 提额权益',
    subtitle: '只看包含在 Google AI Ultra 订阅中的核心加量与赠送服务'
  },
  local: {
    title: '本地桌面软件',
    subtitle: '自动扫描电脑里的 Antigravity、Gemini 客户端与本地工具'
  },
  new: {
    title: '云端同步新增工具',
    subtitle: '通过 GitHub 清单热更新发现的谷歌新工具'
  }
};

export function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [tab, setTab] = useState<MainTab>('tools');
  const [toolsFilter, setToolsFilter] = useState<ToolsFilter>('all');
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<CatalogTool | null>(null);

  const showToast = (text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
    setTimeout(
      () => {
        setToast((cur) => (cur?.text === text ? null : cur));
      },
      type === 'error' ? 7000 : 3500
    );
  };

  useEffect(() => {
    void window.ultraHub.bootstrap().then((payload) => {
      setData(payload);
    });

    const offNav = window.ultraHub.onNavigateTab((targetTab) => {
      setTab(targetTab);
    });
    const offUpdate = window.ultraHub.onAppUpdateState((appUpdate) => {
      setData((prev) => (prev ? { ...prev, appUpdate } : prev));
    });
    const offRadar = window.ultraHub.onRadarUpdated(({ items, lastRadarSyncAt }) => {
      setData((prev) => (prev ? { ...prev, radarItems: items, lastRadarSyncAt } : prev));
    });

    return () => {
      offNav();
      offUpdate();
      offRadar();
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    if (data.settings.theme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  }, [data?.settings.theme]);

  useEffect(() => {
    const preset: FontSizePreset = data?.settings.fontSize ?? 'medium';
    const meta = FONT_SIZE_MAP[preset] ?? FONT_SIZE_MAP.medium;
    document.documentElement.style.fontSize = `${meta.px}px`;
  }, [data?.settings.fontSize]);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const updated = await window.ultraHub.updateSettings(patch);
    setData((prev) => (prev ? { ...prev, settings: updated } : prev));
  };

  const stepFontSize = async (delta: -1 | 1 | 0) => {
    const cur: FontSizePreset = data?.settings.fontSize ?? 'medium';
    let next: FontSizePreset = 'medium';
    if (delta !== 0) {
      const idx = FONT_SIZE_ORDER.indexOf(cur);
      const safeIdx = idx < 0 ? 1 : idx;
      const targetIdx = Math.max(0, Math.min(FONT_SIZE_ORDER.length - 1, safeIdx + delta));
      next = FONT_SIZE_ORDER[targetIdx];
      if (next === cur) return;
    } else if (cur === 'medium') {
      return;
    }
    await updateSettings({ fontSize: next });
    const info = FONT_SIZE_MAP[next];
    showToast(`字体已调整为：${info.label} (${info.px}px)`);
  };

  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        void stepFontSize(1);
      } else if (e.key === '-') {
        e.preventDefault();
        void stepFontSize(-1);
      } else if (e.key === '0') {
        e.preventDefault();
        void stepFontSize(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const allTools = useMemo(() => {
    if (!data) return [];
    const newSet = new Set(data.newToolIds);
    return [
      ...data.catalog.tools.map((t) => ({ ...t, isNew: newSet.has(t.id) })),
      ...data.preferences.customTools
    ];
  }, [data]);

  const unreadRadarCount = useMemo(
    () => (data ? data.radarItems.filter((i) => !i.isRead).length : 0),
    [data]
  );

  const unclaimedPerkCount = useMemo(() => {
    if (!data) return 0;
    return data.catalog.monthlyPerks.filter((p) => {
      const key = getCurrentPeriodKey(p.frequency);
      return data.claimedPerks[p.id] !== key;
    }).length;
  }, [data]);

  const pageHeader = useMemo(() => {
    if (tab === 'radar') {
      return {
        title: '谷歌新动态 AI 雷达',
        subtitle: '聚合官方博客发布源，接通 Gemini API 自动翻译总结与提醒 Ultra 福利'
      };
    }
    if (tab === 'perks') {
      return {
        title: 'Ultra 福利配额与月度打卡',
        subtitle: '一览 Ultra 5x / 20x 资源限额，按月核对别漏领免费 API 与视频积分'
      };
    }
    if (tab === 'settings') {
      return {
        title: '设置、外观与自动更新',
        subtitle: '调整字号与主题、绑定 Gemini API Key、配置 GitHub 清单热更新与软件升级'
      };
    }
    if (toolsFilter in CATEGORY_META) {
      const cat = toolsFilter as ToolCategory;
      return {
        title: CATEGORY_META[cat].label,
        subtitle: CATEGORY_META[cat].description
      };
    }
    return FILTER_HEADER_LABELS[toolsFilter as Exclude<ToolsFilter, ToolCategory>];
  }, [tab, toolsFilter]);

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-base text-[var(--hub-muted)]">
        正在扫描本地谷歌客户端与配置工作台...
      </div>
    );
  }

  const currentFont: FontSizePreset = data.settings.fontSize ?? 'medium';
  const currentFontIdx = FONT_SIZE_ORDER.indexOf(currentFont);
  const currentFontMeta = FONT_SIZE_MAP[currentFont] ?? FONT_SIZE_MAP.medium;

  const handleLaunch = async (
    tool: CatalogTool,
    overrideMode?: 'local' | 'chrome-app' | 'browser'
  ) => {
    const res = await window.ultraHub.launchTool(tool.id, overrideMode);
    if (!res.ok) {
      showToast(res.error || '启动失败', 'error');
    } else {
      const modeLabel =
        res.modeUsed === 'local'
          ? '本地客户端'
          : res.modeUsed === 'chrome-app'
          ? 'Chrome 独立窗口'
          : '默认浏览器';
      showToast(`已通过「${modeLabel}」启动 ${tool.name}`);
    }
  };

  const handleBindLocalPath = async (toolId: string) => {
    const picked = await window.ultraHub.pickLocalExecutable();
    if (!picked) return;
    const { preferences, detectedApps } = await window.ultraHub.setToolLocalPath(toolId, picked);
    setData((prev) => (prev ? { ...prev, preferences, detectedApps } : prev));
    showToast('已绑定本地程序路径，现在可以直接启动了！');
  };

  const handleRescanLocal = async () => {
    const { detectedApps, chromeInfo } = await window.ultraHub.scanLocalApps();
    setData((prev) => (prev ? { ...prev, detectedApps, chromeInfo } : prev));
    const ready = Object.values(detectedApps).filter((d) => d.installed).length;
    showToast(`扫描完成：共识别到 ${ready} 个已安装的本地桌面应用`);
  };

  const hasAppUpdate =
    data.appUpdate.status === 'available' || data.appUpdate.status === 'downloaded';

  return (
    <div className="h-screen flex overflow-hidden bg-[var(--hub-bg)] text-[var(--hub-text)]">
      {/* Left Navigation Sidebar */}
      <aside className="w-72 shrink-0 border-r border-[var(--hub-border)] bg-[var(--hub-sidebar)] flex flex-col p-4 overflow-hidden">
        {/* Fixed Brand & Tier Header */}
        <div className="shrink-0 space-y-4 pb-3 border-b border-[var(--hub-border)]">
          {/* Brand Header */}
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-purple-500 to-emerald-400 flex items-center justify-center text-white shadow-md shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base truncate">Google Ultra Hub</div>
              <div className="text-xs text-[var(--hub-subtle)]">谷歌全家桶桌面中控台</div>
            </div>
          </div>

          {/* Tier Switcher Badge */}
          <button
            type="button"
            onClick={() =>
              void updateSettings({
                ultraTier: data.settings.ultraTier === 'ultra-20x' ? 'ultra-5x' : 'ultra-20x'
              })
            }
            title="点击切换 Ultra 5x / 20x 档位显示"
            className="w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition hover:opacity-90"
            style={{
              backgroundColor: 'var(--hub-amber-bg)',
              borderColor: 'var(--hub-amber-border)',
              color: 'var(--hub-amber-text)'
            }}
          >
            <span className="font-semibold flex items-center gap-2">
              <Crown className="w-4 h-4 shrink-0" />
              {data.settings.ultraTier === 'ultra-20x' ? 'Ultra 20x' : 'Ultra 5x'}
            </span>
            <span className="text-xs font-medium">
              {data.settings.ultraTier === 'ultra-20x' ? '30TB · $100' : '20TB · $40'}
            </span>
          </button>
        </div>

        {/* Scrollable Primary Nav */}
        <div className="flex-1 overflow-y-auto py-3 pr-1">
          <nav className="space-y-1 text-sm">
            <div className="px-2.5 py-1 text-xs font-semibold tracking-wider text-[var(--hub-subtle)]">
              谷歌全家桶分类
            </div>

            <button
              type="button"
              onClick={() => {
                setTab('tools');
                setToolsFilter('all');
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                tab === 'tools' && toolsFilter === 'all'
                  ? 'bg-[var(--hub-blue-bg)] text-[var(--hub-blue-text)] border-[var(--hub-blue-border)] font-semibold'
                  : 'border-transparent text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutGrid className="w-4 h-4 shrink-0" />
                全部工具
              </span>
              <span className="text-xs opacity-80">
                {allTools.length - data.preferences.hiddenIds.length}
              </span>
            </button>

            {(Object.keys(CATEGORY_META) as ToolCategory[]).map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const count = allTools.filter(
                (t) => t.category === cat && !data.preferences.hiddenIds.includes(t.id)
              ).length;
              const isActive = tab === 'tools' && toolsFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setTab('tools');
                    setToolsFilter(cat);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                    isActive
                      ? 'bg-[var(--hub-blue-bg)] text-[var(--hub-blue-text)] border-[var(--hub-blue-border)] font-semibold'
                      : 'border-transparent text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {CATEGORY_META[cat].shortLabel}
                  </span>
                  <span className="text-xs opacity-80">{count}</span>
                </button>
              );
            })}

            <div className="pt-3 px-2.5 py-1 text-xs font-semibold tracking-wider text-[var(--hub-subtle)]">
              监控与中心
            </div>

            <button
              type="button"
              onClick={() => setTab('radar')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                tab === 'radar'
                  ? 'bg-[var(--hub-blue-bg)] text-[var(--hub-blue-text)] border-[var(--hub-blue-border)] font-semibold'
                  : 'border-transparent text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Radio className="w-4 h-4 shrink-0" />
                新动态 AI 雷达
              </span>
              {unreadRadarCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-xs font-bold">
                  {unreadRadarCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('perks')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                tab === 'perks'
                  ? 'bg-[var(--hub-blue-bg)] text-[var(--hub-blue-text)] border-[var(--hub-blue-border)] font-semibold'
                  : 'border-transparent text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Gift className="w-4 h-4 shrink-0" />
                Ultra 福利打卡
              </span>
              {unclaimedPerkCount > 0 && (
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--hub-amber-bg)',
                    color: 'var(--hub-amber-text)'
                  }}
                >
                  {unclaimedPerkCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border transition ${
                tab === 'settings'
                  ? 'bg-[var(--hub-blue-bg)] text-[var(--hub-blue-text)] border-[var(--hub-blue-border)] font-semibold'
                  : 'border-transparent text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 shrink-0" />
                设置与自动更新
              </span>
              {hasAppUpdate && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" title="有软件更新" />
              )}
            </button>
          </nav>
        </div>

        {/* Footer Status */}
        <div className="pt-3 border-t border-[var(--hub-border)] text-xs text-[var(--hub-subtle)] space-y-1.5">
          <div className="flex items-center justify-between">
            <span>呼出快捷键</span>
            <kbd className="px-2 py-0.5 rounded bg-[var(--hub-hover)] border border-[var(--hub-border)] font-mono text-xs text-[var(--hub-text)]">
              {data.settings.globalShortcut || '未设置'}
            </kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>清单版本</span>
            <span className="font-mono">v{data.catalog.catalogVersion}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area with Sticky Top Header */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="shrink-0 border-b border-[var(--hub-border)] bg-[var(--hub-sidebar)]/80 backdrop-blur-md px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight truncate">{pageHeader.title}</h1>
            <p className="text-sm text-[var(--hub-muted)] mt-0.5 truncate">{pageHeader.subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick Font Size Control */}
            <div
              className="inline-flex items-center rounded-xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-1 shadow-sm"
              title="调节全局字体大小（快捷键 Ctrl + / - / 0）"
            >
              <button
                type="button"
                onClick={() => void stepFontSize(-1)}
                disabled={currentFontIdx <= 0}
                title="缩小字体 (Ctrl + -)"
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)] disabled:opacity-35 inline-flex items-center gap-0.5"
              >
                <Minus className="w-3.5 h-3.5" />A
              </button>
              <span className="px-2.5 text-xs font-semibold text-[var(--hub-text)] select-none whitespace-nowrap">
                字号：{currentFontMeta.label} ({currentFontMeta.px}px)
              </span>
              <button
                type="button"
                onClick={() => void stepFontSize(1)}
                disabled={currentFontIdx >= FONT_SIZE_ORDER.length - 1}
                title="放大字体 (Ctrl + +)"
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--hub-muted)] hover:bg-[var(--hub-hover)] hover:text-[var(--hub-text)] disabled:opacity-35 inline-flex items-center gap-0.5"
              >
                A<Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Theme Switcher */}
            <button
              type="button"
              onClick={() =>
                void updateSettings({
                  theme: data.settings.theme === 'dark' ? 'light' : 'dark'
                })
              }
              title="切换深色 / 浅色外观"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-card)] px-3 py-2 text-xs font-semibold text-[var(--hub-text)] hover:bg-[var(--hub-hover)] transition"
            >
              {data.settings.theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  浅色
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-blue-600" />
                  深色
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {tab === 'tools' && (
            <ToolsView
              tools={allTools}
              settings={data.settings}
              preferences={data.preferences}
              detectedApps={data.detectedApps}
              newToolIds={data.newToolIds}
              activeFilter={toolsFilter}
              onFilterChange={setToolsFilter}
              onLaunch={handleLaunch}
              onToggleFavorite={async (id) => {
                const preferences = await window.ultraHub.toggleFavorite(id);
                setData((prev) => (prev ? { ...prev, preferences } : prev));
              }}
              onToggleHidden={async (id) => {
                const preferences = await window.ultraHub.toggleHidden(id);
                setData((prev) => (prev ? { ...prev, preferences } : prev));
              }}
              onSetLaunchMode={async (id, mode: PreferredLaunchMode) => {
                const preferences = await window.ultraHub.setToolLaunchMode(id, mode);
                setData((prev) => (prev ? { ...prev, preferences } : prev));
              }}
              onBindLocalPath={handleBindLocalPath}
              onRescanLocal={handleRescanLocal}
              onOpenAddModal={() => {
                setEditingTool(null);
                setModalOpen(true);
              }}
              onEditCustomTool={(tool) => {
                setEditingTool(tool);
                setModalOpen(true);
              }}
              onDeleteCustomTool={async (id) => {
                const preferences = await window.ultraHub.deleteCustomTool(id);
                setData((prev) => (prev ? { ...prev, preferences } : prev));
                showToast('已删除自定义应用');
              }}
              onClearNewBadge={async (id) => {
                const newToolIds = await window.ultraHub.clearNewToolBadge(id);
                setData((prev) => (prev ? { ...prev, newToolIds } : prev));
              }}
            />
          )}

          {tab === 'radar' && (
            <RadarView
              items={data.radarItems}
              hasApiKey={data.hasApiKey}
              geminiModel={data.settings.geminiModel}
              lastSyncAt={data.lastRadarSyncAt}
              onRefresh={async () => {
                const res = await window.ultraHub.refreshRadar({ summarize: true });
                setData((prev) =>
                  prev
                    ? { ...prev, radarItems: res.items, lastRadarSyncAt: res.lastRadarSyncAt }
                    : prev
                );
                if (res.errors.length > 0) {
                  showToast(`已拉取 ${res.totalFetched} 条（部分提示：${res.errors[0]}）`, 'error');
                } else {
                  showToast(
                    `刷新完成：共 ${res.totalFetched} 条，新增 ${res.newCount} 条，AI 解读 ${res.aiSummarizedCount} 条`
                  );
                }
              }}
              onSummarizeUnread={async () => {
                const res = await window.ultraHub.summarizeUnreadRadar();
                setData((prev) => (prev ? { ...prev, radarItems: res.items } : prev));
                if (!res.ok) {
                  const errMsg = res.error || '未能成功生成中文总结，请检查 API 配置。';
                  showToast(errMsg, 'error');
                  return { error: errMsg };
                }
                const parts: string[] = [];
                if (res.switchedFromModel && res.usedModel) {
                  parts.push(
                    `主模型 ${res.switchedFromModel} 临时拥堵，已自动切换 ${res.usedModel} 完成 ${res.summarized} 条中文总结`
                  );
                } else {
                  parts.push(`已完成 ${res.summarized} 条动态的中文总结`);
                }
                if (res.warning) {
                  parts.push(`（后续批次提示：${res.warning}）`);
                }
                const msg = parts.join('');
                showToast(msg);
                return res.switchedFromModel || res.warning ? { notice: msg } : {};
              }}
              onSummarizeSingle={async (itemId) => {
                const res = await window.ultraHub.summarizeSingleRadarItem(itemId);
                setData((prev) => (prev ? { ...prev, radarItems: res.items } : prev));
                if (!res.ok) {
                  const errMsg = res.error || '单条总结失败，请检查模型或 API Key。';
                  showToast(errMsg, 'error');
                  return { error: errMsg };
                }
                const notice =
                  res.switchedFromModel && res.usedModel
                    ? `主模型 ${res.switchedFromModel} 临时拥堵，已自动切换 ${res.usedModel} 完成该条解读`
                    : undefined;
                showToast(notice || '已完成该条动态的 Gemini 中文总结');
                return notice ? { notice } : {};
              }}
              onMarkRead={async (itemId) => {
                const radarItems = await window.ultraHub.markRadarRead(itemId);
                setData((prev) => (prev ? { ...prev, radarItems } : prev));
              }}
              onOpenSettings={() => setTab('settings')}
            />
          )}

          {tab === 'perks' && (
            <PerksView
              perks={data.catalog.monthlyPerks}
              ultraTier={data.settings.ultraTier}
              claimedPerks={data.claimedPerks}
              onChangeTier={(tier) => updateSettings({ ultraTier: tier })}
              onToggleClaimed={async (perkId, periodKey) => {
                const claimedPerks = await window.ultraHub.togglePerkClaimed(perkId, periodKey);
                setData((prev) => (prev ? { ...prev, claimedPerks } : prev));
              }}
            />
          )}

          {tab === 'settings' && (
            <SettingsView
              appVersion={data.appVersion}
              isPackaged={data.isPackaged}
              settings={data.settings}
              hasApiKey={data.hasApiKey}
              apiKeyPreview={data.apiKeyPreview}
              chromeInfo={data.chromeInfo}
              catalog={data.catalog}
              detectedApps={data.detectedApps}
              lastCatalogCheckAt={data.lastCatalogCheckAt}
              appUpdate={data.appUpdate}
              onUpdateSettings={updateSettings}
              onSaveApiKey={async (key) => {
                const res = await window.ultraHub.setApiKey(key);
                setData((prev) =>
                  prev ? { ...prev, hasApiKey: res.hasApiKey, apiKeyPreview: res.apiKeyPreview } : prev
                );
              }}
              onRescanLocal={handleRescanLocal}
              onCheckCatalogUpdate={async () => {
                const res = await window.ultraHub.checkCatalogUpdate();
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        catalog: res.catalog ?? prev.catalog,
                        newToolIds: res.newToolIds,
                        detectedApps: res.detectedApps,
                        lastCatalogCheckAt: res.lastCatalogCheckAt
                      }
                    : prev
                );
                return res.result;
              }}
              onCheckAppUpdate={async () => {
                const appUpdate = await window.ultraHub.checkAppUpdate();
                setData((prev) => (prev ? { ...prev, appUpdate } : prev));
              }}
              onDownloadAppUpdate={async () => {
                const appUpdate = await window.ultraHub.downloadAppUpdate();
                setData((prev) => (prev ? { ...prev, appUpdate } : prev));
              }}
              onInstallAppUpdate={async () => {
                await window.ultraHub.installAppUpdate();
              }}
            />
          )}
        </main>
      </div>

      {/* Custom Tool Modal */}
      <CustomToolModal
        open={modalOpen}
        editingTool={editingTool}
        onClose={() => setModalOpen(false)}
        onSave={async (tool) => {
          const { preferences, detectedApps } = await window.ultraHub.upsertCustomTool(tool);
          setData((prev) => (prev ? { ...prev, preferences, detectedApps } : prev));
          showToast(`已保存「${tool.name}」到工作台`);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl"
          style={
            toast.type === 'error'
              ? {
                  backgroundColor: 'var(--hub-card)',
                  borderColor: 'var(--hub-rose-border)',
                  color: 'var(--hub-rose-text)'
                }
              : {
                  backgroundColor: 'var(--hub-card)',
                  borderColor: 'var(--hub-blue-border)',
                  color: 'var(--hub-text)'
                }
          }
        >
          <Bell className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default App;
