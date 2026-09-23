import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
  }>;
}

const defaultSmsTemplate =
  'Your Techpotli OTP is {otp}. Valid for 5 minutes. Do not share with anyone. Regards, TECHPOTLI E-COMMERCE PRIVATE LIMITED';

interface NimbusResponse {
  Status: string;
  MessageId?: string;
  Message?: string;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length > 10) {
    return `+${digits.slice(0, -10)}XXXXXXXXXX`;
  }
  return '+XXXXXXXXXX';
}

@Injectable()
export class NimbusSmsProvider implements SmsProvider {
  private readonly logger = new Logger(NimbusSmsProvider.name);
  private readonly endpoint: string;
  private readonly userId: string;
  private readonly password: string;
  private readonly senderId: string;
  private readonly entityId: string;
  private readonly templateId: string;
  private readonly smsTemplate: string;

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {
    // Railway has NIMBUS_BASE_URL set to the correct SendSms endpoint.
    // NIMBUS_SMS_API_URL may point to the legacy SendSingleApi which
    // returns HTML — use it only as a fallback if BASE_URL is absent.
    this.endpoint =
      config.get<string>('NIMBUS_BASE_URL', { infer: true }) ??
      'http://nimbusit.biz/Api/smsapi/SendSms';
    this.userId =
      config.get<string>('NIMBUS_USER_ID', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_USER_ID', { infer: true }) ??
      '';
    this.password =
      config.get<string>('NIMBUS_PASSWORD', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_PASSWORD', { infer: true }) ??
      '';
    this.senderId =
      config.get<string>('NIMBUS_SENDER_ID', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_SENDER_ID', { infer: true }) ??
      '';
    this.entityId =
      config.get<string>('NIMBUS_ENTITY_ID', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_ENTITY_ID', { infer: true }) ??
      '';
    this.templateId =
      config.get<string>('NIMBUS_TEMPLATE_ID', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_TEMPLATE_ID', { infer: true }) ??
      '';
    this.smsTemplate = config.get<string>('OTP_SMS_TEMPLATE', { infer: true }) ?? defaultSmsTemplate;

    // Normalize template: when stored as a Railway env var, \n becomes a
    // literal backslash-n pair (5C 6E) which encodeURIComponent turns into
    // %5Cn. Nimbus rejects that. Replace literal \\n with a space so the
    // SMS always contains clean ASCII text.
    this.smsTemplate = this.smsTemplate.replace(/\\n/g, ' ');

    this.logger.log(
      JSON.stringify({
        endpoint: this.endpoint,
        userId: this.userId ? 'set' : 'MISSING',
        senderId: this.senderId ? 'set' : 'MISSING',
        entityId: this.entityId ? 'set' : 'MISSING',
        templateId: this.templateId ? 'set' : 'MISSING',
      }),
    );
  }

  async sendOtp(phone: string, code: string): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
  }> {
    const maskedPhone = maskPhone(phone);

    try {
      if (this.userId === '' || this.password === '') {
        if (process.env['NODE_ENV'] !== 'production') {
          this.logger.warn(
            JSON.stringify({
              phone: maskPhone(phone),
              devStub: true,
              message: 'SMS credentials missing — using dev stub. OTP will be logged below.',
              otp: code,
            }),
          );
          return {
            success: true,
            messageId: `dev-stub-${Date.now()}`,
            error: undefined,
          };
        }
        return { success: false, error: 'SMS provider not configured' };
      }

      const digits = phone.replace(/\D/g, '');
      const tenDigitPhone = digits.length > 10 ? digits.slice(-10) : digits;
      if (tenDigitPhone.length !== 10) {
        return { success: false, error: `Invalid phone format: ${maskedPhone}` };
      }

      const message = this.smsTemplate.replace(/\{otp\}/g, code);

      // Nimbus expects a JSON body. Form-encoded (x-www-form-urlencoded)
      // returns "Invalid JSON format." errors.
      const payload = {
        UserID: this.userId,
        Password: this.password,
        SenderID: this.senderId,
        Phno: tenDigitPhone,
        Msg: message,
        EntityID: this.entityId,
        TemplateID: this.templateId,
      };

      this.logger.log(
        JSON.stringify({
          phone: maskedPhone,
          httpMethod: 'POST',
          endpoint: this.endpoint,
          contentType: 'application/json',
        }),
      );

      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: NimbusResponse;
      try {
        data = JSON.parse(rawText) as NimbusResponse;
      } catch {
        this.logger.error(
          JSON.stringify({
            phone: maskedPhone,
            httpStatus: res.status,
            contentType: res.headers.get('content-type'),
            rawSnippet: rawText.slice(0, 200),
          }),
        );
        return {
          success: false,
          error: `SMS provider returned non-JSON (HTTP ${res.status}). Check endpoint URL.`,
        };
      }
      const status = (data.Status ?? '').toUpperCase();

      this.logger.log(
        JSON.stringify({
          phone: maskedPhone,
          httpStatus: res.status,
          nimbusStatus: status,
          messageId: data.MessageId,
          message: data.Message,
          rawResponse: rawText.slice(0, 300),
        }),
      );

      if (status === 'OK') {
        const messageId = data.MessageId;
        const idMatch = typeof messageId === 'string' ? messageId.match(/(\d+)/) : null;
        return { success: true, messageId: idMatch ? idMatch[1] : messageId };
      }

      const errorMsg = data.Message ?? `Nimbus returned ${status}`;
      this.logger.warn(
        JSON.stringify({ phone: maskedPhone, status, error: errorMsg }),
      );
      return { success: false, error: errorMsg };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(
        JSON.stringify({ phone: maskedPhone, status: 'ERROR', error: errorMsg }),
      );
      return { success: false, error: errorMsg };
    }
  }
}

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly smsProvider: NimbusSmsProvider) {}

  async sendOtp(phone: string, code: string) {
    this.logger.log(`Sending OTP to ${maskPhone(phone)}`);
    const result = await this.smsProvider.sendOtp(phone, code);
    if (!result.success) {
      this.logger.warn(`OTP delivery failed for ${maskPhone(phone)}: ${result.error}`);
    }
    return result;
  }
}
