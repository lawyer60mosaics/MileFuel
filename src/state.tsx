import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { AppData, Dataset, Mode, initialData } from './model';
import { readState, writeState } from './storage';

const Context = createContext<{
  ready: boolean;
  error: string;
  mode: Mode;
  data: Dataset;
  change: (edit: (data: Dataset) => Dataset) => Promise<void>;
  switchMode: () => Promise<void>;
} | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => initialData(Platform.OS === 'web'));
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(state);
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    readState().then((saved) => {
      if (!mounted) return;
      latest.current = saved;
      setState(saved);
      setReady(true);
    }).catch(() => {
      if (mounted) setError('无法读取本机记录，请检查浏览器存储权限后重新打开。');
    });
    return () => { mounted = false; };
  }, []);

  function commit(edit: (current: AppData) => AppData) {
    const result = queue.current.then(async () => {
      const next = edit(latest.current);
      await writeState(next);
      latest.current = next;
      setState(next);
    });
    queue.current = result.catch(() => undefined);
    return result;
  }

  const mode = state.mode;
  const change = (edit: (data: Dataset) => Dataset) => commit((current) => ({
    ...current, [mode]: edit(current[mode]),
  }));
  const switchMode = () => commit((current) => ({
    ...current, mode: current.mode === 'demo' ? 'real' : 'demo',
  }));

  return <Context.Provider value={{ ready, error, mode, data: state[mode], change, switchMode }}>
    {children}
  </Context.Provider>;
}

export function useData() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing data provider');
  return value;
}

export function useAction() {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(operation: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try { await operation(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败，请重试。'); }
    finally { active.current = false; setBusy(false); }
  }
  return { busy, error, run, setError };
}
