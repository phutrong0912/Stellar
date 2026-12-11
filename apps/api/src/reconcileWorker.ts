export interface ReconcileSummary {
  checked: number;
  succeeded: number;
  failed: number;
}

export interface ReconcilableEscrow {
  reconcileAll(): Promise<ReconcileSummary>;
}

export interface EscrowReconcileWorker {
  runOnce(): Promise<ReconcileSummary | null>;
  stop(): Promise<void>;
}

export function startEscrowReconcileWorker(
  escrow: ReconcilableEscrow,
  intervalMs = 15_000,
  logger: Pick<Console, 'warn'> = console,
): EscrowReconcileWorker {
  let stopped = false;
  let inFlight: Promise<ReconcileSummary | null> | null = null;

  async function runOnce(): Promise<ReconcileSummary | null> {
    if (stopped || inFlight) return null;
    const task = (async () => {
      try {
        const summary = await escrow.reconcileAll();
        if (summary.failed > 0) {
          logger.warn(`[Reconcile] Đối soát nền hoàn tất với ${summary.failed}/${summary.checked} khoản chưa kết nối được RPC.`);
        }
        return summary;
      } catch (error) {
        logger.warn('[Reconcile] Lỗi vòng đối soát nền:', error instanceof Error ? error.message : error);
        return null;
      } finally {
        inFlight = null;
      }
    })();
    inFlight = task;
    return task;
  }

  const timer = intervalMs > 0
    ? setInterval(() => {
        void runOnce();
      }, intervalMs)
    : null;
  timer?.unref();

  return {
    runOnce,
    async stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      if (inFlight) await inFlight;
    },
  };
}
