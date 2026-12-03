import React from 'react';
import { CheckCircle2, Circle, ExternalLink, Gift, Sparkles } from 'lucide-react';
import type { MonthlyPerkItem, UltraPlanTier } from '../shared/types';

interface PerksViewProps {
  perks: MonthlyPerkItem[];
  ultraTier: UltraPlanTier;
  claimedPerks: Record<string, string>;
  onChangeTier: (tier: UltraPlanTier) => Promise<void>;
  onToggleClaimed: (perkId: string, periodKey: string) => Promise<void>;
}

export function getCurrentPeriodKey(frequency: 'monthly' | 'once'): string {
  if (frequency === 'once') return 'done';
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const PerksView: React.FC<PerksViewProps> = ({
  perks,
  ultraTier,
  claimedPerks,
  onChangeTier,
  onToggleClaimed
}) => {
  const nowMonth = getCurrentPeriodKey('monthly');

  return (
    <div className="space-y-6">
      {/* Tier Summary Card */}
      <div className="rounded-2xl border border-[var(--hub-border)] bg-[var(--hub-card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5" style={{ color: 'var(--hub-amber-text)' }} />
              <h2 className="text-lg font-bold">当前月份权益配额与打卡</h2>
            </div>
            <p className="text-sm text-[var(--hub-muted)] mt-1">
              周期：<span className="font-mono font-semibold text-[var(--hub-text)]">{nowMonth}</span> · 月度打卡会在次月 1 号自动重置提醒，避免浪费免费额度与积分。
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] p-1">
            {(
              [
                ['ultra-5x', 'Ultra 5x 档位'],
                ['ultra-20x', 'Ultra 20x 档位']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => void onChangeTier(val)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                  ultraTier === val
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-[var(--hub-muted)] hover:text-[var(--hub-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Highlight Numbers */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-5">
          {[
            {
              label: 'AI / Antigravity 配额',
              value: ultraTier === 'ultra-20x' ? 'Pro 的 20 倍' : 'Pro 的 5 倍'
            },
            {
              label: '每月 Gemini API 额度',
              value: ultraTier === 'ultra-20x' ? '$100 / 月' : '$40 / 月'
            },
            {
              label: 'Google Flow 创作积分',
              value: ultraTier === 'ultra-20x' ? '25,000 / 月' : '10,000 / 月'
            },
            {
              label: 'Colab GPU 计算单元',
              value: ultraTier === 'ultra-20x' ? '2,000 / 月' : '1,000 / 月'
            },
            {
              label: '云盘 + YouTube 家庭版',
              value: ultraTier === 'ultra-20x' ? '30 TB · 6 人共享' : '20 TB · 6 人共享'
            }
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-input)] px-3.5 py-3"
            >
              <div className="text-xs text-[var(--hub-subtle)]">{stat.label}</div>
              <div className="text-base font-bold mt-1" style={{ color: 'var(--hub-amber-text)' }}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Checklist */}
      <div className="space-y-3.5">
        {perks.map((perk) => {
          const periodKey = getCurrentPeriodKey(perk.frequency);
          const isClaimed = claimedPerks[perk.id] === periodKey;
          const quotaText = ultraTier === 'ultra-20x' ? perk.ultra20xQuota : perk.ultra5xQuota;

          return (
            <div
              key={perk.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 transition"
              style={
                isClaimed
                  ? {
                      backgroundColor: 'var(--hub-emerald-bg)',
                      borderColor: 'var(--hub-emerald-border)'
                    }
                  : {
                      backgroundColor: 'var(--hub-card)',
                      borderColor: 'var(--hub-border)'
                    }
              }
            >
              <div className="flex items-start gap-3.5 flex-1 min-w-[260px]">
                <button
                  type="button"
                  onClick={() => void onToggleClaimed(perk.id, periodKey)}
                  className="mt-0.5 transition"
                  style={{ color: isClaimed ? 'var(--hub-emerald-text)' : 'var(--hub-subtle)' }}
                >
                  {isClaimed ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : (
                    <Circle className="w-6 h-6" />
                  )}
                </button>

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className={`text-base font-bold ${
                        isClaimed ? 'line-through text-[var(--hub-subtle)]' : ''
                      }`}
                    >
                      {perk.title}
                    </h3>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1"
                      style={{
                        backgroundColor: 'var(--hub-amber-bg)',
                        borderColor: 'var(--hub-amber-border)',
                        color: 'var(--hub-amber-text)'
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      {quotaText}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-xs bg-[var(--hub-hover)] text-[var(--hub-muted)]">
                      {perk.frequency === 'monthly' ? '每月必看' : '一次性配置'}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--hub-muted)] mt-1.5 leading-relaxed">
                    {perk.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void onToggleClaimed(perk.id, periodKey)}
                  className="rounded-xl border border-[var(--hub-border)] bg-[var(--hub-card)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--hub-hover)]"
                >
                  {isClaimed ? '取消打卡' : '标记已核对'}
                </button>
                <button
                  type="button"
                  onClick={() => void window.ultraHub.openExternalUrl(perk.actionUrl, true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-sm font-semibold"
                >
                  <ExternalLink className="w-4 h-4" />
                  {perk.actionLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
