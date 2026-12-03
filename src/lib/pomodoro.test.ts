import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPomodoroState,
  endBreakEarly,
  formatMinutesSeconds,
  snoozePrompt,
  startBreak,
  tickPomodoro,
} from './pomodoro';

test('tickPomodoro accumulates focus seconds and triggers rest prompt at 40 minutes', () => {
  const t0 = 1_700_000_000_000;
  let st = createPomodoroState(40, t0);
  const cfg = { enabled: true, focusMin: 40, breakMin: 15 };

  st = tickPomodoro(st, cfg, { deltaSec: 2399, now: t0 + 10_000, isVisible: true });
  assert.equal(st.phase, 'focus');
  assert.equal(st.focusedSec, 2399);

  st = tickPomodoro(st, cfg, { deltaSec: 1, now: t0 + 11_000, isVisible: true });
  assert.equal(st.phase, 'prompt');
  assert.equal(st.focusedSec, 2400);
});

test('tickPomodoro pauses when tab is hidden or user is idle beyond threshold', () => {
  const t0 = 1_700_000_000_000;
  const st0 = createPomodoroState(40, t0);
  const cfg = { enabled: true, focusMin: 40, breakMin: 15, idleLimitSec: 180 };

  const hidden = tickPomodoro(st0, cfg, { deltaSec: 30, now: t0 + 30_000, isVisible: false });
  assert.equal(hidden.focusedSec, 0);

  const idle = tickPomodoro(st0, cfg, { deltaSec: 30, now: t0 + 200_000, isVisible: true });
  assert.equal(idle.focusedSec, 0);
});

test('snoozePrompt extends next prompt by 10 minutes without resetting focused time', () => {
  const t0 = 1_700_000_000_000;
  let st = createPomodoroState(40, t0);
  const cfg = { enabled: true, focusMin: 40, breakMin: 15 };

  st = tickPomodoro(st, cfg, { deltaSec: 2400, now: t0 + 5_000, isVisible: true });
  assert.equal(st.phase, 'prompt');

  st = snoozePrompt(st, 10, t0 + 6_000);
  assert.equal(st.phase, 'focus');
  assert.equal(st.focusedSec, 2400);
  assert.equal(st.nextPromptAtSec, 3000);
});

test('break countdown completes cycle and resets focus timer cleanly', () => {
  const t0 = 1_700_000_000_000;
  let st = createPomodoroState(40, t0);
  const cfg = { enabled: true, focusMin: 40, breakMin: 15 };

  st = startBreak(st, 15, t0);
  assert.equal(st.phase, 'break');
  assert.equal(st.breakRemainingSec, 900);

  st = tickPomodoro(st, cfg, { deltaSec: 900, now: t0 + 900_000, isVisible: true });
  assert.equal(st.phase, 'focus');
  assert.equal(st.focusedSec, 0);
  assert.equal(st.completedCycles, 1);

  const early = endBreakEarly(startBreak(st, 15, t0), 40, t0 + 5000);
  assert.equal(early.phase, 'focus');
  assert.equal(early.breakRemainingSec, 0);
  assert.equal(formatMinutesSeconds(754), '12:34');
});
