CREATE TYPE "public"."organisation_kind" AS ENUM('investor', 'investee');--> statement-breakpoint
CREATE TYPE "public"."price_origin" AS ENUM('live', 'recorded', 'simulated');--> statement-breakpoint
CREATE TYPE "public"."recommendation_status" AS ENUM('open', 'completed');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('draft', 'in_review', 'verified', 'published', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."responsible_party" AS ENUM('investor', 'investee', 'prudent');--> statement-breakpoint
CREATE TYPE "public"."risk_alert_kind" AS ENUM('procurement_shortfall', 'low_stock_cover', 'milestone_overdue');--> statement-breakpoint
CREATE TYPE "public"."risk_alert_severity" AS ENUM('warning', 'critical');--> statement-breakpoint
CREATE TYPE "public"."risk_alert_status" AS ENUM('open', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."transaction_status" AS ENUM('active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('prudent_analyst', 'prudent_verifier', 'investor', 'investee');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"transaction_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" NOT NULL,
	"organisation_id" uuid,
	"organisation_kind" "organisation_kind",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_organisation_matches_role" CHECK (case "user"."role"
        when 'investor' then "user"."organisation_id" is not null and "user"."organisation_kind" = 'investor'
        when 'investee' then "user"."organisation_id" is not null and "user"."organisation_kind" = 'investee'
        else "user"."organisation_id" is null and "user"."organisation_kind" is null
      end)
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exchange_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"base" char(3) NOT NULL,
	"quote" char(3) NOT NULL,
	"rate" numeric(20, 8) NOT NULL,
	"observed_on" date NOT NULL,
	"source_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exchange_rates_pair_date_source_unique" UNIQUE("base","quote","observed_on","source_name"),
	CONSTRAINT "exchange_rates_rate_positive" CHECK ("exchange_rates"."rate" > 0),
	CONSTRAINT "exchange_rates_different_currencies" CHECK ("exchange_rates"."base" <> "exchange_rates"."quote"),
	CONSTRAINT "exchange_rates_currency_codes" CHECK ("exchange_rates"."base" ~ '^[A-Z]{3}$' and "exchange_rates"."quote" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "market_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commodity_id" uuid NOT NULL,
	"observed_on" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" char(3) NOT NULL,
	"origin" "price_origin" NOT NULL,
	"source_name" text NOT NULL,
	"source_url" text,
	"fetched_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_prices_commodity_date_source_unique" UNIQUE("commodity_id","observed_on","source_name"),
	CONSTRAINT "market_prices_amount_positive" CHECK ("market_prices"."amount_minor" > 0),
	CONSTRAINT "market_prices_currency_code" CHECK ("market_prices"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "organisations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "organisation_kind" NOT NULL,
	"name" text NOT NULL,
	"sector" text NOT NULL,
	"location" text NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisations_id_kind_unique" UNIQUE("id","kind")
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_version_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"storage_key" text NOT NULL,
	"sha256" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "evidence_size_positive" CHECK ("evidence"."size_bytes" > 0),
	CONSTRAINT "evidence_sha256_format" CHECK ("evidence"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "monitoring_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"title" text NOT NULL,
	"visited_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_version_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"completed_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_milestones_version_milestone_unique" UNIQUE("report_version_id","milestone_id")
);
--> statement-breakpoint
CREATE TABLE "report_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" "report_status" DEFAULT 'draft' NOT NULL,
	"findings" text NOT NULL,
	"procured_volume_kg" bigint NOT NULL,
	"sold_volume_kg" bigint NOT NULL,
	"amendment_reason" text,
	"author_id" text NOT NULL,
	"verifier_id" text,
	"verified_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_versions_report_version_unique" UNIQUE("report_id","version"),
	CONSTRAINT "report_versions_version_positive" CHECK ("report_versions"."version" >= 1),
	CONSTRAINT "report_versions_volumes_not_negative" CHECK ("report_versions"."procured_volume_kg" >= 0 and "report_versions"."sold_volume_kg" >= 0),
	CONSTRAINT "report_versions_sold_within_procured" CHECK ("report_versions"."sold_volume_kg" <= "report_versions"."procured_volume_kg"),
	CONSTRAINT "report_versions_amendment_reason" CHECK (case when "report_versions"."version" = 1 then "report_versions"."amendment_reason" is null
        else length(trim("report_versions"."amendment_reason")) > 0 end),
	CONSTRAINT "report_versions_verifier_not_author" CHECK ("report_versions"."verifier_id" <> "report_versions"."author_id"),
	CONSTRAINT "report_versions_status_fields" CHECK (case "report_versions"."status"
        when 'draft' then "report_versions"."verifier_id" is null and "report_versions"."verified_at" is null and "report_versions"."published_at" is null
        when 'in_review' then "report_versions"."verifier_id" is null and "report_versions"."verified_at" is null and "report_versions"."published_at" is null
        when 'verified' then "report_versions"."verifier_id" is not null and "report_versions"."verified_at" is not null and "report_versions"."published_at" is null
        else "report_versions"."verifier_id" is not null and "report_versions"."verified_at" is not null and "report_versions"."published_at" is not null
      end)
);
--> statement-breakpoint
CREATE TABLE "repayments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investment_id" uuid NOT NULL,
	"amount_kobo" bigint NOT NULL,
	"received_on" date NOT NULL,
	"reference" text NOT NULL,
	"recorded_by" text NOT NULL,
	"reverses_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repayments_reverses_id_unique" UNIQUE("reverses_id"),
	CONSTRAINT "repayments_amount_positive" CHECK ("repayments"."amount_kobo" > 0),
	CONSTRAINT "repayments_not_self_reversal" CHECK ("repayments"."reverses_id" <> "repayments"."id")
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alert_id" uuid NOT NULL,
	"action" text NOT NULL,
	"responsible_party" "responsible_party" NOT NULL,
	"due_on" date NOT NULL,
	"status" "recommendation_status" DEFAULT 'open' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"kind" "risk_alert_kind" NOT NULL,
	"severity" "risk_alert_severity" NOT NULL,
	"status" "risk_alert_status" DEFAULT 'open' NOT NULL,
	"details" jsonb NOT NULL,
	"report_version_id" uuid,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "risk_alerts_details_match_kind" CHECK ("risk_alerts"."details" ->> 'kind' = "risk_alerts"."kind"::text),
	CONSTRAINT "risk_alerts_resolved_at_matches_status" CHECK (("risk_alerts"."status" = 'resolved') = ("risk_alerts"."resolved_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "commodities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"price_source" text NOT NULL,
	"external_id" text,
	"stale_after_days" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commodities_slug_unique" UNIQUE("slug"),
	CONSTRAINT "commodities_stale_after_days_positive" CHECK ("commodities"."stale_after_days" > 0)
);
--> statement-breakpoint
CREATE TABLE "investments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"investor_id" uuid NOT NULL,
	"investor_kind" "organisation_kind" DEFAULT 'investor' NOT NULL,
	"principal_kobo" bigint NOT NULL,
	"principal_due_on" date NOT NULL,
	"contract_starts_on" date NOT NULL,
	"contract_ends_on" date NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "investments_transaction_investor_unique" UNIQUE("transaction_id","investor_id"),
	CONSTRAINT "investments_investor_kind" CHECK ("investments"."investor_kind" = 'investor'),
	CONSTRAINT "investments_principal_positive" CHECK ("investments"."principal_kobo" > 0),
	CONSTRAINT "investments_contract_dates_in_order" CHECK ("investments"."contract_ends_on" >= "investments"."contract_starts_on")
);
--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"title" text NOT NULL,
	"due_on" date NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "milestones_transaction_position_unique" UNIQUE("transaction_id","position"),
	CONSTRAINT "milestones_position_positive" CHECK ("milestones"."position" >= 1)
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"investee_id" uuid NOT NULL,
	"investee_kind" "organisation_kind" DEFAULT 'investee' NOT NULL,
	"commodity_id" uuid NOT NULL,
	"title" text NOT NULL,
	"activity" text NOT NULL,
	"location" text NOT NULL,
	"planned_volume_kg" bigint NOT NULL,
	"procurement_price_kobo" bigint,
	"projected_sale_price_kobo" bigint,
	"shortfall_threshold_bps" integer NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"status" "transaction_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "transactions_investee_kind" CHECK ("transactions"."investee_kind" = 'investee'),
	CONSTRAINT "transactions_planned_volume_positive" CHECK ("transactions"."planned_volume_kg" > 0),
	CONSTRAINT "transactions_procurement_price_positive" CHECK ("transactions"."procurement_price_kobo" > 0),
	CONSTRAINT "transactions_projected_sale_price_positive" CHECK ("transactions"."projected_sale_price_kobo" > 0),
	CONSTRAINT "transactions_shortfall_threshold_range" CHECK ("transactions"."shortfall_threshold_bps" between 1 and 10000),
	CONSTRAINT "transactions_dates_in_order" CHECK ("transactions"."ends_on" >= "transactions"."starts_on")
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_organisation_fk" FOREIGN KEY ("organisation_id","organisation_kind") REFERENCES "public"."organisations"("id","kind") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_prices" ADD CONSTRAINT "market_prices_commodity_id_commodities_id_fk" FOREIGN KEY ("commodity_id") REFERENCES "public"."commodities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_report_version_id_report_versions_id_fk" FOREIGN KEY ("report_version_id") REFERENCES "public"."report_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monitoring_reports" ADD CONSTRAINT "monitoring_reports_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_milestones" ADD CONSTRAINT "report_milestones_report_version_id_report_versions_id_fk" FOREIGN KEY ("report_version_id") REFERENCES "public"."report_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_milestones" ADD CONSTRAINT "report_milestones_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_report_id_monitoring_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."monitoring_reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_versions" ADD CONSTRAINT "report_versions_verifier_id_user_id_fk" FOREIGN KEY ("verifier_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_investment_id_investments_id_fk" FOREIGN KEY ("investment_id") REFERENCES "public"."investments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_reverses_fk" FOREIGN KEY ("reverses_id") REFERENCES "public"."repayments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_alert_id_risk_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."risk_alerts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_report_version_id_report_versions_id_fk" FOREIGN KEY ("report_version_id") REFERENCES "public"."report_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investments" ADD CONSTRAINT "investments_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investments" ADD CONSTRAINT "investments_investor_fk" FOREIGN KEY ("investor_id","investor_kind") REFERENCES "public"."organisations"("id","kind") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_commodity_id_commodities_id_fk" FOREIGN KEY ("commodity_id") REFERENCES "public"."commodities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_investee_fk" FOREIGN KEY ("investee_id","investee_kind") REFERENCES "public"."organisations"("id","kind") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_transaction_id_idx" ON "audit_events" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "audit_events_entity_idx" ON "audit_events" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "evidence_report_version_id_idx" ON "evidence" USING btree ("report_version_id");--> statement-breakpoint
CREATE INDEX "monitoring_reports_transaction_id_idx" ON "monitoring_reports" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "report_milestones_milestone_id_idx" ON "report_milestones" USING btree ("milestone_id");--> statement-breakpoint
CREATE UNIQUE INDEX "report_versions_one_published" ON "report_versions" USING btree ("report_id") WHERE "report_versions"."status" = 'published';--> statement-breakpoint
CREATE UNIQUE INDEX "report_versions_one_unfinished" ON "report_versions" USING btree ("report_id") WHERE "report_versions"."status" in ('draft', 'in_review', 'verified');--> statement-breakpoint
CREATE INDEX "repayments_investment_id_idx" ON "repayments" USING btree ("investment_id");--> statement-breakpoint
CREATE INDEX "recommendations_alert_id_idx" ON "recommendations" USING btree ("alert_id");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_alerts_one_open_per_kind" ON "risk_alerts" USING btree ("transaction_id","kind") WHERE "risk_alerts"."status" = 'open';--> statement-breakpoint
CREATE INDEX "risk_alerts_transaction_id_idx" ON "risk_alerts" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "investments_investor_id_idx" ON "investments" USING btree ("investor_id");--> statement-breakpoint
CREATE INDEX "transactions_investee_id_idx" ON "transactions" USING btree ("investee_id");