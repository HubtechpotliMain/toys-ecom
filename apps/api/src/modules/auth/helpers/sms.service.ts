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
    this.endpoint =
      config.get<string>('NIMBUS_BASE_URL', { infer: true }) ??
      config.get<string>('NIMBUS_SMS_API_URL', { infer: true }) ??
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
      // Extract 10-digit phone from E.164 (+91XXXXXXXXXX → 9876543210)
      const digits = phone.replace(/\D/g, '');
      const tenDigitPhone = digits.length > 10 ? digits.slice(-10) : digits;
      if (tenDigitPhone.length !== 10) {
        return { success: false, error: `Invalid phone format: ${maskedPhone}` };
      }

      // Build the OTP message: replace {otp} with the actual code
      const message = this.smsTemplate.replace(/\{otp\}/g, code);

      // URL-encode password and message as required by Nimbus docs
      const encodedPassword = encodeURIComponent(this.password);
      const encodedMessage = encodeURIComponent(message);

      // Build GET URL with query parameters (as per Nimbus documentation)
      const query = new URLSearchParams({
        UserID: this.userId,
        Password: encodedPassword,
        SenderID: this.senderId,
        Phno: tenDigitPhone,
        Msg: encodedMessage,
        EntityID: this.entityId,
        TemplateID: this.templateId,
      });

      const url = `${this.endpoint}?${query.toString()}`;

      this.logger.log(
        JSON.stringify({ phone: maskedPhone, endpoint: this.endpoint }),
      );

      const res = await fetch(url, { method: 'GET' });

      this.logger.log(
        JSON.stringify({
          phone: maskedPhone,
          httpStatus: res.status,
        }),
      );

      const data: NimbusResponse = await res.json();
      const status = (data.Status ?? '').toUpperCase();

      this.logger.log(
        JSON.stringify({
          phone: maskedPhone,
          httpStatus: res.status,
          nimbusStatus: status,
          messageId: data.MessageId,
          message: data.Message,
        }),
      );

      if (status === 'OK') {
        const messageId = data.MessageId;
        // MessageId may come as "Message ID : 56" — extract just the number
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
