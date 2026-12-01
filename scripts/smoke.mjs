const webUrl = process.env.SMOKE_WEB_URL || 'http://127.0.0.1:3000';
const apiUrl = process.env.SMOKE_API_URL || 'http://127.0.0.1:3001';

async function checkJson(url, expectedStatus = 200) {
  const res = await fetch(url);
  const text = await res.text();
  if (res.status !== expectedStatus) {
    throw new Error(`${url} trả HTTP ${res.status} (kỳ vọng ${expectedStatus}): ${text}`);
  }
  return JSON.parse(text);
}

async function main() {
  console.log(`[Smoke] Kiểm tra Web tại ${webUrl}...`);
  const webRes = await fetch(webUrl);
  if (!webRes.ok) {
    throw new Error(`Web trả HTTP ${webRes.status}`);
  }
  console.log('[Smoke] Web OK');

  console.log(`[Smoke] Kiểm tra ${apiUrl}/v1/health...`);
  const health = await checkJson(`${apiUrl}/v1/health`);
  if (health.network !== 'TESTNET') {
    throw new Error(`Mạng không hợp lệ: ${health.network}`);
  }
  console.log('[Smoke] /v1/health OK');

  console.log(`[Smoke] Kiểm tra ${apiUrl}/v1/config/stellar...`);
  const config = await checkJson(`${apiUrl}/v1/config/stellar`);
  console.log(`[Smoke] /v1/config/stellar OK (asset=${config.assetCode}, network=${config.network})`);

  console.log(`[Smoke] Kiểm tra ${apiUrl}/v1/health/ready...`);
  const ready = await checkJson(`${apiUrl}/v1/health/ready`);
  console.log(
    `[Smoke] /v1/health/ready OK (db=${ready.checks.database.ok}, rpc=${ready.checks.stellarRpc.ok}, ledger=${ready.checks.stellarRpc.latestLedger})`
  );
}

main().catch((err) => {
  console.error('[Smoke] Thất bại:', err instanceof Error ? err.message : err);
  process.exit(1);
});
