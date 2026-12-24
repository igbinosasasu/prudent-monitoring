ALTER TABLE "report_versions" DROP CONSTRAINT "report_versions_amendment_reason";--> statement-breakpoint
ALTER TABLE "repayments" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "recommendations" ADD COLUMN "completed_by" text;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_completed_by_user_id_fk" FOREIGN KEY ("completed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_amendment_reason" CHECK (case when "report_versions"."version" = 1 then "report_versions"."amendment_reason" is null
        else length(trim(coalesce("report_versions"."amendment_reason", ''))) > 0 end);--> statement-breakpoint
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_reason_on_reversal" CHECK (case when "repayments"."reverses_id" is null then "repayments"."reason" is null
        else length(trim(coalesce("repayments"."reason", ''))) > 0 end);--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_completion_matches_status" CHECK (("recommendations"."status" = 'completed') = ("recommendations"."completed_at" is not null and "recommendations"."completed_by" is not null)
        and ("recommendations"."completed_at" is null) = ("recommendations"."completed_by" is null));