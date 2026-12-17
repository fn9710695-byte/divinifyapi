-- Ledger rules enforced by the database itself, so no code path can break them.
--
-- 1. Each line is either a debit or a credit, positive, never both.
-- 2. Every journal entry balances: total debits = total credits.
-- 3. Every line in an entry belongs to the same fund (Zakat never mixes with
--    Sadaqah or platform revenue).
-- 4. Ledger rows are append-only: corrections are reversing entries.

ALTER TABLE "journal_lines"
  ADD CONSTRAINT "journal_line_one_side"
  CHECK ("debit_paise" >= 0 AND "credit_paise" >= 0 AND (("debit_paise" = 0) <> ("credit_paise" = 0)));
--> statement-breakpoint

CREATE OR REPLACE FUNCTION ledger_check_entry() RETURNS trigger AS $$
DECLARE
  v_entry uuid;
  v_debits bigint;
  v_credits bigint;
  v_funds int;
  v_lines int;
BEGIN
  v_entry := NEW.entry_id;

  SELECT COALESCE(SUM(l.debit_paise), 0), COALESCE(SUM(l.credit_paise), 0),
         COUNT(DISTINCT a.fund), COUNT(*)
    INTO v_debits, v_credits, v_funds, v_lines
    FROM journal_lines l
    JOIN ledger_accounts a ON a.id = l.account_id
   WHERE l.entry_id = v_entry;

  IF v_lines < 2 THEN
    RAISE EXCEPTION 'Journal entry % must have at least two lines', v_entry;
  END IF;
  IF v_debits <> v_credits THEN
    RAISE EXCEPTION 'Journal entry % does not balance: debits % credits %', v_entry, v_debits, v_credits;
  END IF;
  IF v_funds <> 1 THEN
    RAISE EXCEPTION 'Journal entry % mixes funds; money may not move between funds', v_entry;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

-- Deferred, so all lines of an entry can be inserted in one transaction first.
CREATE CONSTRAINT TRIGGER "journal_lines_balanced"
  AFTER INSERT ON "journal_lines"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ledger_check_entry();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION ledger_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Ledger rows are append-only; post a reversing entry instead';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER "journal_lines_append_only"
  BEFORE UPDATE OR DELETE ON "journal_lines"
  FOR EACH ROW EXECUTE FUNCTION ledger_append_only();
--> statement-breakpoint

CREATE TRIGGER "journal_entries_append_only"
  BEFORE UPDATE OR DELETE ON "journal_entries"
  FOR EACH ROW EXECUTE FUNCTION ledger_append_only();
--> statement-breakpoint

-- An account's fund can never change after creation.
CREATE OR REPLACE FUNCTION ledger_account_fund_fixed() RETURNS trigger AS $$
BEGIN
  IF NEW.fund <> OLD.fund THEN
    RAISE EXCEPTION 'A ledger account''s fund cannot change';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER "ledger_accounts_fund_fixed"
  BEFORE UPDATE ON "ledger_accounts"
  FOR EACH ROW EXECUTE FUNCTION ledger_account_fund_fixed();
--> statement-breakpoint

-- Booking money sanity.
ALTER TABLE "bookings" ADD CONSTRAINT "booking_amount_positive" CHECK ("amount_paise" > 0);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "booking_time_order" CHECK ("ends_at" > "starts_at");
--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_price_positive" CHECK ("price_paise" > 0);
--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listing_stock_non_negative" CHECK ("stock" IS NULL OR "stock" >= 0);
--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donation_amount_positive" CHECK ("amount_paise" > 0);
--> statement-breakpoint

-- A scholar can't be double-booked: no two live bookings may overlap in time.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "booking_no_overlap"
  EXCLUDE USING gist (
    "scholar_id" WITH =,
    tstzrange("starts_at", "ends_at") WITH &&
  ) WHERE ("status" IN ('AWAITING_PAYMENT', 'PAID', 'CONFIRMED', 'EN_ROUTE', 'IN_PROGRESS'));
