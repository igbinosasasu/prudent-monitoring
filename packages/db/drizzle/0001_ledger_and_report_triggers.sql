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
--> statement-breakpoint
-- Once a version leaves draft, what it says is fixed: a verifier approves
-- exactly what the author submitted, and a published version is what readers
-- saw. Only the workflow fields (status, verifier, verified and published
-- times) may still move. Sending a version back to draft reopens it.
CREATE FUNCTION lock_submitted_report_version() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Report version is %: only a draft can be deleted', OLD.status
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status <> 'draft' AND (
    NEW.report_id IS DISTINCT FROM OLD.report_id
    OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.findings IS DISTINCT FROM OLD.findings
    OR NEW.procured_volume_kg IS DISTINCT FROM OLD.procured_volume_kg
    OR NEW.sold_volume_kg IS DISTINCT FROM OLD.sold_volume_kg
    OR NEW.amendment_reason IS DISTINCT FROM OLD.amendment_reason
    OR NEW.author_id IS DISTINCT FROM OLD.author_id
  ) THEN
    RAISE EXCEPTION 'Report version is %: its content can change only while it is a draft', OLD.status
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER report_versions_lock_submitted
  BEFORE UPDATE OR DELETE ON report_versions
  FOR EACH ROW EXECUTE FUNCTION lock_submitted_report_version();
--> statement-breakpoint
-- Evidence and milestone completions are part of what a version says, so they
-- follow the same rule. FOR SHARE locks the version row until this
-- transaction ends, so it cannot be submitted halfway through the change.
CREATE FUNCTION require_draft_report_version(version_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  version_status report_status;
BEGIN
  SELECT status INTO version_status FROM report_versions
    WHERE id = version_id FOR SHARE;
  -- A missing version is left to the foreign key, which reports it clearly.
  IF FOUND AND version_status <> 'draft' THEN
    RAISE EXCEPTION 'Report version is %: its evidence and milestones can change only while it is a draft', version_status
      USING ERRCODE = 'restrict_violation';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION lock_report_version_children() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM require_draft_report_version(OLD.report_version_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM require_draft_report_version(NEW.report_version_id);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER evidence_lock_submitted
  BEFORE INSERT OR UPDATE OR DELETE ON evidence
  FOR EACH ROW EXECUTE FUNCTION lock_report_version_children();
--> statement-breakpoint
CREATE TRIGGER report_milestones_lock_submitted
  BEFORE INSERT OR UPDATE OR DELETE ON report_milestones
  FOR EACH ROW EXECUTE FUNCTION lock_report_version_children();
