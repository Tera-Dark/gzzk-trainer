import { useEffect, useState } from 'react';
import * as db from '../lib/db';

export function useStore() {
  const [state, setState] = useState(() => db.getState());
  useEffect(() => {
    return db.subscribe(() => setState(db.getState()));
  }, []);
  return state;
}

export function useThemeSync(theme: 'light' | 'dark' | 'system') {
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };
    apply();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [theme]);
}
