-- Repayments and audit events are ledgers: a row, once written, is never
-- changed or removed. Corrections are new rows (a reversal, a later event).
-- These triggers enforce that for every connection, including the API's own.
-- DROP TABLE is not blocked, so migrations can still restructure the tables.
CREATE FUNCTION reject_ledger_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER repayments_no_update_or_delete
  BEFORE UPDATE OR DELETE ON repayments
  FOR EACH ROW EXECUTE FUNCTION reject_ledger_change();
--> statement-breakpoint
CREATE TRIGGER repayments_no_truncate
  BEFORE TRUNCATE ON repayments
  FOR EACH STATEMENT EXECUTE FUNCTION reject_ledger_change();
--> statement-breakpoint
CREATE TRIGGER audit_events_no_update_or_delete
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION reject_ledger_change();
--> statement-breakpoint
CREATE TRIGGER audit_events_no_truncate
  BEFORE TRUNCATE ON audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION reject_ledger_change();
--> statement-breakpoint
-- A reversal undoes exactly one repayment, so it must carry the same
-- investment and amount, and a reversal cannot be reversed in turn. A CHECK
-- cannot look at another row, hence a trigger. The unique index on
-- reverses_id already stops a repayment being reversed twice.
CREATE FUNCTION check_repayment_reversal() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  original repayments%ROWTYPE;
BEGIN
  IF NEW.reverses_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO original FROM repayments WHERE id = NEW.reverses_id;
  -- A missing original is left to the foreign key, which reports it clearly.
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF original.reverses_id IS NOT NULL THEN
    RAISE EXCEPTION 'A reversal cannot itself be reversed'
      USING ERRCODE = 'check_violation';
  END IF;

  IF original.investment_id <> NEW.investment_id
     OR original.amount_kobo <> NEW.amount_kobo THEN
    RAISE EXCEPTION 'A reversal must have the same investment and amount as the repayment it reverses'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER repayments_check_reversal
  BEFORE INSERT ON repayments
  FOR EACH ROW EXECUTE FUNCTION check_repayment_reversal();
