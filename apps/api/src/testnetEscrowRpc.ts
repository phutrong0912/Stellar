import { createHash } from 'node:crypto';
import {
  Asset, BASE_FEE, Contract, Keypair, Networks, Transaction, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from '@stellar/stellar-sdk';
import type { TestnetEscrowAction, TestnetEscrowDeployment } from '@stellar-p2p/shared';
import { fail } from './sampleRouteSupport.js';

export interface EscrowTerms {
  loanKey: string;
  offerHash: string;
  borrowerAddress: string;
  lenderAddress: string;
  principal: number;
  installments: { principal: number; interest: number }[];
}

type LedgerPhase = 'Funded' | 'Disbursed' | 'Refunded' | 'Settled';

interface LedgerLoan {
  phase: LedgerPhase | [LedgerPhase];
  terms: {
    borrower: string; lender: string; offer_hash: Uint8Array; principal: bigint;
    installments: { principal: bigint; interest: bigint }[];
  };
  funded_at: bigint;
  accept_until: bigint;
  disbursed_at: bigint;
  paid_at: bigint[];
  settled_at: bigint;
}

export interface EscrowSnapshot {
  time: Date;
  phase: LedgerPhase;
  fundedAt: Date;
  acceptUntil: Date;
  disbursedAt: Date | null;
  paidAt: Date[];
  settledAt: Date | null;
}

const symbol = (value: string) => nativeToScVal(value, { type: 'symbol' });
const bytes = (value: string) => nativeToScVal(Buffer.from(value, 'hex'), { type: 'bytes' });
const timestamp = (value: Date) => BigInt(Math.floor(value.getTime() / 1_000));
const units = (amount: number) => BigInt(amount) * 10_000_000n;
const ledgerDate = (value: bigint) => new Date(Number(value) * 1_000);

export class TestnetEscrowRpc {
  readonly deployment: TestnetEscrowDeployment;
  private readonly server: rpc.Server;
  private readonly signer: Keypair;
  private readonly contract: Contract;
  private settingsReady = false;

  constructor(rpcUrl: string, contractId: string, assetIssuer: string, signerSecret: string,
    private readonly reputationContractId?: string) {
    const asset = new Asset('TVND', assetIssuer);
    this.deployment = { contractId, assetIssuer, assetCode: 'TVND', assetContractId: asset.contractId(Networks.TESTNET) };
    this.server = new rpc.Server(rpcUrl, { timeout: 8_000, headers: { 'User-Agent': 'stellar-sdk' } });
    this.signer = Keypair.fromSecret(signerSecret);
    this.contract = new Contract(contractId);
  }

  private termsValue(terms: EscrowTerms): xdr.ScVal {
    const installments = xdr.ScVal.scvVec(terms.installments.map(({ principal, interest }) => xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: symbol('interest'), val: nativeToScVal(units(interest), { type: 'i128' }) }),
      new xdr.ScMapEntry({ key: symbol('principal'), val: nativeToScVal(units(principal), { type: 'i128' }) }),
    ])));
    return xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: symbol('borrower'), val: nativeToScVal(terms.borrowerAddress, { type: 'address' }) }),
      new xdr.ScMapEntry({ key: symbol('installments'), val: installments }),
      new xdr.ScMapEntry({ key: symbol('lender'), val: nativeToScVal(terms.lenderAddress, { type: 'address' }) }),
      new xdr.ScMapEntry({ key: symbol('offer_hash'), val: bytes(terms.offerHash) }),
      new xdr.ScMapEntry({ key: symbol('principal'), val: nativeToScVal(units(terms.principal), { type: 'i128' }) }),
    ]);
  }

  private async transaction(source: string, operation: ReturnType<Contract['call']>, until?: Date) {
    const account = await this.server.getAccount(source);
    const maxTime = until ? Number(timestamp(until)) : Math.floor(Date.now() / 1_000) + 60;
    return new TransactionBuilder(account, {
      fee: BASE_FEE, networkPassphrase: Networks.TESTNET, timebounds: { minTime: 0, maxTime },
    }).addOperation(operation).build();
  }

  private async simulate(operation: ReturnType<Contract['call']>) {
    const tx = await this.transaction(this.signer.publicKey(), operation);
    const response = await this.server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(response) || !response.result) {
      return fail(502, 'Chưa đọc được trạng thái Soroban trên Stellar Testnet.');
    }
    return scValToNative(response.result.retval);
  }

  async checkDeployment() {
    if (this.settingsReady) return;
    const network = await this.server.getNetwork();
    if (network.passphrase !== Networks.TESTNET) return fail(503, 'RPC phải dùng Stellar Testnet.');
    const [settings, version] = await Promise.all([
      this.simulate(this.contract.call('settings')), this.simulate(this.contract.call('version')),
    ]);
    if (version !== 'p2p-escrow-v2' && version !== 'p2p-escrow-v3') {
      return fail(503, 'Hợp đồng Testnet này chưa hỗ trợ lịch trả từng kỳ.');
    }
    if (this.reputationContractId && (version !== 'p2p-escrow-v3' ||
        await this.simulate(this.contract.call('registry')) !== this.reputationContractId)) {
      return fail(503, 'Escrow Testnet phải tham chiếu đúng hợp đồng chứng thực tín nhiệm.');
    }
    const [registrar, asset] = settings as [Uint8Array, string];
    if (!Buffer.from(registrar).equals(this.signer.rawPublicKey()) || asset !== this.deployment.assetContractId) {
      return fail(503, 'Cấu hình ví xác thực hoặc tài sản không khớp hợp đồng Testnet.');
    }
    this.settingsReady = true;
  }

  async inspect(terms: EscrowTerms): Promise<{ time: Date; snapshot: EscrowSnapshot | null }> {
    await this.checkDeployment();
    const [loan, closedAt] = await this.simulate(this.contract.call('inspect', bytes(terms.loanKey))) as [LedgerLoan | null, bigint];
    const time = ledgerDate(closedAt);
    if (!loan) return { time, snapshot: null };
    const phase = Array.isArray(loan.phase) ? loan.phase[0] : loan.phase;
    const scheduleMatches = loan.terms.installments.length === terms.installments.length &&
      loan.terms.installments.every((entry, index) => {
        const expected = terms.installments[index]!;
        return entry.principal === units(expected.principal) && entry.interest === units(expected.interest);
      });
    if (loan.terms.borrower !== terms.borrowerAddress || loan.terms.lender !== terms.lenderAddress ||
        loan.terms.principal !== units(terms.principal) || !scheduleMatches ||
        !Buffer.from(loan.terms.offer_hash).equals(Buffer.from(terms.offerHash, 'hex')) ||
        loan.paid_at.length > terms.installments.length ||
        (phase !== 'Funded' && phase !== 'Disbursed' && phase !== 'Refunded' && phase !== 'Settled') ||
        (phase === 'Settled') !== (loan.paid_at.length === terms.installments.length) ||
        ((phase === 'Disbursed' || phase === 'Settled') !== (loan.disbursed_at > 0n))) {
      return fail(502, 'Dữ liệu khoản vay trên Soroban không khớp điều khoản đã lưu.');
    }
    return {
      time,
      snapshot: {
        time, phase, fundedAt: ledgerDate(loan.funded_at),
        acceptUntil: ledgerDate(loan.accept_until),
        disbursedAt: loan.disbursed_at > 0n ? ledgerDate(loan.disbursed_at) : null,
        paidAt: loan.paid_at.map(ledgerDate),
        settledAt: loan.settled_at > 0n ? ledgerDate(loan.settled_at) : null,
      },
    };
  }

  async prepare(action: TestnetEscrowAction, source: string, terms: EscrowTerms, until: Date, installment?: number) {
    await this.checkDeployment();
    const methods = { FUND: 'fund', DISBURSE: 'accept', CANCEL: 'cancel', REFUND: 'refund', REPAY: 'repay' } as const;
    const method = methods[action];
    const key = bytes(terms.loanKey);
    const args = [key];
    if (action === 'FUND' || action === 'DISBURSE') {
      const value = this.termsValue(terms);
      const expires = nativeToScVal(timestamp(until), { type: 'u64' });
      const payload = xdr.ScVal.scvVec([
        symbol('p2p_v2'), nativeToScVal(this.deployment.contractId, { type: 'address' }),
        symbol(method), key, value, expires,
      ]);
      const signature = this.signer.sign(createHash('sha256').update(payload.toXDR()).digest());
      if (action === 'FUND') args.push(value);
      args.push(expires, nativeToScVal(signature, { type: 'bytes' }));
    }
    if (action === 'REPAY') {
      if (!installment) return fail(400, 'Chọn kỳ trả nợ.');
      args.push(nativeToScVal(installment, { type: 'u32' }));
    }
    try {
      const tx = await this.transaction(source, this.contract.call(method, ...args), until);
      const prepared = await this.server.prepareTransaction(tx);
      return { xdr: prepared.toXDR(), hash: prepared.hash().toString('hex'), feeStroops: prepared.fee };
    } catch {
      return fail(409, 'Chưa chuẩn bị được giao dịch. Kiểm tra XLM thử nghiệm, trustline TVND và số dư ví Testnet.');
    }
  }

  async submit(envelope: string, hash: string) {
    await this.checkDeployment();
    let parsed;
    try {
      parsed = TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
    } catch {
      return fail(400, 'Giao dịch ví trả về không hợp lệ.');
    }
    if (!(parsed instanceof Transaction) || parsed.hash().toString('hex') !== hash || !parsed.signatures.length) {
      return fail(400, 'Chữ ký phải đi kèm đúng giao dịch đã chuẩn bị.');
    }
    const result = await this.server.sendTransaction(parsed);
    return result.status !== 'ERROR' && result.status !== 'TRY_AGAIN_LATER';
  }

  async confirmed(hash: string) {
    const result = await this.server.getTransaction(hash);
    return result.status === rpc.Api.GetTransactionStatus.SUCCESS;
  }
}
