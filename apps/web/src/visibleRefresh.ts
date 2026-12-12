export function watchVisibleRefresh(load: (signal: AbortSignal) => Promise<void>, intervalMs?: number) {
  const controller = new AbortController();
  let running = false;

  async function refresh() {
    if (running || document.visibilityState !== 'visible' || controller.signal.aborted) return;
    running = true;
    try {
      await load(controller.signal);
    } finally {
      running = false;
    }
  }

  const refreshVisible = () => { void refresh(); };
  refreshVisible();
  window.addEventListener('focus', refreshVisible);
  document.addEventListener('visibilitychange', refreshVisible);
  const timer = intervalMs === undefined ? undefined : window.setInterval(refreshVisible, intervalMs);

  return () => {
    controller.abort();
    window.removeEventListener('focus', refreshVisible);
    document.removeEventListener('visibilitychange', refreshVisible);
    if (timer !== undefined) window.clearInterval(timer);
  };
}
