export type PomodoroPhase = 'focus' | 'prompt' | 'break';

export interface PomodoroState {
  phase: PomodoroPhase;
  focusedSec: number;
  nextPromptAtSec: number;
  breakRemainingSec: number;
  lastActivityAt: number;
  completedCycles: number;
}

export interface PomodoroConfig {
  enabled: boolean;
  focusMin: number;
  breakMin: number;
  idleLimitSec?: number;
}

export function createPomodoroState(focusMin: number, now = Date.now()): PomodoroState {
  return {
    phase: 'focus',
    focusedSec: 0,
    nextPromptAtSec: Math.max(1, focusMin) * 60,
    breakRemainingSec: 0,
    lastActivityAt: now,
    completedCycles: 0,
  };
}

/**
 * 每秒推进一次连续学习状态机：
 * - focus 阶段：仅在开启功能、页面可见且未超过静置阈值（默认 3 分钟）时累加连续学习秒数
 * - 达到 nextPromptAtSec 自动进入 prompt 阶段（温和提醒休息）
 * - break 阶段：倒计时结束自动回到新一轮 focus
 */
export function tickPomodoro(
  state: PomodoroState,
  config: PomodoroConfig,
  opts: { deltaSec?: number; now: number; isVisible: boolean }
): PomodoroState {
  if (!config.enabled) return state;
  const delta = Math.max(1, opts.deltaSec ?? 1);
  const idleLimitMs = (config.idleLimitSec ?? 180) * 1000;

  if (state.phase === 'break') {
    const nextRem = Math.max(0, state.breakRemainingSec - delta);
    if (nextRem === 0) {
      return {
        phase: 'focus',
        focusedSec: 0,
        nextPromptAtSec: Math.max(1, config.focusMin) * 60,
        breakRemainingSec: 0,
        lastActivityAt: opts.now,
        completedCycles: state.completedCycles + 1,
      };
    }
    return {
      ...state,
      breakRemainingSec: nextRem,
    };
  }

  if (state.phase === 'prompt') {
    return state;
  }

  // focus phase
  if (!opts.isVisible) return state;
  if (opts.now - state.lastActivityAt > idleLimitMs) return state;

  const nextFocused = state.focusedSec + delta;
  if (nextFocused >= state.nextPromptAtSec) {
    return {
      ...state,
      focusedSec: nextFocused,
      phase: 'prompt',
    };
  }

  return {
    ...state,
    focusedSec: nextFocused,
  };
}

export function startBreak(state: PomodoroState, breakMin: number, now = Date.now()): PomodoroState {
  return {
    ...state,
    phase: 'break',
    breakRemainingSec: Math.max(1, breakMin) * 60,
    lastActivityAt: now,
  };
}

export function snoozePrompt(state: PomodoroState, snoozeMin = 10, now = Date.now()): PomodoroState {
  return {
    ...state,
    phase: 'focus',
    nextPromptAtSec: state.focusedSec + Math.max(1, snoozeMin) * 60,
    lastActivityAt: now,
  };
}

export function endBreakEarly(state: PomodoroState, focusMin: number, now = Date.now()): PomodoroState {
  return {
    ...state,
    phase: 'focus',
    focusedSec: 0,
    nextPromptAtSec: Math.max(1, focusMin) * 60,
    breakRemainingSec: 0,
    lastActivityAt: now,
  };
}

export function formatMinutesSeconds(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
