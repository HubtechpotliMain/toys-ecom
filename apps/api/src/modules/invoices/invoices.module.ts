import { Module, forwardRef } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { InvoicesRepository } from './invoices.repository';
import { OrdersModule } from '../orders/orders.module';
import { SettingsModule } from '../settings/settings.module';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [forwardRef(() => OrdersModule), SettingsModule, MediaModule],
  providers: [InvoiceService, InvoicesRepository],
  exports: [InvoiceService, InvoicesRepository],
})
export class InvoicesModule {}
