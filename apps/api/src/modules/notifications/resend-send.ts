import type { Resend } from 'resend';

export interface ResendSendPayload {
  from: string;
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

/**
 * The single place this codebase talks to Resend.
 *
 * `resend.emails.send()` does NOT throw on a rejected send — it resolves to
 * `{ data, error }`, and every call site in this repo used to `await` it and
 * discard the result entirely. That meant an invalid/revoked `RESEND_API_KEY`,
 * an unverified sender domain, a suppressed recipient or a rate-limit all
 * resolved as success: the OTP endpoint answered "OTP sent successfully",
 * `email_queue` rows were marked `sent`, and nothing ever appeared in the
 * Resend dashboard. Confirmed as the shape of the reported outage — no recent
 * messages in Resend at all, while the API reported healthy sends.
 *
 * This wrapper converts that error channel into a real thrown Error so the
 * caller's existing try/catch, retry and "tell the customer the truth" paths
 * actually run. Never include the API key or full payload in the message.
 */
export async function sendViaResend(resend: Resend, payload: ResendSendPayload): Promise<string> {
  let result: Awaited<ReturnType<Resend['emails']['send']>>;
  try {
    result = await resend.emails.send({
      from: payload.from,
      to: payload.to,
      subject: payload.subject,
      ...(payload.html ? { html: payload.html } : {}),
      ...(payload.text ? { text: payload.text } : {}),
    } as Parameters<Resend['emails']['send']>[0]);
  } catch (err) {
    // Transport-level failure (DNS, TLS, timeout). undici hides the real reason
    // in `.cause`, so surface it or the log just says "fetch failed".
    const cause = (err as { cause?: unknown })?.cause;
    throw new Error(
      `Resend request failed: ${err instanceof Error ? err.message : String(err)}` +
        (cause ? ` (cause: ${String(cause)})` : ''),
    );
  }

  if (result.error) {
    const { name, message } = result.error as { name?: string; message?: string };
    throw new Error(`Resend rejected the message: ${name ?? 'error'} — ${message ?? 'no detail'}`);
  }

  if (!result.data?.id) {
    throw new Error('Resend returned no message id — treating as a failed send');
  }

  return result.data.id;
}
