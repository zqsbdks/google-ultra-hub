import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderSync,
  Github,
  KeyRound,
  Laptop,
  RefreshCw,
  Rocket,
  Shield,
  Sparkles,
  Type
} from 'lucide-react';
import type {
  AppSettings,
  AppUpdateState,
  CatalogData,
  CatalogUpdateResult,
  ChromeDetectionInfo,
  DetectedAppStatus,
  FontSizePreset
} from '../shared/types';

interface SettingsViewProps {
  appVersion: string;
  isPackaged: boolean;
  settings: AppSettings;
  hasApiKey: boolean;
  apiKeyPreview: string;
  chromeInfo: ChromeDetectionInfo;
  catalog: CatalogData;
  detectedApps: Record<string, DetectedAppStatus>;
  lastCatalogCheckAt: string | null;
  appUpdate: AppUpdateState;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveApiKey: (key: string) => Promise<void>;
  onRescanLocal: () => Promise<void>;
  onCheckCatalogUpdate: () => Promise<CatalogUpdateResult>;
  onCheckAppUpdate: () => Promise<void>;
  onDownloadAppUpdate: () => Promise<void>;
  onInstallAppUpdate: () => Promise<void>;
}

const FONT_OPTIONS: Array<{ value: FontSizePreset; label: string; desc: string }> = [
  { value: 'small', label: '小号', desc: '14px · 紧凑' },
  { value: 'medium', label: '标准', desc: '16px · 默认' },
  { value: 'large', label: '大号', desc: '18px · 舒适' },
  { value: 'xlarge', label: '超大', desc: '20px · 高清' }
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  appVersion,
  isPackaged,
  settings,
  hasApiKey,
  apiKeyPreview,
  chromeInfo,
  catalog,
  detectedApps,
  lastCatalogCheckAt,
  appUpdate,
  onUpdateSettings,
  onSaveApiKey,
  onRescanLocal,
  onCheckCatalogUpdate,
  onCheckAppUpdate,
  onDownloadAppUpdate,
  onInstallAppUpdate
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [keyStatus, setKeyStatus] = useState('');
  const [availableModels, setAvailableModels] = useState<
    Array<{ id: string; displayName: string }>
  >([]);
  const [testingKey, setTestingKey] = useState(false);

  const [githubOwner, setGithubOwner] = useState(settings.githubOwner);
  const [githubRepo, setGithubRepo] = useState(settings.githubRepo);
  const [githubBranch, setGithubBranch] = useState(settings.githubBranch || 'main');
  const [customCatalogUrl, setCustomCatalogUrl] = useState(settings.customCatalogUrl);
  const [catalogMsg, setCatalogMsg] = useState('');
  const [checkingCatalog, setCheckingCatalog] = useState(false);

  const [shortcutInput, setShortcutInput] = useState(settings.globalShortcut);

  const installedLocalCount = Object.values(detectedApps).filter((d) => d.installed).length;

  const handleTestAndLoadModels = async () => {
    setTestingKey(true);
    setKeyStatus('');
    try {
      const res = await window.ultraHub.testGeminiModels(apiKeyInput.trim() || undefined);
      if (res.ok) {
        setAvailableModels(res.models);
        if (res.models.length > 0 && !res.models.some((m) => m.id === settings.geminiModel)) {
          await onUpdateSettings({ geminiModel: res.models[0].id });
        }
        setKeyStatus(`连接成功！已加载 ${res.models.length} 个可用 Gemini 模型。`);
      } else {
        setKeyStatus(`连接失败：${res.error}`);
      }
    } finally {
      setTestingKey(false);
    }
  };

  const handleSaveKey = async () => {
    await onSaveApiKey(apiKeyInput);
    setApiKeyInput('');
    setKeyStatus('API Key 已通过 Windows DPAPI 安全加密保存。');
  };

  const handleClearKey = async () => {
    await onSaveApiKey('');
    setApiKeyInput('');
    setKeyStatus('已清除本地保存的 API Key。');
  };

  const handleSaveGithubAndCheckCatalog = async () => {
    await onUpdateSettings({
      githubOwner: githubOwner.trim(),
      githubRepo: githubRepo.trim(),
      githubBranch: githubBranch.trim() || 'main',
      customCatalogUrl: customCatalogUrl.trim()
    });
    setCheckingCatalog(true);
    try {
      const res = await onCheckCatalogUpdate();
      setCatalogMsg(res.message);
    } finally {
      setCheckingCatalog(false);
    }
  };

  const handleCheckSoftwareUpdate = async () => {
    await onUpdateSettings({
      githubOwner: githubOwner.trim(),
      githubRepo: githubRepo.trim(),
      githubBranch: githubBranch.trim() || 'main',
      customCatalogUrl: customCatalogUrl.trim()
    });
    await onCheckAppUpdate();
  };

  const toggleFeed = async (feedId: string) => {
    const disabled = new Set(settings.disabledFeedIds);
    if (disabled.has(feedId)) {
      disabled.delete(feedId);
    } else {
      disabled.add(feedId);
    }
    await onUpdateSettings({ disabledFeedIds: [...disabled] });
  };

  const modelOptions = availableModels.length
    ? availableModels
    : [
        { id: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash（日常雷达总结推荐）' },
        { id: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen（快速高效）' },
        { id: 'gemini-3.5-flash', displayName: 'Gemini 3.5 Flash' },
        { id: 'gemini-4-argon', displayName: 'Gemini 4 Argon（旗舰深度）' },
        { id: 'gemini-4-neon', displayName: 'Gemini 4 Neon' }
      ];

  return (
    <div className="space-y-6 max-w-5xl">
      {/* 1. Plan, Font Size & Appearance */}
      <section className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5 space-y-5">
        <h3 className="text-base font-bold flex items-center gap-2">
          <Sparkles className="w-5 h-5" style={{ color: 'var(--hub-amber-text)' }} />
          Ultra 会员档位、字体大小与外观
        </h3>

        {/* Font Size Selector */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-medium flex items-center gap-1.5 text-[var(--hub-text)]">
              <Type className="w-4 h-4" style={{ color: 'var(--hub-blue-text)' }} />
              全局字体大小
            </label>
            <span className="text-xs text-[var(--hub-subtle)]">
              也可使用顶部栏「-A / A+」或快捷键 Ctrl + / - / 0 随时调节
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {FONT_OPTIONS.map((opt) => {
              const active = (settings.fontSize ?? 'medium') === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void onUpdateSettings({ fontSize: opt.value })}
                  className="px-3.5 py-2.5 rounded-xl border text-left transition"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--hub-blue-bg)',
                          borderColor: 'var(--hub-blue-border)',
                          color: 'var(--hub-blue-text)'
                        }
                      : {
                          backgroundColor: 'var(--hub-input)',
                          borderColor: 'var(--hub-border)',
                          color: 'var(--hub-muted)'
                        }
                  }
                >
                  <div className="text-sm font-bold">{opt.label}</div>
                  <div className="text-xs opacity-80">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-2">
              你的 Ultra 订阅档位
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['ultra-5x', 'Ultra 5x (20TB / $40)'],
                  ['ultra-20x', 'Ultra 20x (30TB / $100)']
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => void onUpdateSettings({ ultraTier: val })}
                  className="px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition"
                  style={
                    settings.ultraTier === val
                      ? {
                          backgroundColor: 'var(--hub-amber-bg)',
                          borderColor: 'var(--hub-amber-border)',
                          color: 'var(--hub-amber-text)'
                        }
                      : {
                          backgroundColor: 'var(--hub-input)',
                          borderColor: 'var(--hub-border)',
                          color: 'var(--hub-muted)'
                        }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-2">
              主题外观
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['dark', '深色护眼主题'],
                  ['light', '浅色清爽主题']
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => void onUpdateSettings({ theme: val })}
                  className="px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition"
                  style={
                    settings.theme === val
                      ? {
                          backgroundColor: 'var(--hub-blue-bg)',
                          borderColor: 'var(--hub-blue-border)',
                          color: 'var(--hub-blue-text)'
                        }
                      : {
                          backgroundColor: 'var(--hub-input)',
                          borderColor: 'var(--hub-border)',
                          color: 'var(--hub-muted)'
                        }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Launch Engine & Chrome Profile */}
      <section className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Laptop className="w-5 h-5" style={{ color: 'var(--hub-emerald-text)' }} />
            Chrome 启动引擎与本地客户端扫描（方案 B）
          </h3>
          <button
            type="button"
            onClick={() => void onRescanLocal()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--hub-hover)]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新扫描本地软件 ({installedLocalCount} 个已就绪)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
              Chrome 账号配置 (Profile)
            </label>
            <select
              value={settings.chromeProfile}
              onChange={(e) => void onUpdateSettings({ chromeProfile: e.target.value })}
              className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 text-sm"
            >
              {chromeInfo.profiles.map((p) => (
                <option key={p.directory} value={p.directory}>
                  {p.name} {p.email ? `(${p.email})` : ''} [{p.directory}]
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[var(--hub-subtle)] truncate">
              检测到浏览器：{chromeInfo.chromePath || chromeInfo.edgePath || '未找到 Chrome（将用默认浏览器）'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
              网页工具默认打开形态
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['chrome-app', 'Chrome 独立 App 窗'],
                  ['browser', '系统默认浏览器标签']
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => void onUpdateSettings({ defaultWebMode: val })}
                  className="px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition"
                  style={
                    settings.defaultWebMode === val
                      ? {
                          backgroundColor: 'var(--hub-blue-bg)',
                          borderColor: 'var(--hub-blue-border)',
                          color: 'var(--hub-blue-text)'
                        }
                      : {
                          backgroundColor: 'var(--hub-input)',
                          borderColor: 'var(--hub-border)',
                          color: 'var(--hub-muted)'
                        }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Gemini API Radar Settings */}
      <section className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold flex items-center gap-2">
            <KeyRound className="w-5 h-5" style={{ color: 'var(--hub-blue-text)' }} />
            Gemini API 智能雷达（自动中文翻译与福利筛选）
          </h3>
          <button
            type="button"
            onClick={() => void window.ultraHub.openExternalUrl('https://aistudio.google.com/', true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
            style={{ color: 'var(--hub-blue-text)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            去 AI Studio 领每月免费额度 & Key
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
              Gemini API Key {hasApiKey ? `(当前已加密保存：${apiKeyPreview})` : '(未配置)'}
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={hasApiKey ? '输入新 Key 覆盖保存，或直接点右侧测试' : '粘贴 AQ... 或 AIza... 开头的 Gemini API Key'}
                className="flex-1 min-w-[240px] rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 font-mono text-sm"
              />
              <button
                type="button"
                onClick={handleSaveKey}
                disabled={!apiKeyInput.trim()}
                className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 text-xs font-semibold disabled:opacity-40"
              >
                加密保存
              </button>
              <button
                type="button"
                onClick={handleTestAndLoadModels}
                disabled={testingKey || (!apiKeyInput.trim() && !hasApiKey)}
                className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 text-xs font-semibold hover:bg-[var(--hub-hover)] disabled:opacity-40"
              >
                {testingKey ? '测试中...' : '测试并拉取模型列表'}
              </button>
              {hasApiKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold hover:bg-[var(--hub-hover)]"
                  style={{
                    borderColor: 'var(--hub-rose-border)',
                    color: 'var(--hub-rose-text)'
                  }}
                >
                  清除
                </button>
              )}
            </div>
            {keyStatus && (
              <p className="mt-2 text-xs font-medium" style={{ color: 'var(--hub-emerald-text)' }}>
                {keyStatus}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
                摘要模型
              </label>
              <select
                value={settings.geminiModel}
                onChange={(e) => void onUpdateSettings({ geminiModel: e.target.value })}
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2.5 text-xs"
              >
                {modelOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
                后台自动抓取频率
              </label>
              <select
                value={settings.radarAutoSyncMinutes}
                onChange={(e) =>
                  void onUpdateSettings({ radarAutoSyncMinutes: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2.5 text-xs"
              >
                <option value={30}>每 30 分钟</option>
                <option value={60}>每 1 小时（推荐）</option>
                <option value={180}>每 3 小时</option>
                <option value={720}>每 12 小时</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
                Windows 弹窗提醒级别
              </label>
              <select
                value={settings.notifyLevel}
                onChange={(e) =>
                  void onUpdateSettings({
                    notifyLevel: e.target.value as AppSettings['notifyLevel']
                  })
                }
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2.5 text-xs"
              >
                <option value="high">仅新模型 / Ultra 福利 / 重磅工具（推荐）</option>
                <option value="all">所有官方新文章</option>
                <option value="off">关闭系统弹窗</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-2">
              订阅的谷歌官方源
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {catalog.feeds.map((feed) => {
                const enabled = !settings.disabledFeedIds.includes(feed.id);
                return (
                  <button
                    key={feed.id}
                    type="button"
                    onClick={() => void toggleFeed(feed.id)}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition"
                    style={
                      enabled
                        ? {
                            backgroundColor: 'var(--hub-blue-bg)',
                            borderColor: 'var(--hub-blue-border)'
                          }
                        : {
                            backgroundColor: 'var(--hub-input)',
                            borderColor: 'var(--hub-border)',
                            opacity: 0.65
                          }
                    }
                  >
                    <div>
                      <div className="font-semibold text-sm">{feed.name}</div>
                      <div className="text-xs text-[var(--hub-subtle)]">{feed.category}</div>
                    </div>
                    <CheckCircle2
                      className="w-5 h-5 shrink-0"
                      style={{ color: enabled ? 'var(--hub-blue-text)' : 'var(--hub-subtle)' }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. GitHub Dual Auto-Update Center */}
      <section className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Github className="w-5 h-5" style={{ color: 'var(--hub-blue-text)' }} />
            GitHub 双层自动更新中心
          </h3>
          <span className="text-xs text-[var(--hub-subtle)] font-mono">
            软件 v{appVersion} · 清单 v{catalog.catalogVersion}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[var(--hub-subtle)] mb-1.5">
              GitHub 用户名 (owner)
            </label>
            <input
              value={githubOwner}
              onChange={(e) => setGithubOwner(e.target.value)}
              placeholder="例如：zhangsan"
              className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-[var(--hub-subtle)] mb-1.5">
              GitHub 仓库名 (repo)
            </label>
            <input
              value={githubRepo}
              onChange={(e) => setGithubRepo(e.target.value)}
              placeholder="例如：google-ultra-hub"
              className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-[var(--hub-subtle)] mb-1.5">
              分支 (branch)
            </label>
            <input
              value={githubBranch}
              onChange={(e) => setGithubBranch(e.target.value)}
              placeholder="main"
              className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 font-mono text-sm"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-semibold text-[var(--hub-subtle)] mb-1.5">
            （可选）自定义清单 JSON 地址（留空则自动拼 GitHub Raw 地址）
          </label>
          <input
            value={customCatalogUrl}
            onChange={(e) => setCustomCatalogUrl(e.target.value)}
            placeholder="https://raw.githubusercontent.com/<owner>/<repo>/main/catalog/catalog.json"
            className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2.5 font-mono text-xs"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
          {/* Layer 1: Catalog Hot Update */}
          <div className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                <FolderSync className="w-4 h-4" style={{ color: 'var(--hub-emerald-text)' }} />
                ① 全家桶清单热更新（免重装）
              </span>
              <button
                type="button"
                onClick={handleSaveGithubAndCheckCatalog}
                disabled={checkingCatalog}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {checkingCatalog ? '检查中...' : '保存并检查清单'}
              </button>
            </div>
            <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
              谷歌发布新工具或改名时，只需更新 GitHub 上的 <code>catalog/catalog.json</code>，桌面端自动同步并标 NEW，不覆盖你的个人定制。
              {lastCatalogCheckAt ? `（上次检查：${lastCatalogCheckAt.slice(0, 16).replace('T', ' ')}）` : ''}
            </p>
            {catalogMsg && (
              <p className="text-xs font-medium" style={{ color: 'var(--hub-emerald-text)' }}>
                {catalogMsg}
              </p>
            )}
          </div>

          {/* Layer 2: App Auto Update */}
          <div className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold flex items-center gap-1.5">
                <Rocket className="w-4 h-4" style={{ color: 'var(--hub-blue-text)' }} />
                ② 软件本体自动更新 (.exe)
              </span>
              <div className="flex items-center gap-1.5">
                {appUpdate.status === 'available' && isPackaged && (
                  <button
                    type="button"
                    onClick={() => void onDownloadAppUpdate()}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 text-slate-950 font-semibold px-3 py-1.5 text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    下载 v{appUpdate.availableVersion}
                  </button>
                )}
                {appUpdate.status === 'available' && !isPackaged && appUpdate.releaseUrl && (
                  <button
                    type="button"
                    onClick={() => void window.ultraHub.openExternalUrl(appUpdate.releaseUrl!, false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 text-slate-950 font-semibold px-3 py-1.5 text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    打开发布页
                  </button>
                )}
                {appUpdate.status === 'downloaded' && (
                  <button
                    type="button"
                    onClick={() => void onInstallAppUpdate()}
                    className="rounded-lg bg-emerald-500 text-slate-950 font-semibold px-3 py-1.5 text-xs"
                  >
                    立即重启并更新
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCheckSoftwareUpdate}
                  disabled={appUpdate.status === 'checking' || appUpdate.status === 'downloading'}
                  className="rounded-lg bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {appUpdate.status === 'checking' ? '检查中...' : '检查新版'}
                </button>
              </div>
            </div>
            <p className="text-xs text-[var(--hub-muted)] leading-relaxed">
              {appUpdate.message ||
                '通过 GitHub Releases 自动检查并下载新版本安装包；仓库已内置 GitHub Actions 自动打包工作流。'}
            </p>
            {appUpdate.status === 'downloading' && typeof appUpdate.progressPercent === 'number' && (
              <div className="w-full h-2 rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all"
                  style={{ width: `${appUpdate.progressPercent}%` }}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. System Integration */}
      <section className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5 space-y-4">
        <h3 className="text-base font-bold flex items-center gap-2">
          <Shield className="w-5 h-5" style={{ color: 'var(--hub-blue-text)' }} />
          桌面托盘与系统快捷键
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold text-[var(--hub-subtle)] mb-1.5">
              全局呼出/隐藏快捷键
            </label>
            <div className="flex gap-2">
              <input
                value={shortcutInput}
                onChange={(e) => setShortcutInput(e.target.value)}
                placeholder="Alt+G"
                className="flex-1 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => void onUpdateSettings({ globalShortcut: shortcutInput.trim() })}
                className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--hub-hover)]"
              >
                应用
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-4 py-3 cursor-pointer text-xs font-medium">
            <span>关闭窗口时最小化到右下角托盘</span>
            <input
              type="checkbox"
              checked={settings.closeToTray}
              onChange={(e) => void onUpdateSettings({ closeToTray: e.target.checked })}
              className="accent-blue-500 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-4 py-3 cursor-pointer text-xs font-medium">
            <span>开机自动启动（打包版生效）</span>
            <input
              type="checkbox"
              checked={settings.launchAtStartup}
              onChange={(e) => void onUpdateSettings({ launchAtStartup: e.target.checked })}
              className="accent-blue-500 w-4 h-4"
            />
          </label>
        </div>
      </section>
    </div>
  );
};
