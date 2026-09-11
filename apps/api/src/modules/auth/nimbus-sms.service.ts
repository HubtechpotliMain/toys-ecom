import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  async sendOtp(phone: string, code: string): Promise<{ success: boolean }> {
    try {
      const url = process.env.NIMBUS_SMS_API_URL || 'http://nimbusit.biz/Api/smsapi/SendSms';
      const payload = {
        UserId: process.env.NIMBUS_SMS_USER_ID,
        Password: process.env.NIMBUS_SMS_PASSWORD,
        SenderID: process.env.NIMBUS_SMS_SENDER_ID,
        Phno: phone,
        Msg: `Your Khilona Junction verification code is ${code}. Do not share this with anyone.`,
        EntityID: process.env.NIMBUS_SMS_ENTITY_ID,
        TemplateID: process.env.NIMBUS_SMS_TEMPLATE_ID,
        DlrUrl: process.env.NIMBUS_SMS_DLR_URL,
        FlashMsg: 0,
        CampaignName: 'Khilona Junction OTP',
      };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      this.logger.debug(`Nimbus response status: ${res.status}`);
      return { success: true };
    } catch (err) {
      this.logger.error(`Nimbus SMS request failed: ${err instanceof Error ? err.message : err}`);
      return { success: false };
    }
  }
}
