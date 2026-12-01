import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEqualInstallmentSchedule,
  calculateSimpleInterest,
  decimalToSmallestUnit,
  DEFAULT_TEST_POLICY,
  evaluateCreditScore,
  formatSmallestUnit,
} from '../src/index.js';

describe('Money smallest-unit arithmetic', () => {
  it('converts decimal string to 7-decimal stroop string and formats back', () => {
    const raw = decimalToSmallestUnit('25.5');
    assert.equal(raw, '255000000');
    assert.equal(formatSmallestUnit(raw), '25.5');
  });

  it('rejects negative or excessive decimal precision', () => {
    assert.throws(() => decimalToSmallestUnit('-10'));
    assert.throws(() => decimalToSmallestUnit('1.12345678'));
  });
});

describe('Simple interest & installment schedule', () => {
  it('calculates exact integer interest and allocates remainder to last installment', () => {
    // 100 USDC (1_000_000_000), 12% (1200 bps), 90 days
    // floor(1_000_000_000 * 1200 * 90 / (10_000 * 365)) = 29_589_041
    const interest = calculateSimpleInterest('1000000000', 1200, 90);
    assert.equal(interest, 29589041n);

    const schedule = buildEqualInstallmentSchedule({
      principal: '1000000000',
      rateBps: 1200,
      termDays: 90,
      installmentCount: 3,
    });

    assert.equal(schedule.totalInterest, '29589041');
    assert.equal(schedule.totalRepayable, '1029589041');

    const sumPrincipal = schedule.installments.reduce(
      (acc, item) => acc + BigInt(item.principalDue),
      0n
    );
    const sumInterest = schedule.installments.reduce(
      (acc, item) => acc + BigInt(item.interestDue),
      0n
    );

    assert.equal(sumPrincipal, 1000000000n);
    assert.equal(sumInterest, 29589041n);
  });
});

describe('Rule-based credit scoring', () => {
  it('blocks scoring with INSUFFICIENT_EVIDENCE when verified bills < 3', () => {
    const result = evaluateCreditScore(
      [
        {
          id: 'ev-1',
          sourceType: 'ELECTRICITY',
          obligationFingerprint: 'fp-1',
          dueAt: '2026-10-10T00:00:00Z',
          paidAt: '2026-10-08T00:00:00Z',
          verificationStatus: 'VERIFIED',
          consentActive: true,
        },
        {
          id: 'ev-2',
          sourceType: 'ELECTRICITY',
          obligationFingerprint: 'fp-1', // duplicate obligation must be ignored
          dueAt: '2026-10-10T00:00:00Z',
          paidAt: '2026-10-08T00:00:00Z',
          verificationStatus: 'VERIFIED',
          consentActive: true,
        },
      ],
      DEFAULT_TEST_POLICY
    );

    assert.equal(result.outcome, 'INSUFFICIENT_EVIDENCE');
    assert.equal(result.score, null);
    assert.equal(result.maxAmount, null);
    assert.ok(result.reasonCodes.includes('DUPLICATE_OBLIGATION_IGNORED'));
    assert.ok(result.reasonCodes.includes('INSUFFICIENT_VERIFIED_BILLS'));
  });

  it('blocks scoring when policy is missing or unapproved', () => {
    const result = evaluateCreditScore([], null);
    assert.equal(result.outcome, 'POLICY_MISSING');
    assert.equal(result.maxAmount, null);
  });

  it('computes deterministic score and band when 3 verified bills exist', () => {
    const result = evaluateCreditScore(
      [
        {
          id: 'ev-1',
          sourceType: 'ELECTRICITY',
          obligationFingerprint: 'fp-1',
          dueAt: '2026-09-10T00:00:00Z',
          paidAt: '2026-09-09T00:00:00Z',
          verificationStatus: 'VERIFIED',
          consentActive: true,
        },
        {
          id: 'ev-2',
          sourceType: 'WATER',
          obligationFingerprint: 'fp-2',
          dueAt: '2026-09-15T00:00:00Z',
          paidAt: '2026-09-14T00:00:00Z',
          verificationStatus: 'VERIFIED',
          consentActive: true,
        },
        {
          id: 'ev-3',
          sourceType: 'TUITION',
          obligationFingerprint: 'fp-3',
          dueAt: '2026-09-20T00:00:00Z',
          paidAt: '2026-09-18T00:00:00Z',
          verificationStatus: 'VERIFIED',
          consentActive: true,
        },
      ],
      DEFAULT_TEST_POLICY
    );

    // 20+10 + 15+10 + 30+10 = 95 => GOLD
    assert.equal(result.outcome, 'ELIGIBLE');
    assert.equal(result.score, 95);
    assert.equal(result.band, 'GOLD');
    assert.equal(result.maxAmount, '1000000000');
  });
});
