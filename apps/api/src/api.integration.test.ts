import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { pool } from './db.js';

let server: Server;
let baseUrl = '';

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
});

test('GET /health returns PostGIS version and fail-closed external gates', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    success: boolean;
    data: { currency: string; postgisVersion: string; externalGates: { protectedPaymentLive: boolean } };
  };
  assert.equal(body.success, true);
  assert.equal(body.data.currency, 'ZMW');
  assert.ok(body.data.postgisVersion.length > 0);
  assert.equal(body.data.externalGates.protectedPaymentLive, false);
});

test('GET /geography/districts and /pickup-points return Solwezi, Manyama, Kalumbila & proposed Zachi desk', async () => {
  const distRes = await fetch(`${baseUrl}/geography/districts?activeOnly=true`);
  assert.equal(distRes.status, 200);
  const distBody = (await distRes.json()) as { data: { districts: Array<{ code: string }> } };
  const codes = distBody.data.districts.map((d) => d.code);
  assert.ok(codes.includes('SOLWEZI'));
  assert.ok(codes.includes('MANYAMA'));
  assert.ok(codes.includes('KALUMBILA'));

  const ppRes = await fetch(`${baseUrl}/geography/pickup-points?district=SOLWEZI`);
  assert.equal(ppRes.status, 200);
  const ppBody = (await ppRes.json()) as { data: { pickupPoints: Array<{ code: string; isProposedPilot: boolean }> } };
  assert.ok(ppBody.data.pickupPoints.some((p) => p.code === 'SOLWEZI-ZACHI-01' && p.isProposedPilot));
});

test('GET /listings supports filtering and never leaks private phone numbers or protected payment claims', async () => {
  const res = await fetch(`${baseUrl}/listings?district=SOLWEZI&q=laptop`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    data: {
      items: Array<{
        slug: string;
        title: string;
        priceNgwee: number;
        protectedPaymentAvailable: boolean;
        isSynthetic: boolean;
        seller: Record<string, unknown>;
        primaryMedia: { url: string; altText: string } | null;
      }>;
    };
  };
  assert.ok(body.data.items.length >= 1);
  const laptop = body.data.items.find((i) => i.slug === 'synthetic-business-laptop-i5-solwezi');
  assert.ok(laptop);
  assert.equal(laptop.title.includes('[SYNTHETIC DEMO]'), false);
  assert.equal(laptop.priceNgwee, 450_000);
  assert.equal(laptop.protectedPaymentAvailable, false);
  assert.equal(laptop.isSynthetic, false);
  assert.ok(laptop.primaryMedia?.url?.startsWith('/images/'));
  assert.equal('phone' in laptop.seller, false);
  assert.equal('phone_e164' in laptop.seller, false);
});

test('GET /policy/fees/preview calculates K4,500 + K50 delivery accurately in ngwee', async () => {
  const res = await fetch(`${baseUrl}/policy/fees/preview?itemPriceNgwee=450000&deliveryFeeNgwee=5000`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    data: {
      buyerTotalNgwee: number;
      platformCommissionNgwee: number;
      sellerProceedsNgwee: number;
      deliveryAllocationNgwee: number;
    };
  };
  assert.equal(body.data.buyerTotalNgwee, 455_000);
  assert.equal(body.data.platformCommissionNgwee, 18_000);
  assert.equal(body.data.sellerProceedsNgwee, 432_000);
  assert.equal(body.data.deliveryAllocationNgwee, 5_000);
});

test('Security: Visitor (unauthenticated) cannot create a listing (401)', async () => {
  const res = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Unauthenticated attempt',
      description: 'This should be blocked before validation or creation.',
      categorySlug: 'electronics',
      districtCode: 'SOLWEZI',
      condition: 'used_good',
      priceNgwee: 50_000,
    }),
  });
  assert.equal(res.status, 401);
});

test('Security: Applicant and OTP-only partially verified user are blocked from selling (403 VERIFICATION_REQUIRED)', async () => {
  // 1. Login as Applicant
  const appLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'applicant@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(appLogin.status, 200);
  const appToken = ((await appLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const appPost = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${appToken}` },
    body: JSON.stringify({
      title: 'Applicant blocked listing',
      description: 'Applicant should never be allowed to publish a listing.',
      categorySlug: 'electronics',
      districtCode: 'SOLWEZI',
      condition: 'used_good',
      priceNgwee: 50_000,
    }),
  });
  assert.equal(appPost.status, 403);
  const appPostBody = (await appPost.json()) as { code: string };
  assert.equal(appPostBody.code, 'VERIFICATION_REQUIRED');

  // 2. Login as OTP-only partially verified user (even with seller role!)
  const partialLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'partial@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(partialLogin.status, 200);
  const partialToken = ((await partialLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const partialPost = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${partialToken}` },
    body: JSON.stringify({
      title: 'OTP-only blocked listing',
      description: 'OTP-only without SIM ownership must fail closed.',
      categorySlug: 'electronics',
      districtCode: 'SOLWEZI',
      condition: 'used_good',
      priceNgwee: 50_000,
    }),
  });
  assert.equal(partialPost.status, 403);
  const partialPostBody = (await partialPost.json()) as {
    code: string;
    details: { missingOrFailedChecks: string[] };
  };
  assert.equal(partialPostBody.code, 'VERIFICATION_REQUIRED');
  assert.ok(partialPostBody.details.missingOrFailedChecks.includes('sim_ownership_match'));
});

test('Auth & Verified Seller: verified synthetic seller can submit a listing for moderation and logout revokes session', async () => {
  const loginRes = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'seller@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(loginRes.status, 200);
  const token = ((await loginRes.json()) as { data: { accessToken: string } }).data.accessToken;

  const verifyRes = await fetch(`${baseUrl}/verification/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(verifyRes.status, 200);
  const verifyBody = (await verifyRes.json()) as {
    data: { tradingEligibility: { sell: { allowed: boolean } } };
  };
  assert.equal(verifyBody.data.tradingEligibility.sell.allowed, true);

  const createRes = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      title: 'Solar Panel 200W Monocrystalline',
      description: 'High-efficiency 200W monocrystalline solar panel tested for Solwezi home backup systems.',
      categorySlug: 'solar-energy',
      districtCode: 'SOLWEZI',
      pickupPointCode: 'SOLWEZI-ZACHI-01',
      condition: 'new',
      priceNgwee: 185_000,
      quantityAvailable: 2,
      imageUrl: '/images/listings/solar-inverter-5kva.jpg',
    }),
  });
  assert.equal(createRes.status, 201);
  const createdBody = (await createRes.json()) as { data: { id: string; status: string } };
  assert.equal(createdBody.data.status, 'submitted');

  // CRUD Update (PATCH) & Seller Inventory Read (GET /mine)
  const patchRes = await fetch(`${baseUrl}/listings/${createdBody.data.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      title: 'Solar Panel 200W Monocrystalline (Updated)',
      priceNgwee: 195_000,
      status: 'active',
    }),
  });
  assert.equal(patchRes.status, 200);
  const patchBody = (await patchRes.json()) as { data: { priceNgwee: number; status: string } };
  assert.equal(patchBody.data.priceNgwee, 195_000);
  assert.equal(patchBody.data.status, 'active');

  const mineRes = await fetch(`${baseUrl}/listings/mine`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(mineRes.status, 200);
  const mineBody = (await mineRes.json()) as { data: { items: Array<{ id: string }> } };
  assert.ok(mineBody.data.items.some((i) => i.id === createdBody.data.id));

  // CRUD Soft-Delete (DELETE)
  const delRes = await fetch(`${baseUrl}/listings/${createdBody.data.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delRes.status, 200);

  const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(logoutRes.status, 200);

  // Revoked token must now fail with 401
  const afterLogout = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(afterLogout.status, 401);
});

test('M2 SecureTrade: OTP, MNO match, AES-256-GCM vault, JIT audit, rejection, independent appeal & approval', async () => {
  const uniqueSuffix = String(Date.now()).slice(-6);
  const phone = `+260971${uniqueSuffix}`;
  const email = `m2test.${uniqueSuffix}@synthetic.zambid.local`;

  // 1. Register new synthetic applicant
  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      legalName: 'Chanda Mulenga Synthetic',
      displayName: 'Chanda M. [SYNTHETIC]',
      dateOfBirth: '1993-06-15',
      phone,
      email,
      districtCode: 'SOLWEZI',
      password: 'ZamBidDev2026!',
      acceptedTerms: true,
      confirmedAge18Plus: true,
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = (await regRes.json()) as { data: { accessToken: string } };
  const applicantToken = regBody.data.accessToken;

  // 2. Start verification case
  const startRes = await fetch(`${baseUrl}/verification/case/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({ caseType: 'individual_seller' }),
  });
  assert.equal(startRes.status, 201);
  const { caseId } = ((await startRes.json()) as { data: { caseId: string } }).data;

  // 3. Request & Verify Sandbox OTP
  const otpReqRes = await fetch(`${baseUrl}/verification/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({ caseId }),
  });
  assert.equal(otpReqRes.status, 201);
  const otpReqData = ((await otpReqRes.json()) as {
    data: { challengeId: string; sandboxOtpPreview: string };
  }).data;
  assert.match(otpReqData.sandboxOtpPreview, /^\d{6}$/);

  const otpVerifyRes = await fetch(`${baseUrl}/verification/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({
      challengeId: otpReqData.challengeId,
      code: otpReqData.sandboxOtpPreview,
    }),
  });
  assert.equal(otpVerifyRes.status, 200);

  // Confirm fail-closed after OTP only
  const afterOtpStatus = await fetch(`${baseUrl}/verification/status`, {
    headers: { Authorization: `Bearer ${applicantToken}` },
  });
  const afterOtpBody = (await afterOtpStatus.json()) as {
    data: { tradingEligibility: { buy: { allowed: boolean } } };
  };
  assert.equal(afterOtpBody.data.tradingEligibility.buy.allowed, false);

  // 4. Sandbox MNO SIM ownership match (Airtel prefix +26097 matches legal name)
  const simRes = await fetch(`${baseUrl}/verification/sim-match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({
      caseId,
      declaredSubscriberName: 'Chanda Mulenga Synthetic',
      mnoNetwork: 'AIRTEL',
    }),
  });
  assert.equal(simRes.status, 200);
  const simBody = (await simRes.json()) as { data: { status: string } };
  assert.equal(simBody.data.status, 'passed');

  // 5. Submit encrypted vault documents (NRC + Supervised Selfie + Payout Proof)
  const nrcNumber = `201993/${uniqueSuffix}/1`;
  const nrcRes = await fetch(`${baseUrl}/verification/vault/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({
      caseId,
      documentType: 'nrc_front',
      documentNumber: nrcNumber,
      holderLegalName: 'Chanda Mulenga Synthetic',
      syntheticPayloadNote: '[SYNTHETIC DEV DATA] NRC front fixture',
    }),
  });
  assert.equal(nrcRes.status, 201);
  const nrcData = ((await nrcRes.json()) as {
    data: { vaultRecordId: string; encryptedAtRest: boolean; duplicateFlagged: boolean };
  }).data;
  assert.equal(nrcData.encryptedAtRest, true);
  assert.equal(nrcData.duplicateFlagged, false);

  const submitRes = await fetch(`${baseUrl}/verification/case/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({ caseId }),
  });
  assert.equal(submitRes.status, 200);

  // 6. KYC Reviewer logs in, accesses vault via JIT audit, and rejects case first
  const revLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'reviewer@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(revLogin.status, 200);
  const revToken = ((await revLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const jitRes = await fetch(`${baseUrl}/verification/vault/${nrcData.vaultRecordId}/jit-access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${revToken}` },
    body: JSON.stringify({ reason: 'Verifying NRC holder name against MNO subscriber match' }),
  });
  assert.equal(jitRes.status, 200);
  const jitBody = (await jitRes.json()) as {
    data: { decryptedPayload: { holderLegalName: string } };
  };
  assert.equal(jitBody.data.decryptedPayload.holderLegalName, 'Chanda Mulenga Synthetic');

  const rejectRes = await fetch(`${baseUrl}/verification/cases/${caseId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${revToken}` },
    body: JSON.stringify({
      decision: 'reject',
      reason: 'Synthetic test rejection to verify independent appeal workflow.',
    }),
  });
  assert.equal(rejectRes.status, 200);

  // 7. Applicant submits appeal
  const appealRes = await fetch(`${baseUrl}/verification/appeals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${applicantToken}` },
    body: JSON.stringify({
      caseId,
      appealReason: 'All synthetic documents and MNO SIM match are accurate; requesting independent review.',
    }),
  });
  assert.equal(appealRes.status, 201);
  const { appealId } = ((await appealRes.json()) as { data: { appealId: string } }).data;

  // Original reviewer cannot adjudicate appeal (403)
  const revAppealAttempt = await fetch(`${baseUrl}/verification/appeals/${appealId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${revToken}` },
    body: JSON.stringify({
      decision: 'upheld',
      reason: 'Attempting to adjudicate own rejection',
    }),
  });
  assert.equal(revAppealAttempt.status, 403);

  // 8. Independent Appeals Officer overturns rejection -> returns case to identity_review
  const appOfficerLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'appeals@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(appOfficerLogin.status, 200);
  const appealsToken = ((await appOfficerLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const overturnRes = await fetch(`${baseUrl}/verification/appeals/${appealId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${appealsToken}` },
    body: JSON.stringify({
      decision: 'overturned',
      reason: 'Independent review confirmed MNO match and valid synthetic identity fixture.',
    }),
  });
  assert.equal(overturnRes.status, 200);

  // 9. KYC Reviewer approves case with seller role -> trading unlocked
  const approveRes = await fetch(`${baseUrl}/verification/cases/${caseId}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${revToken}` },
    body: JSON.stringify({
      decision: 'approve',
      reason: 'All mandatory SecureTrade checks verified in sandbox.',
      grantSellerRole: true,
    }),
  });
  assert.equal(approveRes.status, 200);

  const finalStatusRes = await fetch(`${baseUrl}/verification/status`, {
    headers: { Authorization: `Bearer ${applicantToken}` },
  });
  const finalStatusBody = (await finalStatusRes.json()) as {
    data: { tradingEligibility: { buy: { allowed: boolean }; sell: { allowed: boolean } } };
  };
  assert.equal(finalStatusBody.data.tradingEligibility.buy.allowed, true);
  assert.equal(finalStatusBody.data.tradingEligibility.sell.allowed, true);
});

test('M3 Commerce: Auction bidding (with self-bid block) and Make an Offer -> Accept -> Order', async () => {
  // Login as admin (verified buyer) & seller
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const sellerLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'seller@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(sellerLogin.status, 200);
  const sellerToken = ((await sellerLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  // 1. Create a fresh timed_auction listing as seller -> activate -> self-bid blocked (403) -> buyer bid succeeds (201)
  const auctionCreateRes = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({
      title: 'Samsung Galaxy S24 256GB (Auction Test)',
      description: 'Timed auction test listing ready for supervised inspection at Zachi Solwezi.',
      categorySlug: 'electronics',
      districtCode: 'SOLWEZI',
      listingType: 'auction_bid',
      condition: 'like_new',
      priceNgwee: 950_000,
      startingBidNgwee: 850_000,
      bidIncrementNgwee: 25_000,
      auctionDurationHours: 48,
      quantityAvailable: 1,
      inspectionEligible: true,
    }),
  });
  assert.equal(auctionCreateRes.status, 201);
  const auctionId = ((await auctionCreateRes.json()) as { data: { id: string } }).data.id;

  const activateAuctionRes = await fetch(`${baseUrl}/listings/${auctionId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'active' }),
  });
  assert.equal(activateAuctionRes.status, 200);

  const auctionData = { id: auctionId, currentBidNgwee: 850_000, bidIncrementNgwee: 25_000 };

  // Seller self-bid must fail closed with 403
  const selfBid = await fetch(`${baseUrl}/listings/${auctionData.id}/bids`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({ amountNgwee: auctionData.currentBidNgwee + auctionData.bidIncrementNgwee }),
  });
  assert.equal(selfBid.status, 403);

  // Verified buyer bid succeeds
  const nextBid = auctionData.currentBidNgwee + auctionData.bidIncrementNgwee;
  const validBid = await fetch(`${baseUrl}/listings/${auctionData.id}/bids`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ amountNgwee: nextBid }),
  });
  assert.equal(validBid.status, 201);

  // Clean up temporary auction test listing so it never pollutes the live catalogue
  await fetch(`${baseUrl}/listings/${auctionId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });

  // 2. Create a fresh offer-enabled listing as seller -> buyer makes offer -> seller accepts -> order created
  const offerListingRes = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({
      title: 'LiFePO4 48V 100Ah Solar Battery (Offer Test)',
      description: 'Wall-mounted 5.12kWh LiFePO4 battery pack ready for supervised inspection at Zachi Solwezi.',
      categorySlug: 'solar-energy',
      districtCode: 'SOLWEZI',
      listingType: 'offer_enabled',
      condition: 'new',
      priceNgwee: 1_850_000,
      minOfferNgwee: 1_650_000,
      quantityAvailable: 2,
      inspectionEligible: true,
    }),
  });
  assert.equal(offerListingRes.status, 201);
  const batteryId = ((await offerListingRes.json()) as { data: { id: string } }).data.id;

  // Activate the freshly created listing so buyers can submit offers
  const activateRes = await fetch(`${baseUrl}/listings/${batteryId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'active' }),
  });
  assert.equal(activateRes.status, 200);

  const offerRes = await fetch(`${baseUrl}/listings/${batteryId}/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      offerAmountNgwee: 1_750_000,
      quantity: 1,
      buyerMessage: 'Ready to inspect at Solwezi desk today.',
    }),
  });
  assert.equal(offerRes.status, 201);
  const offerId = ((await offerRes.json()) as { data: { offerId: string } }).data.offerId;

  const acceptRes = await fetch(`${baseUrl}/listings/offers/${offerId}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({ action: 'accept', sellerNote: 'Accepted, see you at Zachi desk.' }),
  });
  assert.equal(acceptRes.status, 200);
  const acceptBody = (await acceptRes.json()) as { data: { status: string; orderNumber: string } };
  assert.equal(acceptBody.data.status, 'accepted');
  assert.ok(acceptBody.data.orderNumber.startsWith('ZB-'));

  // Clean up temporary test listing so it never pollutes the live catalogue
  await fetch(`${baseUrl}/listings/${batteryId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
});

test('Real Estate & Land: browse seeded properties, detail lookup, and viewing inquiry workflow', async () => {
  const listRes = await fetch(`${baseUrl}/properties`);
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as {
    success: boolean;
    data: { total: number; properties: Array<{ id: string; slug: string; transactionType: string }> };
  };
  assert.equal(listBody.success, true);
  assert.ok(listBody.data.total >= 5);

  const detailRes = await fetch(`${baseUrl}/properties/executive-4bed-family-house-kimbale-solwezi`);
  assert.equal(detailRes.status, 200);
  const detailBody = (await detailRes.json()) as {
    data: { id: string; tenureType: string; hasBorehole: boolean };
  };
  assert.equal(detailBody.data.tenureType, 'certificate_of_title');
  assert.equal(detailBody.data.hasBorehole, true);

  // Login as admin (verified buyer) to submit viewing request on seller's seeded property
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const inquiryRes = await fetch(`${baseUrl}/properties/${detailBody.data.id}/inquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      inquiryType: 'viewing_request',
      message: 'Would like to schedule a physical viewing and inspect the Certificate of Title.',
    }),
  });
  assert.equal(inquiryRes.status, 201);
});

test('Admin Site Configuration: public read, fail-closed unauth write, and audited admin update', async () => {
  const pubRes = await fetch(`${baseUrl}/site-config`);
  assert.equal(pubRes.status, 200);
  const pubBody = (await pubRes.json()) as {
    success: boolean;
    data: { brandName: string; mandatoryComplianceLocks: { age18PlusEnforced: boolean } };
  };
  assert.equal(pubBody.success, true);
  assert.equal(pubBody.data.mandatoryComplianceLocks.age18PlusEnforced, true);

  // Unauthenticated PATCH must fail closed with 401
  const unauthRes = await fetch(`${baseUrl}/site-config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tagline: 'Unauthorized Attempt' }),
  });
  assert.equal(unauthRes.status, 401);

  // Login as superadmin and verify audited update
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const updRes = await fetch(`${baseUrl}/site-config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ enableRealEstate: true, enableMobileInstallPrompt: true }),
  });
  assert.equal(updRes.status, 200);

  const auditRes = await fetch(`${baseUrl}/site-config/audit`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(auditRes.status, 200);
  const auditBody = (await auditRes.json()) as { data: { events: Array<{ action: string }> } };
  assert.ok(auditBody.data.events.some((e) => e.action === 'site_config_updated'));
});

test('Services & Trades + Configurable Category/Value Commission Rules', async () => {
  // 1. Public browse seeded services
  const listRes = await fetch(`${baseUrl}/services`);
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as {
    data: { total: number; services: Array<{ id: string; slug: string; serviceCategory: string }> };
  };
  assert.ok(listBody.data.total >= 12);

  // 2. Commission preview differs by category and value tier
  const maidsComm = await fetch(
    `${baseUrl}/commission-rules/preview?scope=services&categoryCode=maids_cleaning&amountNgwee=200000`
  );
  assert.equal(maidsComm.status, 200);
  const maidsData = ((await maidsComm.json()) as { data: { commissionBps: number } }).data;
  assert.equal(maidsData.commissionBps, 500); // 5%

  const carpSmall = await fetch(
    `${baseUrl}/commission-rules/preview?scope=services&categoryCode=carpentry&amountNgwee=500000`
  );
  assert.equal(carpSmall.status, 200);
  assert.equal(((await carpSmall.json()) as { data: { commissionBps: number } }).data.commissionBps, 800); // 8%

  const carpLarge = await fetch(
    `${baseUrl}/commission-rules/preview?scope=services&categoryCode=carpentry&amountNgwee=2000000`
  );
  assert.equal(carpLarge.status, 200);
  assert.equal(((await carpLarge.json()) as { data: { commissionBps: number } }).data.commissionBps, 500); // 5% (>K15,000 tier)

  // 3. Verified customer books a seeded carpentry service with automatic commission snapshot
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const carp = listBody.data.services.find((s) => s.serviceCategory === 'carpentry')!;
  const bookRes = await fetch(`${baseUrl}/services/${carp.id}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      locationArea: 'Kabitaka, Solwezi',
      proposedBudgetNgwee: 400_000,
      jobDetails: 'Need built-in bedroom wardrobe measured and installed.',
    }),
  });
  assert.equal(bookRes.status, 201);
  const bookBody = (await bookRes.json()) as { data: { commission: { commissionBps: number } } };
  assert.equal(bookBody.data.commission.commissionBps, 800);
});

test('AI Recommendations, AI Search, AI Chatbot, and Saved Search Alerts', async () => {
  // 1. AI Recommendations ("Items You May Be Interested In")
  const recRes = await fetch(`${baseUrl}/ai/recommendations?limit=4`);
  assert.equal(recRes.status, 200);
  const recBody = (await recRes.json()) as { data: { items: Array<{ id: string }> } };
  assert.ok(recBody.data.items.length >= 4);

  // 2. Similar Items for the first recommended listing
  const simRes = await fetch(`${baseUrl}/ai/recommendations?listingId=${recBody.data.items[0]!.id}&limit=4`);
  assert.equal(simRes.status, 200);
  const simBody = (await simRes.json()) as { data: { mode: string; items: Array<{ id: string }> } };
  assert.equal(simBody.data.mode, 'similar');
  assert.ok(simBody.data.items.length >= 1);

  // 3. AI Natural-Language Search
  const searchRes = await fetch(`${baseUrl}/ai/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '2 bedroom house in Mushitala under K6000' }),
  });
  assert.equal(searchRes.status, 200);
  const searchBody = (await searchRes.json()) as {
    data: { intent: { scope: string; districtCode: string }; properties: unknown[] };
  };
  assert.equal(searchBody.data.intent.scope, 'real_estate');
  assert.equal(searchBody.data.intent.districtCode, 'SOLWEZI');

  // 4. AI Chatbot
  const chatRes = await fetch(`${baseUrl}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Find me a 5kVA solar inverter in Solwezi' }),
  });
  assert.equal(chatRes.status, 200);
  const chatBody = (await chatRes.json()) as { data: { reply: string; suggestions: unknown[] } };
  assert.ok(chatBody.data.reply.length > 10);

  // 5. Saved Search CRUD + Auto-Notification Trigger
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const createSaved = await fetch(`${baseUrl}/saved-searches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: 'Solwezi Solar Alert',
      scope: 'marketplace',
      queryText: 'solar',
      districtCode: 'SOLWEZI',
      notifyEnabled: true,
    }),
  });
  assert.equal(createSaved.status, 201);
  const savedId = ((await createSaved.json()) as { data: { id: string } }).data.id;

  const listSaved = await fetch(`${baseUrl}/saved-searches`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listSaved.status, 200);

  const delSaved = await fetch(`${baseUrl}/saved-searches/${savedId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delSaved.status, 200);
});

test('Multi-Seller Split Checkout: one payment atomically splits into independent per-seller orders & escrow', async () => {
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const sellerLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'seller@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(sellerLogin.status, 200);
  const sellerToken = ((await sellerLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  // Create two listings owned by two different sellers (Seller A = seller, Seller B = admin)
  const listingARes = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({
      title: 'Split Checkout Test Item — Seller A',
      description: 'Test item owned by Seller A for multi-seller split escrow verification.',
      categorySlug: 'electronics',
      districtCode: 'SOLWEZI',
      listingType: 'fixed_price',
      condition: 'new',
      priceNgwee: 100_000,
      quantityAvailable: 3,
      inspectionEligible: true,
    }),
  });
  assert.equal(listingARes.status, 201);
  const listingAId = ((await listingARes.json()) as { data: { id: string } }).data.id;

  const listingBRes = await fetch(`${baseUrl}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: 'Split Checkout Test Item — Seller B',
      description: 'Test item owned by Seller B for multi-seller split escrow verification.',
      categorySlug: 'hardware-tools',
      districtCode: 'SOLWEZI',
      listingType: 'fixed_price',
      condition: 'new',
      priceNgwee: 200_000,
      quantityAvailable: 3,
      inspectionEligible: true,
    }),
  });
  assert.equal(listingBRes.status, 201);
  const listingBId = ((await listingBRes.json()) as { data: { id: string } }).data.id;

  // Activate both listings
  await fetch(`${baseUrl}/listings/${listingAId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'active' }),
  });
  await fetch(`${baseUrl}/listings/${listingBId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'active' }),
  });

  // Verify cart-sellers resolves both distinct sellers
  const cartSellersRes = await fetch(`${baseUrl}/orders/cart-sellers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listingIds: [listingAId, listingBId] }),
  });
  assert.equal(cartSellersRes.status, 200);
  const sellersMap = ((await cartSellersRes.json()) as {
    data: { sellersByListingId: Record<string, { sellerId: string; sellerName: string }> };
  }).data.sellersByListingId;
  assert.notEqual(sellersMap[listingAId]?.sellerId, sellersMap[listingBId]?.sellerId);

  // Place ONE checkout request with items from both sellers
  const orderRes = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      items: [
        { listingId: listingAId, quantity: 1 },
        { listingId: listingBId, quantity: 1 },
      ],
      fulfilmentMethod: 'pickup_inspection',
      deliveryDistrictCode: 'SOLWEZI',
      paymentMethod: 'mtn_momo',
      payerPhone: '+260963328807',
    }),
  });
  assert.equal(orderRes.status, 201);
  const orderBody = ((await orderRes.json()) as {
    data: {
      checkoutGroupId: string;
      checkoutGroupRef: string;
      sellerCount: number;
      grandTotalNgwee: number;
      orders: Array<{ id: string; orderNumber: string; sellerId: string; totalNgwee: number; handoverCode: string }>;
    };
  }).data;

  assert.equal(orderBody.sellerCount, 2);
  assert.equal(orderBody.orders.length, 2);
  assert.ok(orderBody.checkoutGroupRef.startsWith('CHK-'));
  assert.notEqual(orderBody.orders[0]!.sellerId, orderBody.orders[1]!.sellerId);
  assert.notEqual(orderBody.orders[0]!.orderNumber, orderBody.orders[1]!.orderNumber);
  assert.equal(
    orderBody.orders[0]!.totalNgwee + orderBody.orders[1]!.totalNgwee,
    orderBody.grandTotalNgwee
  );
  assert.equal(orderBody.grandTotalNgwee, 300_000);

  // Clean up temporary test listings
  await fetch(`${baseUrl}/listings/${listingAId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  await fetch(`${baseUrl}/listings/${listingBId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
});

test('Similar Items: strictly enforces same-category boundary (no phone->clothes or agriculture->hardware)', async () => {
  const elecRes = await fetch(`${baseUrl}/listings?category=electronics&pageSize=1`);
  assert.equal(elecRes.status, 200);
  const elecItem = ((await elecRes.json()) as { data: { items: Array<{ id: string }> } }).data.items[0];
  assert.ok(elecItem?.id);

  const elecSimRes = await fetch(`${baseUrl}/ai/recommendations?listingId=${elecItem.id}&limit=6`);
  assert.equal(elecSimRes.status, 200);
  const elecSim = ((await elecSimRes.json()) as {
    data: { items: Array<{ id: string; categorySlug: string }> };
  }).data.items;
  assert.ok(elecSim.length >= 1);
  for (const item of elecSim) {
    assert.equal(item.categorySlug, 'electronics', 'Electronics similar items must never leak other categories');
    assert.notEqual(item.id, elecItem.id);
  }

  const agriRes = await fetch(`${baseUrl}/listings?category=agriculture&pageSize=1`);
  assert.equal(agriRes.status, 200);
  const agriItem = ((await agriRes.json()) as { data: { items: Array<{ id: string }> } }).data.items[0];
  assert.ok(agriItem?.id);

  const agriSimRes = await fetch(`${baseUrl}/ai/recommendations?listingId=${agriItem.id}&limit=6`);
  assert.equal(agriSimRes.status, 200);
  const agriSim = ((await agriSimRes.json()) as {
    data: { items: Array<{ id: string; categorySlug: string }> };
  }).data.items;
  assert.ok(agriSim.length >= 1);
  for (const item of agriSim) {
    assert.equal(item.categorySlug, 'agriculture', 'Agriculture similar items must never leak hardware or other categories');
    assert.notEqual(item.id, agriItem.id);
  }
});

test('Enterprise Notifications: preferences upsert, admin broadcast (RBAC), filter, read/unread & archive/restore', async () => {
  const adminLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@zambid.local', password: 'ZamBidAdmin2026!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = ((await adminLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  const sellerLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'seller@synthetic.zambid.local', password: 'ZamBidDev2026!' }),
  });
  assert.equal(sellerLogin.status, 200);
  const sellerToken = ((await sellerLogin.json()) as { data: { accessToken: string } }).data.accessToken;

  // Non-admin broadcast must fail closed with 403
  const forbiddenBc = await fetch(`${baseUrl}/notifications/admin/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sellerToken}` },
    body: JSON.stringify({ title: 'Unauthorized Test', body: 'Should be blocked by RBAC.' }),
  });
  assert.equal(forbiddenBc.status, 403);

  // Preferences GET + PATCH upsert
  const patchPref = await fetch(`${baseUrl}/notifications/preferences`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ soundEnabled: false, quietHoursStart: '22:00', quietHoursEnd: '06:00' }),
  });
  assert.equal(patchPref.status, 200);
  const getPref = await fetch(`${baseUrl}/notifications/preferences`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(getPref.status, 200);
  const prefBody = ((await getPref.json()) as {
    data: { soundEnabled: boolean; quietHoursStart: string | null; securityEnabled: boolean };
  }).data;
  assert.equal(prefBody.soundEnabled, false);
  assert.equal(prefBody.quietHoursStart, '22:00');
  assert.equal(prefBody.securityEnabled, true);

  // Admin broadcast succeeds
  const bcRes = await fetch(`${baseUrl}/notifications/admin/broadcast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      title: 'Potai Notification Center Upgrade',
      body: 'Real-time SSE alerts, category filtering, and preferences are now live.',
      category: 'system',
      priority: 'high',
      linkHref: '/notifications',
    }),
  });
  assert.equal(bcRes.status, 201);

  // Query active system notifications & exercise read -> unread -> archive -> restore
  const listRes = await fetch(`${baseUrl}/notifications?status=active&category=system&q=Notification%20Center`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listRes.status, 200);
  const listData = ((await listRes.json()) as {
    data: { notifications: Array<{ id: string; priority: string; isRead: boolean }> };
  }).data;
  assert.ok(listData.notifications.length >= 1);
  const notifId = listData.notifications[0]!.id;

  const markRead = await fetch(`${baseUrl}/notifications/${notifId}/read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(markRead.status, 200);

  const markUnread = await fetch(`${baseUrl}/notifications/${notifId}/unread`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(markUnread.status, 200);

  const archiveRes = await fetch(`${baseUrl}/notifications/${notifId}/archive`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(archiveRes.status, 200);

  const restoreRes = await fetch(`${baseUrl}/notifications/${notifId}/restore`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(restoreRes.status, 200);
});

test('AI Concierge v2: multi-turn memory, live Solwezi rent analytics, and ZESCO solar advisor', async () => {
  // 1. Live rent market stats
  const statsRes = await fetch(`${baseUrl}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Average rent in Solwezi suburbs', history: [] }),
  });
  assert.equal(statsRes.status, 200);
  const statsBody = ((await statsRes.json()) as {
    data: { reply: string; suggestions: unknown[]; followUps: string[] };
  }).data;
  assert.ok(statsBody.reply.includes('/mo'));
  assert.ok(statsBody.suggestions.length >= 1);
  assert.ok(statsBody.followUps.length >= 1);

  // 2. Multi-turn conversational follow-up ("Show cheaper options" remembers Real Estate + Solwezi)
  const followUpRes = await fetch(`${baseUrl}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Show cheaper options',
      history: [{ role: 'user', content: '2-bed house in Solwezi' }],
    }),
  });
  assert.equal(followUpRes.status, 200);
  const followUpBody = ((await followUpRes.json()) as {
    data: { intentSummary: string; suggestions: Array<{ tag: string }> };
  }).data;
  assert.ok(followUpBody.intentSummary.includes('Real Estate'));
  assert.ok(followUpBody.suggestions.some((s) => s.tag === 'Real Estate'));

  // 3. ZESCO load shedding solar advisor
  const solarRes = await fetch(`${baseUrl}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Best solar backup for ZESCO load shedding', history: [] }),
  });
  assert.equal(solarRes.status, 200);
  const solarBody = ((await solarRes.json()) as {
    data: { reply: string; suggestions: Array<{ title: string }> };
  }).data;
  assert.ok(solarBody.reply.toLowerCase().includes('zesco'));
  assert.ok(solarBody.suggestions.length >= 1);
});
