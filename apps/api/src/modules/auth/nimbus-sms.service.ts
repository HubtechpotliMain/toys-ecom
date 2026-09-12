import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface NimbusResponse {
  Status: string;
  MessageId?: string;
  Message?: string;
}

function maskPhone(phone: string): string {
  const hasPlus = phone.startsWith('+');
  const digits = phone.replace(/\D/g, '');

  if (digits.length > 10) {
    const countryCode = digits.slice(0, digits.length - 10);
    return hasPlus ? `+${countryCode}XXXXXXXXXX` : `${countryCode}XXXXXXXXXX`;
  }

  return hasPlus ? '+XXXXXXXXXX' : 'XXXXXXXXXX';
}

@Injectable()
export class NimbusSmsProvider {
  private readonly logger = new Logger(NimbusSmsProvider.name);
  private readonly endpoint: string;
  private readonly userId: string;
  private readonly password: string;
  private readonly senderId: string;
  private readonly entityId: string;
  private readonly templateId: string;

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {
    this.endpoint = config.get<string>('NIMBUS_SMS_API_URL', { infer: true }) ??
      'http://nimbusit.biz/Api/smsapi/SendSms';
    this.userId = config.get<string>('NIMBUS_SMS_USER_ID', { infer: true }) ?? '';
    this.password = config.get<string>('NIMBUS_SMS_PASSWORD', { infer: true }) ?? '';
    this.senderId = config.get<string>('NIMBUS_SMS_SENDER_ID', { infer: true }) ?? '';
    this.entityId = config.get<string>('NIMBUS_SMS_ENTITY_ID', { infer: true }) ?? '';
    this.templateId = config.get<string>('NIMBUS_SMS_TEMPLATE_ID', { infer: true }) ?? '';
  }

  async sendOtp(phone: string, code: string): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
  }> {
    const maskedPhone = maskPhone(phone);
    const timestamp = new Date().toISOString();

    try {
      const body = new URLSearchParams();
      body.set('UserId', this.userId);
      body.set('Password', this.password);
      body.set('SenderID', this.senderId);
      body.set('Phno', phone);
      body.set('Msg', 'Your Khilona Junction verification code is ' + code + '. Do not share this code with anyone.');
      body.set('EntityID', this.entityId);
      body.set('TemplateID', this.templateId);
      body.set('FlashMsg', '0');
      body.set('CampaignName', 'Khilona Junction OTP');

      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(10_000),
      });

      const data: NimbusResponse = await res.json();
      const status = (data.Status ?? '').toUpperCase();

      this.logger.log(
        JSON.stringify({ phone: maskedPhone, status, timestamp, messageId: data.MessageId }),
      );

      if (status === 'OK') {
        return { success: true, messageId: data.MessageId };
      }

      const errorMsg = data.Message ?? `Nimbus returned ${status}`;
      this.logger.warn(
        JSON.stringify({ phone: maskedPhone, status, error: errorMsg, timestamp }),
      );
      return { success: false, error: errorMsg };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(
        JSON.stringify({ phone: maskedPhone, status: 'ERROR', error: errorMsg, timestamp }),
      );
      return { success: false, error: errorMsg };
    }
  }

  /**
   * Nimbus responses sometimes include a message ID in the response body.
   * Extract it if present so we can correlate with delivery receipts.
   */
  private extractMessageId(text: string): string | undefined {
    const match = text.match(/(\d{5,})/);
    return match?.[1];
  }
}
