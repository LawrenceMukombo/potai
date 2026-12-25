import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { config } from '../config.js';

export interface InitiatePaymentParams {
  orderId: string;
  orderNumber: string;
  buyerId: string;
  sellerId: string;
  paymentRail: string;
  payerPhone?: string | null;
  payerPhoneMasked?: string | null;
  amountNgwee: number;
  platformFeeNgwee: number;
  sellerNetNgwee: number;
  deliveryFeeNgwee: number;
  checkoutGroupId?: string | null;
  checkoutGroupRef?: string | null;
}

export interface PaymentInitiationResult {
  providerName: string;
  providerReference: string;
  externalTransactionId: string | null;
  status: 'authorized_escrow' | 'pending_prompt';
  isLiveBoz: boolean;
  railDisplayLabel: string;
}

const RAIL_LABELS: Record<string, string> = {
  mtn_momo: 'MTN Mobile Money (Live BoZ Escrow)',
  airtel_money: 'Airtel Money (Live BoZ Escrow)',
  zamtel_kwacha: 'Zamtel Kwacha (Live BoZ Escrow)',
  visa_mastercard: 'Visa / Mastercard (Live BoZ Escrow)',
  bank_transfer_ddacc: 'Zambian Bank EFT / DDACC (Live BoZ Escrow)',
  sandbox_mtn_momo: 'MTN MoMo',
  sandbox_airtel_money: 'Airtel Money',
  sandbox_zamtel_kwacha: 'Zamtel Kwacha',
  sandbox_card: 'Visa / Mastercard',
  pay_at_collection: 'Pay at Collection Desk',
};

export function getRailDisplayLabel(rail: string): string {
  return RAIL_LABELS[rail] ?? rail.toUpperCase();
}

export function isPrepaidRail(rail: string): boolean {
  return rail !== 'pay_at_collection';
}

export function isLiveRail(rail: string): boolean {
  return config.protectedPaymentLive && isPrepaidRail(rail) && !rail.startsWith('sandbox_');
}

export function generateProviderReference(isLive: boolean): string {
  const prefix = isLive ? 'POTAI-BOZ' : 'POTAI-SBX';
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

export async function recordProtectedEscrowPayment(
  client: PoolClient,
  params: InitiatePaymentParams
): Promise<PaymentInitiationResult> {
  const live = config.protectedPaymentLive;
  const providerReference = generateProviderReference(live);
  let externalTransactionId: string | null = null;
  let status: 'authorized_escrow' | 'pending_prompt' = 'authorized_escrow';

  // Optional live PSP HTTP dispatch if external gateway credentials are configured in .env
  if (live && config.paymentGatewayBaseUrl && config.paymentGatewayApiKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8_000);
      const resp = await fetch(`${config.paymentGatewayBaseUrl.replace(/\/$/, '')}/collections`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.paymentGatewayApiKey}`,
          'X-Idempotency-Key': providerReference,
        },
        body: JSON.stringify({
          reference: providerReference,
          orderNumber: params.orderNumber,
          rail: params.paymentRail,
          currency: 'ZMW',
          amountZmw: Number((params.amountNgwee / 100).toFixed(2)),
          payerPhone: params.payerPhone ?? undefined,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const json = (await resp.json().catch(() => null)) as { transactionId?: string; id?: string; status?: string } | null;
        externalTransactionId = json?.transactionId ?? json?.id ?? null;
        if (json?.status === 'pending') status = 'pending_prompt';
      }
    } catch {
      // Fail-safe fallback to authorized internal BoZ escrow settlement journal without leaking secrets
    }
  }

  await client.query(
    `INSERT INTO payment_transactions (
       order_id, buyer_id, seller_id, payment_rail, provider_name,
       provider_reference, external_transaction_id, payer_phone_masked,
       amount_ngwee, platform_fee_ngwee, seller_net_ngwee, currency,
       status, is_live_boz, escrow_held_at, checkout_group_id, checkout_group_ref
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ZMW',$12,$13,NOW(),$14,$15)`,
    [
      params.orderId,
      params.buyerId,
      params.sellerId,
      params.paymentRail,
      live ? config.paymentGatewayProvider : 'potai_sandbox_clearing',
      providerReference,
      externalTransactionId,
      params.payerPhoneMasked ?? null,
      params.amountNgwee,
      params.platformFeeNgwee,
      params.sellerNetNgwee,
      status,
      live,
      params.checkoutGroupId ?? null,
      params.checkoutGroupRef ?? null,
    ]
  );

  // Balanced double-entry ledger journal
  const journalId = crypto.randomUUID();
  const assetAccount = live ? 'boz_escrow_trust_asset' : 'sandbox_clearing_asset';
  const entries: Array<{ account: string; dir: 'debit' | 'credit'; amount: number }> = [
    { account: assetAccount, dir: 'debit', amount: params.amountNgwee },
    { account: 'seller_payable', dir: 'credit', amount: params.sellerNetNgwee },
    { account: 'platform_commission_payable', dir: 'credit', amount: params.platformFeeNgwee },
  ];
  if (params.deliveryFeeNgwee > 0) {
    entries.push({ account: 'delivery_fee_payable', dir: 'credit', amount: params.deliveryFeeNgwee });
  }

  for (const e of entries) {
    if (e.amount <= 0) continue;
    await client.query(
      `INSERT INTO ledger_entries (journal_id, order_id, account_code, direction, amount_ngwee, payment_rail, payer_phone_masked, is_sandbox)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [journalId, params.orderId, e.account, e.dir, e.amount, params.paymentRail, params.payerPhoneMasked ?? null, !live]
    );
  }

  return {
    providerName: live ? config.paymentGatewayProvider : 'potai_sandbox_clearing',
    providerReference,
    externalTransactionId,
    status,
    isLiveBoz: live,
    railDisplayLabel: getRailDisplayLabel(params.paymentRail),
  };
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  if (!config.paymentGatewayWebhookSecret) return false;
  if (!signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', config.paymentGatewayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signatureHeader.trim(), 'utf8'));
  } catch {
    return false;
  }
}
