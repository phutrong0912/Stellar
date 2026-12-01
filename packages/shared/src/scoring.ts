import { ReputationBand, ScoringOutcome } from './types.js';

/**
 * Khung chấm điểm tín nhiệm dựa trên quy tắc (Rule-based Credit Scoring).
 * Nhóm Fintech có thể đọc và kiểm tra trọng số/ngưỡng tại đây.
 *
 * Nguyên tắc bắt buộc (AGENTS.md & F02):
 * - Chỉ tính điểm từ bằng chứng đã xác minh (VERIFIED) và có consent còn hiệu lực.
 * - Chống tính trùng nghĩa vụ qua obligationFingerprint.
 * - Khi thiếu dữ liệu tối thiểu hoặc chưa có policy được duyệt -> trả về trạng thái tương ứng và CHẶN cấp hạn mức (maxAmount = null).
 */

export type EvidenceSourceType = 'ELECTRICITY' | 'WATER' | 'TUITION' | 'PRIOR_REPAYMENT';

export interface VerifiedEvidenceInput {
  id: string;
  sourceType: EvidenceSourceType;
  obligationFingerprint: string;
  dueAt: string;
  paidAt: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  consentActive: boolean;
}

export interface ScoringPolicyConfig {
  version: string;
  approved: boolean;
  minVerifiedBills: number;
  weights: Record<EvidenceSourceType, number>;
  onTimeBonus: number;
  latePenalty: number;
  bandThresholds: {
    bronzeMinScore: number;
    silverMinScore: number;
    goldMinScore: number;
  };
  maxPrincipalByBand: Record<Exclude<ReputationBand, 'NONE'>, string>;
}

export interface ScoringResult {
  policyVersion: string;
  outcome: ScoringOutcome;
  score: number | null;
  band: ReputationBand;
  maxAmount: string | null;
  usedEvidenceIds: string[];
  reasonCodes: string[];
}

/** Chính sách mẫu dùng để kiểm thử kỹ thuật ở giai đoạn đầu (cần chủ dự án duyệt trước khi xuất bản thật). */
export const DEFAULT_TEST_POLICY: ScoringPolicyConfig = {
  version: 'v1-demo-draft',
  approved: true,
  minVerifiedBills: 3,
  weights: {
    ELECTRICITY: 20,
    WATER: 15,
    TUITION: 30,
    PRIOR_REPAYMENT: 35,
  },
  onTimeBonus: 10,
  latePenalty: 15,
  bandThresholds: {
    bronzeMinScore: 50,
    silverMinScore: 70,
    goldMinScore: 85,
  },
  maxPrincipalByBand: {
    BRONZE: '200000000', // 20.0000000 USDC
    SILVER: '500000000', // 50.0000000 USDC
    GOLD: '1000000000', // 100.0000000 USDC
  },
};

export function evaluateCreditScore(
  evidences: VerifiedEvidenceInput[],
  policy: ScoringPolicyConfig | null
): ScoringResult {
  if (!policy || !policy.approved) {
    return {
      policyVersion: policy?.version ?? 'NONE',
      outcome: 'POLICY_MISSING',
      score: null,
      band: 'NONE',
      maxAmount: null,
      usedEvidenceIds: [],
      reasonCodes: ['POLICY_NOT_APPROVED'],
    };
  }

  const seenFingerprints = new Set<string>();
  const validItems: VerifiedEvidenceInput[] = [];
  const reasonCodes: string[] = [];

  for (const item of evidences) {
    if (item.verificationStatus !== 'VERIFIED' || !item.consentActive) {
      continue;
    }
    if (seenFingerprints.has(item.obligationFingerprint)) {
      reasonCodes.push('DUPLICATE_OBLIGATION_IGNORED');
      continue;
    }
    seenFingerprints.add(item.obligationFingerprint);
    validItems.push(item);
  }

  if (validItems.length < policy.minVerifiedBills) {
    return {
      policyVersion: policy.version,
      outcome: 'INSUFFICIENT_EVIDENCE',
      score: null,
      band: 'NONE',
      maxAmount: null,
      usedEvidenceIds: validItems.map((e) => e.id),
      reasonCodes: [...reasonCodes, 'INSUFFICIENT_VERIFIED_BILLS'],
    };
  }

  let rawScore = 0;
  let onTimeCount = 0;
  let lateCount = 0;

  for (const item of validItems) {
    const dueMs = Date.parse(item.dueAt);
    const paidMs = Date.parse(item.paidAt);
    if (Number.isNaN(dueMs) || Number.isNaN(paidMs)) {
      continue;
    }

    rawScore += policy.weights[item.sourceType] ?? 0;
    if (paidMs <= dueMs) {
      rawScore += policy.onTimeBonus;
      onTimeCount += 1;
    } else {
      rawScore -= policy.latePenalty;
      lateCount += 1;
    }
  }

  const boundedScore = Math.max(0, Math.min(100, rawScore));
  if (onTimeCount > 0) {
    reasonCodes.push('ON_TIME_PAYMENT_HISTORY');
  }
  if (lateCount > 0) {
    reasonCodes.push('LATE_PAYMENT_PENALTY_APPLIED');
  }

  let band: ReputationBand = 'NONE';
  if (boundedScore >= policy.bandThresholds.goldMinScore) {
    band = 'GOLD';
  } else if (boundedScore >= policy.bandThresholds.silverMinScore) {
    band = 'SILVER';
  } else if (boundedScore >= policy.bandThresholds.bronzeMinScore) {
    band = 'BRONZE';
  }

  if (band === 'NONE') {
    return {
      policyVersion: policy.version,
      outcome: 'REJECTED',
      score: boundedScore,
      band: 'NONE',
      maxAmount: null,
      usedEvidenceIds: validItems.map((e) => e.id),
      reasonCodes: [...reasonCodes, 'SCORE_BELOW_THRESHOLD'],
    };
  }

  return {
    policyVersion: policy.version,
    outcome: 'ELIGIBLE',
    score: boundedScore,
    band,
    maxAmount: policy.maxPrincipalByBand[band],
    usedEvidenceIds: validItems.map((e) => e.id),
    reasonCodes,
  };
}
