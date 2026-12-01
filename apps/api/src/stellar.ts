import { Networks, rpc } from '@stellar/stellar-sdk';

export async function checkStellarRpcReady(rpcUrl: string): Promise<{
  ok: boolean;
  passphrase?: string;
  latestLedger?: number;
  error?: string;
}> {
  try {
    const server = new rpc.Server(rpcUrl);
    const [networkInfo, latestLedger] = await Promise.all([
      server.getNetwork(),
      server.getLatestLedger(),
    ]);

    if (networkInfo.passphrase !== Networks.TESTNET) {
      return {
        ok: false,
        passphrase: networkInfo.passphrase,
        error: `Unexpected RPC passphrase: expected Stellar Testnet`,
      };
    }

    return {
      ok: true,
      passphrase: networkInfo.passphrase,
      latestLedger: latestLedger.sequence,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Stellar RPC unreachable',
    };
  }
}
