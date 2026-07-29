import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { createDatabase } from '@repo/database';
import { AppConfigService } from '../config/config.service';
import { DRIZZLE } from '../common/constants';

type DrizzleClient = ReturnType<typeof createDatabase>;

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): DrizzleClient =>
        createDatabase(config.databaseUrl, { max: config.databasePoolMax }),
    },
  ],
  exports: [DRIZZLE],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(DRIZZLE) private readonly drizzle: DrizzleClient) {}

  async onModuleDestroy() {
    await this.drizzle.client.end();
  }
}
