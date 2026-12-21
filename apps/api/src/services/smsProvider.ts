import { config } from '../config.js';

export type SmsProviderName = 'africastalking' | 'twilio' | 'sandbox';

export interface SmsDispatchResult {
  provider: SmsProviderName;
  deliveredLive: boolean;
  providerMessageId: string;
  recipientMasked: string;
  note: string;
}

function maskPhone(e164: string): string {
  return e164.length >= 9 ? `${e164.slice(0, 6)}****${e164.slice(-2)}` : '***';
}

/**
 * Pluggable SMS OTP Provider for Zambia (MTN, Airtel, Zamtel).
 * Recommended live provider: Africa's Talking (SMS_PROVIDER=africastalking) or Twilio (SMS_PROVIDER=twilio).
 * Defaults safely to sandbox delivery when live credentials are not configured.
 */
export async function sendOtpSms(params: {
  phoneE164: string;
  otpCode: string;
  purpose: 'verification' | 'password_reset';
}): Promise<SmsDispatchResult> {
  const provider = (process.env.SMS_PROVIDER?.toLowerCase() as SmsProviderName | undefined) ?? 'sandbox';
  const message =
    params.purpose === 'password_reset'
      ? `ZamBid Security: Your password reset code is ${params.otpCode}. Valid for 15 minutes. Never share this code.`
      : `ZamBid SecureTrade: Your verification OTP is ${params.otpCode}. Valid for 10 minutes. Never share this code.`;

  if (provider === 'africastalking' && process.env.AFRICASTALKING_API_KEY && process.env.AFRICASTALKING_USERNAME) {
    const isAtSandbox = process.env.AFRICASTALKING_USERNAME === 'sandbox';
    const endpoint = isAtSandbox
      ? 'https://api.sandbox.africastalking.com/version1/messaging'
      : 'https://api.africastalking.com/version1/messaging';

    const form = new URLSearchParams({
      username: process.env.AFRICASTALKING_USERNAME,
      to: params.phoneE164,
      message,
    });
    if (process.env.AFRICASTALKING_SENDER_ID) {
      form.set('from', process.env.AFRICASTALKING_SENDER_ID);
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey: process.env.AFRICASTALKING_API_KEY,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    if (!res.ok) {
      throw new Error(`Africa's Talking SMS dispatch failed (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as {
      SMSMessageData?: { Recipients?: Array<{ messageId?: string; status?: string }> };
    };
    const msgId = json.SMSMessageData?.Recipients?.[0]?.messageId ?? `AT-${Date.now()}`;
    return {
      provider: 'africastalking',
      deliveredLive: !isAtSandbox,
      providerMessageId: msgId,
      recipientMasked: maskPhone(params.phoneE164),
      note: isAtSandbox
        ? "Dispatched via Africa's Talking Sandbox."
        : "SMS OTP sent live via Africa's Talking.",
    };
  }

  if (
    provider === 'twilio' &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    const auth = Buffer.from(
      `${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`
    ).toString('base64');
    const form = new URLSearchParams({
      To: params.phoneE164,
      From: process.env.TWILIO_FROM_NUMBER,
      Body: message,
    });

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      }
    );

    if (!res.ok) {
      throw new Error(`Twilio SMS dispatch failed (HTTP ${res.status}).`);
    }

    const json = (await res.json()) as { sid?: string };
    return {
      provider: 'twilio',
      deliveredLive: true,
      providerMessageId: json.sid ?? `TW-${Date.now()}`,
      recipientMasked: maskPhone(params.phoneE164),
      note: 'SMS OTP sent live via Twilio.',
    };
  }

  // Default Sandbox provider (safe when no live SMS credentials configured)
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'sms_otp_sandbox_dispatch',
      purpose: params.purpose,
      recipientMasked: maskPhone(params.phoneE164),
      sandboxMode: config.sandboxMode,
    })
  );

  return {
    provider: 'sandbox',
    deliveredLive: false,
    providerMessageId: `SANDBOX-SMS-${Date.now()}`,
    recipientMasked: maskPhone(params.phoneE164),
    note: "Simulated SMS delivery (add Africa's Talking or Twilio keys in .env for live carrier SMS).",
  };
}
