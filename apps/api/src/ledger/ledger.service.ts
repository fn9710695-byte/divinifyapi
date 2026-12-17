import { Inject, Injectable } from '@nestjs/common';
import { Fund } from '@divinifyy/shared';
import { eq, inArray, sql } from 'drizzle-orm';
import { badRequest } from '../common/errors';
import { DB, Database, Tx } from '../db/db.module';
import { journalEntries, journalLines, ledgerAccounts } from '../db/schema';

export type AccountType = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';

export interface AccountRef {
  code: string;
  name: string;
  type: AccountType;
  fund: Fund;
}

export interface PostingLine {
  account: AccountRef;
  debit?: number;
  credit?: number;
}

/**
 * Standard accounts. Codes are prefixed with their fund so a glance at a code
 * tells you which pot of money it belongs to.
 */
export const Accounts = {
  pspClearing: (fund: Fund): AccountRef => ({
    code: `${fund}:PSP_CLEARING`,
    name: `Payment provider clearing (${fund})`,
    type: 'ASSET',
    fund,
  }),
  customerFundsHeld: (): AccountRef => ({
    code: 'OPERATING:CUSTOMER_FUNDS_HELD',
    name: 'Customer money held until service is delivered',
    type: 'LIABILITY',
    fund: 'OPERATING',
  }),
  commissionRevenue: (): AccountRef => ({
    code: 'OPERATING:COMMISSION_REVENUE',
    name: 'Platform commission',
    type: 'REVENUE',
    fund: 'OPERATING',
  }),
  scholarPayable: (scholarId: string): AccountRef => ({
    code: `OPERATING:SCHOLAR_PAYABLE:${scholarId}`,
    name: `Owed to scholar ${scholarId}`,
    type: 'LIABILITY',
    fund: 'OPERATING',
  }),
  sellerPayable: (storefrontId: string): AccountRef => ({
    code: `OPERATING:SELLER_PAYABLE:${storefrontId}`,
    name: `Owed to storefront ${storefrontId}`,
    type: 'LIABILITY',
    fund: 'OPERATING',
  }),
  payableToCause: (fund: Fund, causeId: string): AccountRef => ({
    code: `${fund}:PAYABLE_TO_CAUSE:${causeId}`,
    name: `${fund} owed to cause ${causeId}`,
    type: 'LIABILITY',
    fund,
  }),
};

/**
 * Double-entry ledger. Entries must balance and stay within one fund; the
 * database enforces the same rules (see drizzle/0001_ledger_rules.sql), so
 * this check is a fast, friendly first line of defence.
 */
@Injectable()
export class LedgerService {
  constructor(@Inject(DB) private readonly db: Database) {}

  static validate(lines: PostingLine[]) {
    if (lines.length < 2) throw badRequest('A journal entry needs at least two lines');
    let debits = 0;
    let credits = 0;
    const funds = new Set<Fund>();
    for (const l of lines) {
      const d = l.debit ?? 0;
      const c = l.credit ?? 0;
      if (!Number.isSafeInteger(d) || !Number.isSafeInteger(c) || d < 0 || c < 0) {
        throw badRequest('Ledger amounts must be non-negative whole paise');
      }
      if ((d === 0) === (c === 0)) throw badRequest('Each line must be either a debit or a credit');
      debits += d;
      credits += c;
      funds.add(l.account.fund);
    }
    if (debits !== credits) throw badRequest(`Entry does not balance: ${debits} vs ${credits}`);
    if (funds.size !== 1) throw badRequest('An entry may not move money between funds');
  }

  /** Post a balanced entry. Pass a transaction to make it part of a larger change. */
  async post(
    entry: { description: string; reference: string; lines: PostingLine[] },
    tx: Tx = this.db,
  ) {
    LedgerService.validate(entry.lines);

    const refs = entry.lines.map((l) => l.account);
    const unique = [...new Map(refs.map((r) => [r.code, r])).values()];
    await tx.insert(ledgerAccounts).values(unique).onConflictDoNothing({ target: ledgerAccounts.code });
    const accounts = await tx
      .select({ id: ledgerAccounts.id, code: ledgerAccounts.code })
      .from(ledgerAccounts)
      .where(inArray(ledgerAccounts.code, unique.map((u) => u.code)));
    const idByCode = new Map(accounts.map((a) => [a.code, a.id]));

    const [je] = await tx
      .insert(journalEntries)
      .values({ description: entry.description, reference: entry.reference })
      .returning({ id: journalEntries.id });

    await tx.insert(journalLines).values(
      entry.lines.map((l) => ({
        entryId: je.id,
        accountId: idByCode.get(l.account.code)!,
        debitPaise: l.debit ?? 0,
        creditPaise: l.credit ?? 0,
      })),
    );
    return je.id;
  }

  /**
   * Balance of an account in paise, signed by its normal side:
   * assets and expenses are debit-normal, liabilities and revenue credit-normal.
   */
  async balance(code: string, tx: Tx = this.db): Promise<number> {
    const [acct] = await tx.select().from(ledgerAccounts).where(eq(ledgerAccounts.code, code));
    if (!acct) return 0;
    const [row] = await tx
      .select({
        debits: sql<string>`COALESCE(SUM(${journalLines.debitPaise}), 0)`,
        credits: sql<string>`COALESCE(SUM(${journalLines.creditPaise}), 0)`,
      })
      .from(journalLines)
      .where(eq(journalLines.accountId, acct.id));
    const net = Number(row.debits) - Number(row.credits);
    return acct.type === 'ASSET' || acct.type === 'EXPENSE' ? net : -net;
  }
}
