import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { DataProtection } from './data-protection';

@Global()
@Module({
  providers: [
    {
      provide: DataProtection,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new DataProtection(
          config.get('DATA_ENCRYPTION_KEY', { infer: true }),
          config.get('DATA_HMAC_KEY', { infer: true }),
        ),
    },
  ],
  exports: [DataProtection],
})
export class CryptoModule {}
