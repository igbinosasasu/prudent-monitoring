ALTER TABLE "evidence" DROP CONSTRAINT "evidence_storage_key_unique";--> statement-breakpoint
DROP INDEX "risk_alerts_one_open_per_kind";--> statement-breakpoint
ALTER TABLE "report_versions" ADD COLUMN "return_note" text;--> statement-breakpoint
CREATE INDEX "evidence_storage_key_idx" ON "evidence" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_alerts_one_open_per_breach" ON "risk_alerts" USING btree ("transaction_id","kind",coalesce("details" ->> 'milestoneId', '')) WHERE "risk_alerts"."status" = 'open';--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_version_storage_key_unique" UNIQUE("report_version_id","storage_key");--> statement-breakpoint
-- Written by hand: drizzle-kit does not track triggers. The visit date decides
-- which report is current, so a report's title and visit date are fixed once
-- its first version leaves draft.
CREATE FUNCTION lock_report_heading() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.title, NEW.visited_on, NEW.transaction_id)
     IS DISTINCT FROM (OLD.title, OLD.visited_on, OLD.transaction_id)
     AND NOT EXISTS (
       SELECT 1 FROM report_versions
       WHERE report_id = OLD.id AND version = 1 AND status = 'draft'
     ) THEN
    RAISE EXCEPTION 'Report % has been submitted: its title and visit date can change only while version 1 is a draft', OLD.id
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER monitoring_reports_lock_heading
BEFORE UPDATE ON monitoring_reports
FOR EACH ROW EXECUTE FUNCTION lock_report_heading();
