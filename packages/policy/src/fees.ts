import { assertValidNgwee, calculateBpsNgwee, ZMW_CURRENCY } from '@zambid/shared';

export interface FeePolicyConfig {
  policyVersion: string;
  retailCommissionBps: number; // e.g., 400 = 4.00%
  isProposedHypothesis: boolean;
}

export const DEFAULT_PROPOSED_FEE_POLICY: FeePolicyConfig = {
  policyVersion: 'v1.0-proposed',
  retailCommissionBps: 400, // 4% illustrative proposal pending founder approval
  isProposedHypothesis: true,
};

export interface OrderFeeAllocation {
  currency: typeof ZMW_CURRENCY;
  policyVersion: string;
  isProposedHypothesis: boolean;
  itemSubtotalNgwee: number;
  deliveryFeeNgwee: number;
  buyerTotalNgwee: number;
  commissionBps: number;
  platformCommissionNgwee: number;
  sellerProceedsNgwee: number;
  deliveryAllocationNgwee: number;
  notes: string;
}

/**
 * Calculates deterministic integer minor-unit fee allocation.
 * Illustrative example from SecureTrade Framework §5:
 * K4,500 item (450,000 ngwee) + K50 delivery (5,000 ngwee):
 * - Buyer total: K4,550 (455,000 ngwee)
 * - 4% commission on item: K180 (18,000 ngwee)
 * - Seller proceeds: K4,320 (432,000 ngwee)
 * - Delivery allocation: K50 (5,000 ngwee)
 */
export function calculateOrderFeeAllocation(
  itemSubtotalNgwee: number,
  deliveryFeeNgwee: number,
  policy: FeePolicyConfig = DEFAULT_PROPOSED_FEE_POLICY
): OrderFeeAllocation {
  assertValidNgwee(itemSubtotalNgwee, 'itemSubtotalNgwee');
  assertValidNgwee(deliveryFeeNgwee, 'deliveryFeeNgwee');

  const platformCommissionNgwee = calculateBpsNgwee(itemSubtotalNgwee, policy.retailCommissionBps);
  const sellerProceedsNgwee = itemSubtotalNgwee - platformCommissionNgwee;
  const buyerTotalNgwee = itemSubtotalNgwee + deliveryFeeNgwee;

  if (sellerProceedsNgwee + platformCommissionNgwee + deliveryFeeNgwee !== buyerTotalNgwee) {
    throw new Error('Ledger invariant failed: fee allocations do not reconcile to buyerTotalNgwee');
  }

  return {
    currency: ZMW_CURRENCY,
    policyVersion: policy.policyVersion,
    isProposedHypothesis: policy.isProposedHypothesis,
    itemSubtotalNgwee,
    deliveryFeeNgwee,
    buyerTotalNgwee,
    commissionBps: policy.retailCommissionBps,
    platformCommissionNgwee,
    sellerProceedsNgwee,
    deliveryAllocationNgwee: deliveryFeeNgwee,
    notes: 'Provider processing fees and applicable statutory taxes are disclosed separately before checkout.',
  };
}
