import { createHash, createHmac } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { BASE_FEE, Contract, Keypair, Networks, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from '@stellar/stellar-sdk';
import { quoteTestLoan, TEST_LOAN_MINIMUM, TEST_LOAN_TERMS, type TestnetReputationStatus } from '@stellar-p2p/shared';
import { evaluatedProfile } from './sampleProfiles.js';
import { getRepaymentEvidence } from './sampleRepaymentEvidence.js';
import { fail } from './sampleRouteSupport.js';

const validitySeconds = 30 * 86_400;
const policyVersion = 1;
const bands = { A: 1, B: 2, C: 3, D: 4 } as const;
const atomic = (value: number) => BigInt(value) * 10_000_000n;

interface LedgerAttestation {
  band: number;
  commitment: Uint8Array;
  expires_at: bigint;
  max_principal: bigint;
  max_term_months: number;
  policy_version: number;
  revoked: boolean;
  version: number;
}

export class TestnetReputation {
  private readonly server: rpc.Server;
  private readonly oracle: Keypair;
  private readonly contract: Contract;
  private checked = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly db: PrismaClient, url: string, private readonly contractId: string,
    secret: string, private readonly commitmentKey: Buffer) {
    this.server = new rpc.Server(url, { timeout: 8_000 });
    this.oracle = Keypair.fromSecret(secret);
    this.contract = new Contract(contractId);
  }

  private async transaction(operation: ReturnType<Contract['call']>) {
    const account = await this.server.getAccount(this.oracle.publicKey());
    return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(operation).setTimeout(60).build();
  }

  private async read(operation: ReturnType<Contract['call']>) {
    const result = await this.server.simulateTransaction(await this.transaction(operation));
    if (!rpc.Api.isSimulationSuccess(result) || !result.result) {
      return fail(502, 'Chưa đọc được chứng thực trên Stellar Testnet.');
    }
    return scValToNative(result.result.retval);
  }

  private async current(wallet: string) {
    if (!this.checked) {
      const [network, version, oracle] = await Promise.all([
        this.server.getNetwork(), this.read(this.contract.call('version')), this.read(this.contract.call('oracle')),
      ]);
      if (network.passphrase !== Networks.TESTNET || version !== 'p2p-reputation-v1' || oracle !== this.oracle.publicKey()) {
        return fail(503, 'Mạng, phiên bản registry hoặc quyền Oracle không khớp cấu hình Testnet.');
      }
      this.checked = true;
    }
    return await this.read(this.contract.call('get_current', nativeToScVal(wallet, { type: 'address' }))) as LedgerAttestation | null;
  }

  private async desired(caseId: string, now: Date) {
    return this.db.$transaction(async (tx) => {
      const record = await tx.sampleIntakeCase.findUnique({
        where: { id: caseId },
        include: {
          account: { select: { walletAddress: true } },
          documents: {
            where: { status: 'VERIFIED' }, orderBy: { addedVersion: 'asc' },
            include: { attachment: { select: { encrypted: true } } },
          },
        },
      });
      if (!record?.account?.walletAddress || record.status !== 'VERIFIED') {
        return fail(409, 'Cần hồ sơ đã xác minh và ví Testnet đã liên kết.');
      }
      const expires = Math.floor(record.updatedAt.getTime() / 1_000) + validitySeconds;
      if (expires <= Math.floor(now.getTime() / 1_000)) return fail(409, 'Kết quả xác minh đã hết hạn.');
      const repayments = await getRepaymentEvidence(tx, caseId, now);
      const profile = evaluatedProfile(record.applicantId, 1, record.assessmentPolicy, repayments, record.incomeEvidence);
      if (!profile) return fail(409, 'Hồ sơ chưa có kết quả tín nhiệm để chứng thực.');
      const { grade, score } = profile.assessment;
      let maxPrincipal = 0n;
      let maxTermMonths = 0;
      if (grade === 'A' && !repayments?.overdueDays) {
        for (let termMonths = 1; termMonths <= TEST_LOAN_TERMS.A.maxMonths; termMonths++) {
          const candidate = evaluatedProfile(record.applicantId, termMonths, record.assessmentPolicy, repayments, record.incomeEvidence);
          if (!candidate) continue;
          const quote = quoteTestLoan({
            ...candidate.evidence, grade, principal: TEST_LOAN_MINIMUM,
            disbursedOn: candidate.evidence.assessedOn,
          });
          const limit = quote.estimatedLimit ?? 0n;
          if (limit >= TEST_LOAN_MINIMUM) {
            maxPrincipal = maxPrincipal > limit ? maxPrincipal : limit;
            maxTermMonths = termMonths;
          }
        }
      }
      // The keyed commitment binds the decision and evidence without publishing private data.
      const commitment = createHmac('sha256', this.commitmentKey).update(JSON.stringify([
        'stellar-reputation-v1', record.id, record.version, record.account.walletAddress, grade, score,
        record.incomeEvidence, repayments ?? null, maxPrincipal.toString(), maxTermMonths, expires,
        record.documents.map(({ templateId, addedVersion, attachment }) => [
          templateId, addedVersion, attachment ? createHash('sha256').update(attachment.encrypted).digest('hex') : null,
        ]),
      ])).digest();
      return {
        wallet: record.account.walletAddress,
        attestation: {
          band: bands[grade], commitment, expires_at: BigInt(expires), max_principal: atomic(Number(maxPrincipal)),
          max_term_months: maxTermMonths, policy_version: policyVersion, revoked: false,
        },
      };
    });
  }

  private matches(current: LedgerAttestation | null, desired: Omit<LedgerAttestation, 'version'>) {
    return current !== null && !current.revoked && current.band === desired.band &&
      current.expires_at === desired.expires_at && current.max_principal === desired.max_principal &&
      current.max_term_months === desired.max_term_months && current.policy_version === desired.policy_version &&
      Buffer.from(current.commitment).equals(desired.commitment);
  }

  async status(caseId: string, now: Date): Promise<TestnetReputationStatus> {
    const { wallet, attestation } = await this.desired(caseId, now);
    const current = await this.current(wallet);
    return {
      contractId: this.contractId, state: this.matches(current, attestation) ? 'CONFIRMED' : 'PENDING',
      version: current?.version ?? null, expiresAt: new Date(Number(attestation.expires_at) * 1_000).toISOString(),
    };
  }

  sync(caseId: string, now: Date) {
    // This signer uses one Stellar sequence across all borrowers in this process.
    const task = this.queue.then(() => this.publish(caseId, now));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async publish(caseId: string, now: Date) {
    const { wallet, attestation } = await this.desired(caseId, now);
    const current = await this.current(wallet);
    if (current && this.matches(current, attestation)) return current;
    const version = (current?.version ?? 0) + 1;
    const encoded = xdr.ScVal.scvMap([
      ['band', nativeToScVal(attestation.band, { type: 'u32' })],
      ['commitment', nativeToScVal(attestation.commitment, { type: 'bytes' })],
      ['expires_at', nativeToScVal(attestation.expires_at, { type: 'u64' })],
      ['max_principal', nativeToScVal(attestation.max_principal, { type: 'i128' })],
      ['max_term_months', nativeToScVal(attestation.max_term_months, { type: 'u32' })],
      ['policy_version', nativeToScVal(policyVersion, { type: 'u32' })],
      ['revoked', nativeToScVal(false)],
      ['version', nativeToScVal(version, { type: 'u32' })],
    ].map(([key, value]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key as string), val: value as xdr.ScVal })));
    const operation = this.contract.call('publish', nativeToScVal(wallet, { type: 'address' }), encoded);
    const tx = await this.server.prepareTransaction(await this.transaction(operation)).catch(() =>
      fail(503, 'Không chuẩn bị được giao dịch chứng thực. Hãy kiểm tra cấu hình và thử lại.'));
    tx.sign(this.oracle);
    const sent = await this.server.sendTransaction(tx);
    if (sent.status !== 'PENDING' && sent.status !== 'DUPLICATE') {
      return fail(503, 'Stellar chưa nhận giao dịch chứng thực. Hãy thử cập nhật lại.');
    }
    const confirmed = await this.server.pollTransaction(sent.hash, { attempts: 8 });
    if (confirmed.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      return fail(503, 'Stellar chưa xác nhận chứng thực. Hãy kiểm tra lại trước khi tiếp tục.');
    }
    const stored = await this.current(wallet);
    if (!stored || !this.matches(stored, attestation)) {
      return fail(503, 'Bản chứng thực hiện hành chưa khớp dữ liệu hồ sơ.');
    }
    return stored;
  }

  async requireEligible(caseId: string, now: Date, principal: number, termMonths: number) {
    const issued = await this.sync(caseId, now);
    if (issued.band !== 1 || issued.max_principal < atomic(principal) || issued.max_term_months < termMonths) {
      return fail(409, 'Chứng thực Testnet không đủ điều kiện cho khoản vay này.');
    }
  }
}
