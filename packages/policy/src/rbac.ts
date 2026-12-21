/**
 * ZamBid RBAC role definitions and segregation-of-duties rules.
 */

export type RoleCode =
  | 'visitor'
  | 'applicant'
  | 'verified_buyer'
  | 'verified_individual_seller'
  | 'business_owner'
  | 'business_staff'
  | 'procurement_buyer'
  | 'approved_supplier'
  | 'collection_agent'
  | 'courier_operator'
  | 'kyc_reviewer'
  | 'moderator'
  | 'risk_analyst'
  | 'dispute_officer'
  | 'appeals_officer'
  | 'finance_reconciler'
  | 'settlement_approver'
  | 'support_officer'
  | 'compliance_officer'
  | 'auditor'
  | 'config_admin'
  | 'superadmin';

export type Permission =
  | 'catalogue:read'
  | 'onboarding:self'
  | 'trade:buy'
  | 'trade:sell'
  | 'trade:message'
  | 'trade:dispute'
  | 'kyc:review'
  | 'kyc:vault_read_jit'
  | 'moderation:manage'
  | 'risk:review'
  | 'dispute:adjudicate'
  | 'dispute:appeal_adjudicate'
  | 'finance:reconcile'
  | 'finance:propose_settlement'
  | 'finance:approve_settlement'
  | 'audit:read'
  | 'config:manage';

const ROLE_PERMISSIONS: Record<RoleCode, readonly Permission[]> = {
  visitor: ['catalogue:read'],
  applicant: ['catalogue:read', 'onboarding:self'],
  verified_buyer: ['catalogue:read', 'onboarding:self', 'trade:buy', 'trade:message', 'trade:dispute'],
  verified_individual_seller: [
    'catalogue:read',
    'onboarding:self',
    'trade:buy',
    'trade:sell',
    'trade:message',
    'trade:dispute',
  ],
  business_owner: [
    'catalogue:read',
    'onboarding:self',
    'trade:buy',
    'trade:sell',
    'trade:message',
    'trade:dispute',
  ],
  business_staff: ['catalogue:read', 'trade:sell', 'trade:message'],
  procurement_buyer: ['catalogue:read', 'trade:buy', 'trade:message'],
  approved_supplier: ['catalogue:read', 'trade:sell', 'trade:message'],
  collection_agent: ['catalogue:read'],
  courier_operator: ['catalogue:read'],
  kyc_reviewer: ['catalogue:read', 'kyc:review', 'kyc:vault_read_jit'],
  moderator: ['catalogue:read', 'moderation:manage'],
  risk_analyst: ['catalogue:read', 'risk:review'],
  dispute_officer: ['catalogue:read', 'dispute:adjudicate'],
  appeals_officer: ['catalogue:read', 'dispute:appeal_adjudicate'],
  finance_reconciler: ['catalogue:read', 'finance:reconcile', 'finance:propose_settlement'],
  settlement_approver: ['catalogue:read', 'finance:reconcile', 'finance:approve_settlement'],
  support_officer: ['catalogue:read'],
  compliance_officer: ['catalogue:read', 'audit:read'],
  auditor: ['catalogue:read', 'audit:read'],
  config_admin: ['catalogue:read', 'config:manage'],
  superadmin: ['catalogue:read', 'audit:read', 'config:manage'],
};

export function hasPermission(roles: readonly RoleCode[], permission: Permission): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role]?.includes(permission) ?? false);
}

/**
 * Segregation of duties: KYC reviewer cannot review their own account.
 */
export function canReviewKycCase(params: {
  actorUserId: string;
  actorRoles: readonly RoleCode[];
  applicantUserId: string;
}): { allowed: boolean; reason?: string } {
  if (!hasPermission(params.actorRoles, 'kyc:review')) {
    return { allowed: false, reason: 'ROLE_NOT_AUTHORISED_FOR_KYC_REVIEW' };
  }
  if (params.actorUserId === params.applicantUserId) {
    return { allowed: false, reason: 'SELF_REVIEW_PROHIBITED' };
  }
  return { allowed: true };
}

/**
 * Segregation of duties: JIT Identity Vault access requires kyc:vault_read_jit,
 * a documented reason, and cannot be used for self-inspection.
 */
export function canAccessVaultRecord(params: {
  actorUserId: string;
  actorRoles: readonly RoleCode[];
  applicantUserId: string;
  reason: string;
}): { allowed: boolean; reason?: string } {
  if (!hasPermission(params.actorRoles, 'kyc:vault_read_jit') && !hasPermission(params.actorRoles, 'dispute:appeal_adjudicate')) {
    return { allowed: false, reason: 'ROLE_NOT_AUTHORISED_FOR_VAULT_ACCESS' };
  }
  if (params.actorUserId === params.applicantUserId) {
    return { allowed: false, reason: 'SELF_VAULT_REVIEW_PROHIBITED' };
  }
  if (params.reason.trim().length < 8) {
    return { allowed: false, reason: 'ACCESS_REASON_REQUIRED' };
  }
  return { allowed: true };
}

/**
 * Independence rule: appeals officer cannot adjudicate their own account
 * or any case they originally reviewed.
 */
export function canAdjudicateAppeal(params: {
  actorUserId: string;
  actorRoles: readonly RoleCode[];
  applicantUserId: string;
  originalReviewerId: string | null;
}): { allowed: boolean; reason?: string } {
  if (!hasPermission(params.actorRoles, 'dispute:appeal_adjudicate')) {
    return { allowed: false, reason: 'ROLE_NOT_AUTHORISED_FOR_APPEALS' };
  }
  if (params.actorUserId === params.applicantUserId) {
    return { allowed: false, reason: 'SELF_APPEAL_REVIEW_PROHIBITED' };
  }
  if (params.originalReviewerId && params.actorUserId === params.originalReviewerId) {
    return { allowed: false, reason: 'ORIGINAL_REVIEWER_INDEPENDENCE_VIOLATION' };
  }
  return { allowed: true };
}

/**
 * Maker-checker control: settlement approver cannot approve their own proposal.
 */
export function canApproveSettlement(params: {
  approverUserId: string;
  approverRoles: readonly RoleCode[];
  proposerUserId: string;
}): { allowed: boolean; reason?: string } {
  if (!hasPermission(params.approverRoles, 'finance:approve_settlement')) {
    return { allowed: false, reason: 'ROLE_NOT_AUTHORISED_FOR_SETTLEMENT_APPROVAL' };
  }
  if (params.approverUserId === params.proposerUserId) {
    return { allowed: false, reason: 'MAKER_CHECKER_VIOLATION' };
  }
  return { allowed: true };
}
