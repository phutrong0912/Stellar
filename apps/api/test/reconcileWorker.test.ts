import assert from 'node:assert/strict';
import test from 'node:test';
import { startEscrowReconcileWorker } from '../src/reconcileWorker.js';

test('background reconcile worker prevents overlapping runs and recovers after failures', async () => {
  let calls = 0;
  let releaseFirst!: () => void;
  const warnings: unknown[][] = [];
  const logger = { warn: (...args: unknown[]) => { warnings.push(args); } };

  const worker = startEscrowReconcileWorker(
    {
      async reconcileAll() {
        calls += 1;
        if (calls === 1) {
          await new Promise<void>((resolve) => { releaseFirst = resolve; });
          return { checked: 2, succeeded: 1, failed: 1 };
        }
        if (calls === 2) {
          throw new Error('RPC timeout');
        }
        return { checked: 2, succeeded: 2, failed: 0 };
      },
    },
    0,
    logger,
  );

  const first = worker.runOnce();
  const overlapped = await worker.runOnce();
  assert.equal(overlapped, null);
  assert.equal(calls, 1);

  releaseFirst();
  assert.deepEqual(await first, { checked: 2, succeeded: 1, failed: 1 });
  assert.equal(warnings.length, 1);

  assert.equal(await worker.runOnce(), null);
  assert.equal(warnings.length, 2);

  assert.deepEqual(await worker.runOnce(), { checked: 2, succeeded: 2, failed: 0 });
  assert.equal(calls, 3);

  await worker.stop();
  assert.equal(await worker.runOnce(), null);
  assert.equal(calls, 3);
});
