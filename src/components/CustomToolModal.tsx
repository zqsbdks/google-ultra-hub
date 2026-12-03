import React, { useEffect, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import type { CatalogTool, LaunchKind, TierBadge, ToolCategory } from '../shared/types';
import { CATEGORY_META } from './toolMeta';

interface CustomToolModalProps {
  open: boolean;
  editingTool?: CatalogTool | null;
  onClose: () => void;
  onSave: (tool: CatalogTool) => Promise<void>;
}

const ACCENT_PRESETS = ['#4285F4', '#A855F7', '#10B981', '#EC4899', '#F59E0B', '#06B6D4'];

export const CustomToolModal: React.FC<CustomToolModalProps> = ({
  open,
  editingTool,
  onClose,
  onSave
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<ToolCategory>('dev');
  const [launchKind, setLaunchKind] = useState<LaunchKind>('local');
  const [url, setUrl] = useState('');
  const [localExePath, setLocalExePath] = useState('');
  const [tier, setTier] = useState<TierBadge>('free');
  const [ultraNote, setUltraNote] = useState('');
  const [accentColor, setAccentColor] = useState('#4285F4');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTool) {
      setName(editingTool.name);
      setSubtitle(editingTool.subtitle);
      setCategory(editingTool.category);
      setLaunchKind(editingTool.launchKind);
      setUrl(editingTool.url || '');
      setLocalExePath(editingTool.localExePath || '');
      setTier(editingTool.tier);
      setUltraNote(editingTool.ultra20xNote || editingTool.ultra5xNote || '');
      setAccentColor(editingTool.accentColor || '#4285F4');
    } else {
      setName('');
      setSubtitle('');
      setCategory('dev');
      setLaunchKind('local');
      setUrl('');
      setLocalExePath('');
      setTier('free');
      setUltraNote('');
      setAccentColor('#4285F4');
    }
    setError('');
  }, [open, editingTool]);

  if (!open) return null;

  const handleBrowse = async () => {
    const selected = await window.ultraHub.pickLocalExecutable();
    if (selected) {
      setLocalExePath(selected);
      if (!name.trim()) {
        const fileBase = selected.split(/[\\/]/).pop()?.replace(/\.(exe|lnk|bat|cmd)$/i, '') || '';
        setName(fileBase);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('请填写工具名称。');
      return;
    }
    if ((launchKind === 'local' || launchKind === 'hybrid') && !localExePath.trim()) {
      setError('请选择或填写本地程序路径（.exe 或 .lnk）。');
      return;
    }
    if ((launchKind === 'web' || launchKind === 'hybrid') && !url.trim()) {
      setError('请填写网页地址（例如 https://...）。');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const tool: CatalogTool = {
        id: editingTool?.id || `custom-${Date.now()}`,
        name: name.trim(),
        subtitle: subtitle.trim() || '自定义添加的工作台工具',
        category,
        launchKind,
        url: launchKind !== 'local' ? url.trim() : undefined,
        localExePath: launchKind !== 'web' ? localExePath.trim() : undefined,
        tier,
        ultra5xNote: tier !== 'free' && ultraNote.trim() ? ultraNote.trim() : undefined,
        ultra20xNote: tier !== 'free' && ultraNote.trim() ? ultraNote.trim() : undefined,
        icon: launchKind === 'local' ? 'Cpu' : 'Globe',
        accentColor,
        isCustom: true
      };
      await onSave(tool);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--hub-border)]">
          <h2 className="text-lg font-bold">
            {editingTool ? '编辑自定义应用' : '添加本地软件 / 自定义网页工具'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--hub-muted)] hover:bg-[var(--hub-hover)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-sm">
          <div>
            <label className="block text-xs text-[var(--hub-muted)] mb-1.5">启动类型</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['local', '本地客户端 (.exe)'],
                  ['web', '网页工具 (URL)'],
                  ['hybrid', '混合 (本地 + 网页)']
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLaunchKind(val)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium transition ${
                    launchKind === val
                      ? 'border-blue-500 bg-blue-500/15 text-blue-400'
                      : 'border-[var(--hub-border)] text-[var(--hub-muted)] hover:border-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">名称 *</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：Google Antigravity"
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">所属分类</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ToolCategory)}
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              >
                {Object.entries(CATEGORY_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--hub-muted)] mb-1">一句话说明</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="简短描述它的用途，方便一眼识别"
              className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          {(launchKind === 'local' || launchKind === 'hybrid') && (
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">
                本地程序路径 (.exe / .lnk) *
              </label>
              <div className="flex gap-2">
                <input
                  value={localExePath}
                  onChange={(e) => setLocalExePath(e.target.value)}
                  placeholder="C:\...\App.exe"
                  className="flex-1 rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-xs font-mono focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleBrowse}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hub-border)] px-3 py-2 text-xs hover:bg-white/10"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  浏览选择
                </button>
              </div>
            </div>
          )}

          {(launchKind === 'web' || launchKind === 'hybrid') && (
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">网页地址 *</label>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-xs font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">会员属性标签</label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as TierBadge)}
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              >
                <option value="free">基础 / 自用工具</option>
                <option value="ultra-boost">Ultra 提额增强</option>
                <option value="ultra-included">Ultra 会员赠送</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">卡片标识色</label>
              <div className="flex items-center gap-2 pt-1.5">
                {ACCENT_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    className={`w-6 h-6 rounded-full border-2 transition ${
                      accentColor === c ? 'border-white scale-110' : 'border-transparent opacity-70'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          {tier !== 'free' && (
            <div>
              <label className="block text-xs text-[var(--hub-muted)] mb-1">Ultra 权益备注</label>
              <input
                value={ultraNote}
                onChange={(e) => setUltraNote(e.target.value)}
                placeholder="例如：享受 Ultra 20x 配额"
                className="w-full rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--hub-border)] px-4 py-2 text-xs hover:bg-white/10"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-xs font-medium disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存应用'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
