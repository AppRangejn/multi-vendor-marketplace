import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BPS_DENOMINATOR } from '#common/constants/index.js';
import type { Env } from '#config/env.schema.js';

export const calculateCommission = (amount: number, bps: number): number =>
  Math.floor((amount * bps + BPS_DENOMINATOR / 2) / BPS_DENOMINATOR);

@Injectable()
export class CommissionService {
  readonly rateBps: number;

  constructor(config: ConfigService<Env, true>) {
    this.rateBps = config.get('PLATFORM_COMMISSION_BPS', { infer: true });
  }

  calculate(amount: number, bps: number = this.rateBps): number {
    return calculateCommission(amount, bps);
  }
}
