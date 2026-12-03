import { Coffee, Play } from 'lucide-react';
import { formatMinutesSeconds, type PomodoroState } from '../lib/pomodoro';
import { ProgressRing } from './ProgressRing';

interface PomodoroOverlayProps {
  state: PomodoroState;
  focusMin: number;
  breakMin: number;
  onStartBreak: () => void;
  onSnooze: () => void;
  onEndBreak: () => void;
}

export function PomodoroOverlay({
  state,
  focusMin,
  breakMin,
  onStartBreak,
  onSnooze,
  onEndBreak,
}: PomodoroOverlayProps) {
  if (state.phase === 'focus') return null;

  if (state.phase === 'prompt') {
    const studiedMin = Math.max(1, Math.round(state.focusedSec / 60));
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pomodoro-prompt-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm p-0 sm:p-6"
      >
        <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[24px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] shadow-[var(--shadow-sheet)] p-6 pb-8 sm:p-7 space-y-5 safe-bottom">
          <div className="sm:hidden w-10 h-1 rounded-full bg-[var(--separator-strong)] mx-auto -mt-2 mb-1" />

          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[14px] bg-[var(--semantic-green-tint)] text-[var(--semantic-green)] inline-flex items-center justify-center shrink-0">
              <Coffee className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-medium text-[var(--label-secondary)] apple-numeric">
                番茄护眼提醒 · 已连续学习 {studiedMin} 分钟
              </div>
              <h2
                id="pomodoro-prompt-title"
                className="text-xl font-semibold tracking-tight text-[var(--label-primary)]"
              >
                连续专注满 {focusMin} 分钟，歇一歇吧
              </h2>
            </div>
          </div>

          <p className="text-sm text-[var(--label-secondary)] leading-relaxed">
            放下手机喝口水、看看窗外远景并活动肩颈。短暂休息 {breakMin} 分钟能帮助大脑固化刚刚做过的真题思路，不会限制你的练习量。
          </p>

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={onStartBreak}
              className="w-full min-h-[48px] px-5 py-3 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:scale-[0.98] transition-all apple-focus"
            >
              放下手机，休息 {breakMin} 分钟
            </button>
            <button
              type="button"
              onClick={onSnooze}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-[12px] text-sm font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] active:scale-[0.98] transition-all apple-focus"
            >
              正在冲刺，10 分钟后再提醒
            </button>
          </div>
        </div>
      </div>
    );
  }

  // phase === 'break'
  const totalBreakSec = Math.max(1, breakMin * 60);
  const elapsedRatio = 1 - state.breakRemainingSec / totalBreakSec;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pomodoro-break-title"
      className="fixed inset-0 z-50 bg-[var(--surface-canvas)] flex flex-col items-center justify-center p-6 safe-top safe-bottom"
    >
      <div className="max-w-sm w-full rounded-[24px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-8 text-center space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--semantic-green)]">
            休息放松中 · 不扣分不限题
          </div>
          <h2 id="pomodoro-break-title" className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
            喝口水，放松一下眼睛
          </h2>
        </div>

        <div className="flex justify-center py-2">
          <ProgressRing
            progress={elapsedRatio}
            size={156}
            strokeWidth={7}
            color="var(--semantic-green)"
          >
            <div className="text-center">
              <div className="text-3xl font-semibold font-mono text-[var(--label-primary)] apple-numeric">
                {formatMinutesSeconds(state.breakRemainingSec)}
              </div>
              <div className="text-xs text-[var(--label-tertiary)] mt-1">剩余休息</div>
            </div>
          </ProgressRing>
        </div>

        <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
          建议起身走动、远眺 6 米外景物 20 秒，倒计时结束后会自动恢复新一轮 {focusMin} 分钟计时。
        </p>

        <button
          type="button"
          onClick={onEndBreak}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[12px] text-sm font-semibold text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] active:scale-[0.98] transition-all apple-focus"
        >
          <Play className="w-4 h-4 fill-current text-[var(--accent)]" />
          休息好了，立即继续练习
        </button>
      </div>
    </div>
  );
}
