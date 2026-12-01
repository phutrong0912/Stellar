import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

function requestJson(
  server: http.Server,
  path: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const address = server.address() as AddressInfo;
    http
      .get(`http://127.0.0.1:${address.port}${path}`, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            body: JSON.parse(data) as Record<string, unknown>,
          });
        });
      })
      .on('error', reject);
  });
}

describe('API Config & Health Endpoints', () => {
  it('rejects PUBLIC network configuration', () => {
    assert.throws(
      () => parseConfig({ STELLAR_NETWORK: 'PUBLIC' }),
      /Only TESTNET is permitted/
    );
  });

  it('serves /v1/health and /v1/config/stellar on TESTNET', async () => {
    const config = parseConfig({});
    const app = createApp({
      config,
      checkDb: async () => ({ ok: true }),
      checkRpc: async () => ({ ok: true, passphrase: 'Test SDF Network ; September 2015' }),
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
      const health = await requestJson(server, '/v1/health');
      assert.equal(health.status, 200);
      assert.equal(health.body['status'], 'ok');
      assert.equal(health.body['network'], 'TESTNET');

      const ready = await requestJson(server, '/v1/health/ready');
      assert.equal(ready.status, 200);
      assert.equal(ready.body['status'], 'ready');

      const cfg = await requestJson(server, '/v1/config/stellar');
      assert.equal(cfg.status, 200);
      assert.equal(cfg.body['network'], 'TESTNET');
      assert.equal(cfg.body['assetCode'], 'USDC');
    } finally {
      server.close();
    }
  });

  it('returns 503 on /v1/health/ready when database fails', async () => {
    const config = parseConfig({});
    const app = createApp({
      config,
      checkDb: async () => ({ ok: false, error: 'SQLite unavailable' }),
      checkRpc: async () => ({ ok: true }),
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
      const ready = await requestJson(server, '/v1/health/ready');
      assert.equal(ready.status, 503);
      assert.equal(ready.body['status'], 'degraded');
    } finally {
      server.close();
    }
  });
});
