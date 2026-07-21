import { Module, forwardRef } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { InvoicesRepository } from './invoices.repository';
import { OrdersModule } from '../orders/orders.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [forwardRef(() => OrdersModule), SettingsModule],
  providers: [InvoiceService, InvoicesRepository],
  exports: [InvoiceService, InvoicesRepository],
})
export class InvoicesModule {}
