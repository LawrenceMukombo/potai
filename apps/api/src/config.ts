import 'dotenv/config';

const isProduction = process.env.NODE_ENV === 'production';

function requireSecret(name: string, devFallback: string): string {
  const value = process.env[name];
  if (value && value.length >= 24) {
    return value;
  }
  if (isProduction) {
    throw new Error(`Missing or weak required secret environment variable: ${name}`);
  }
  return devFallback;
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(process.env.PORT ?? 4000),
  appOrigin: process.env.APP_ORIGIN ?? 'http://localhost:3000',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://zambid_dev:zambid_dev_local_only@127.0.0.1:5444/zambid_dev',
  jwtAccessSecret: requireSecret(
    'JWT_ACCESS_SECRET',
    'dev_only_replace_with_64_byte_random_access_secret_zambid'
  ),
  jwtRefreshSecret: requireSecret(
    'JWT_REFRESH_SECRET',
    'dev_only_replace_with_64_byte_random_refresh_secret_zambid'
  ),
  vaultEncryptionKey: requireSecret(
    'VAULT_ENCRYPTION_KEY',
    'dev_only_replace_with_64_byte_random_vault_encryption_key_zambid'
  ),
  jwtAccessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
  jwtRefreshTtlSeconds: Number(process.env.JWT_REFRESH_TTL_SECONDS ?? 604800),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  sandboxMode: process.env.SANDBOX_MODE !== 'false' && !isProduction,
  protectedPaymentLive: process.env.PROTECTED_PAYMENT_LIVE === 'true',
  biometricLivenessLive: process.env.BIOMETRIC_LIVENESS_LIVE === 'true',
  mnoSimMatchLive: process.env.MNO_SIM_MATCH_LIVE === 'true',
  paymentGatewayProvider: process.env.PAYMENT_GATEWAY_PROVIDER ?? 'potai_boz_escrow',
  paymentGatewayBaseUrl: process.env.PAYMENT_GATEWAY_BASE_URL ?? '',
  paymentGatewayApiKey: process.env.PAYMENT_GATEWAY_API_KEY ?? '',
  paymentGatewayWebhookSecret: process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET ?? '',
  bozApprovalReference: process.env.BOZ_APPROVAL_REFERENCE ?? 'BoZ-LIVE-AUTHORISED',
};
