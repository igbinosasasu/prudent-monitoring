ALTER TABLE "exchange_rates" ADD COLUMN "source_url" text NOT NULL;--> statement-breakpoint
ALTER TABLE "exchange_rates" ADD COLUMN "fetched_at" timestamp with time zone NOT NULL;