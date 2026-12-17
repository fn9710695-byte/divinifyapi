import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DONATION_FUNDS,
  Fund,
  MetalRates,
  NisabBasis,
  ZAKAT_RULES_VERSION,
  ZakatAssets,
  ZakatLiabilities,
  calculateZakat,
} from '@divinifyy/shared';
import { and, arrayContains, desc, eq } from 'drizzle-orm';
import { badRequest, notFound } from '../common/errors';
import { DB, Database, Tx } from '../db/db.module';
import { causes, donations } from '../db/schema';
import { Accounts, LedgerService } from '../ledger/ledger.service';

@Injectable()
export class GivingService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly ledger: LedgerService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Today's gold and silver prices. Configured for now; production should load
   * them daily from a trusted bullion rate feed and store each day's value.
   */
  metalRates(): MetalRates & { source: string } {
    return {
      goldPerGramPaise: Number(this.config.get('GOLD_PER_GRAM_PAISE', 760_000)),
      silverPerGramPaise: Number(this.config.get('SILVER_PER_GRAM_PAISE', 9_500)),
      source: 'config',
    };
  }

  calculate(assets: ZakatAssets, liabilities: ZakatLiabilities, basis: NisabBasis) {
    const rates = this.metalRates();
    return { ...calculateZakat(assets, liabilities, rates, basis), rates };
  }

  async listCauses(fund?: Fund) {
    const where = [eq(causes.active, true)];
    if (fund) where.push(arrayContains(causes.allowedFunds, [fund]));
    return this.db.select().from(causes).where(and(...where));
  }

  async createCause(input: {
    name: string;
    description?: string;
    allowedFunds: Fund[];
    has80G?: boolean;
    hasFcra?: boolean;
    approvedBy: string;
  }) {
    if (input.allowedFunds.some((f) => !DONATION_FUNDS.includes(f))) {
      throw badRequest('Causes can only receive donation funds');
    }
    const [c] = await this.db.insert(causes).values(input).returning();
    return c;
  }

  /** Create a pending donation. The money is recorded only when payment is captured. */
  async createDonation(donorId: string, input: { causeId: string; fund: Fund; amountPaise: number }) {
    if (!DONATION_FUNDS.includes(input.fund)) throw badRequest('Not a donation fund');
    if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise < 100) {
      throw badRequest('Minimum donation is ₹1');
    }
    const [cause] = await this.db.select().from(causes).where(eq(causes.id, input.causeId));
    if (!cause || !cause.active) throw notFound('Cause');
    if (!cause.allowedFunds.includes(input.fund)) {
      throw badRequest(`This cause is not approved to receive ${input.fund}`);
    }
    const [d] = await this.db
      .insert(donations)
      .values({
        donorId,
        causeId: cause.id,
        fund: input.fund,
        amountPaise: input.amountPaise,
        rulesVersion: input.fund === 'ZAKAT' ? ZAKAT_RULES_VERSION : null,
      })
      .returning();
    return d;
  }

  async get(id: string, tx: Tx = this.db) {
    const [d] = await tx.select().from(donations).where(eq(donations.id, id));
    if (!d) throw notFound('Donation');
    return d;
  }

  async forDonor(donorId: string) {
    return this.db
      .select()
      .from(donations)
      .where(eq(donations.donorId, donorId))
      .orderBy(desc(donations.createdAt));
  }

  /**
   * Called by payments. The money goes straight into the fund's own accounts
   * and is owed to the cause; it never touches platform revenue.
   */
  async onPaymentCaptured(tx: Tx, donationId: string, amountPaise: number) {
    const [d] = await tx.select().from(donations).where(eq(donations.id, donationId)).for('update');
    if (!d) throw notFound('Donation');
    if (d.status !== 'AWAITING_PAYMENT') return;
    if (d.amountPaise !== amountPaise) throw badRequest('Captured amount does not match the donation');

    await tx.update(donations).set({ status: 'RECEIVED' }).where(eq(donations.id, donationId));
    await this.ledger.post(
      {
        description: `${d.fund} received for cause`,
        reference: `donation:${d.id}`,
        lines: [
          { account: Accounts.pspClearing(d.fund), debit: d.amountPaise },
          { account: Accounts.payableToCause(d.fund, d.causeId), credit: d.amountPaise },
        ],
      },
      tx,
    );
  }

  /** How much of a fund is owed to a cause right now. */
  owedToCause(fund: Fund, causeId: string) {
    return this.ledger.balance(Accounts.payableToCause(fund, causeId).code);
  }
}
