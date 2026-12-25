ALTER TYPE "public"."risk_alert_kind" ADD VALUE 'price_below_plan';--> statement-breakpoint
ALTER TYPE "public"."risk_alert_kind" ADD VALUE 'manual';--> statement-breakpoint
DROP INDEX "risk_alerts_one_open_per_breach";--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD COLUMN "raised_by" text;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD COLUMN "finding" text;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD COLUMN "closed_by" text;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD COLUMN "close_note" text;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_raised_by_user_id_fk" FOREIGN KEY ("raised_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "risk_alerts_one_open_per_breach" ON "risk_alerts" USING btree ("transaction_id","kind",coalesce("details" ->> 'milestoneId', "details" ->> 'id', '')) WHERE "risk_alerts"."status" = 'open';--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_manual_has_finding" CHECK (("risk_alerts"."kind"::text = 'manual') = ("risk_alerts"."raised_by" is not null)
        and ("risk_alerts"."raised_by" is null) = ("risk_alerts"."title" is null)
        and ("risk_alerts"."raised_by" is null) = ("risk_alerts"."finding" is null)
        and ("risk_alerts"."raised_by" is null or "risk_alerts"."report_version_id" is not null));--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_manual_closed_with_note" CHECK (("risk_alerts"."closed_by" is null) = ("risk_alerts"."close_note" is null)
        and ("risk_alerts"."closed_by" is not null) = ("risk_alerts"."kind"::text = 'manual' and "risk_alerts"."status" = 'resolved'));