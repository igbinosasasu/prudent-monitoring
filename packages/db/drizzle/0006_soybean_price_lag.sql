-- The IMF publishes about two weeks after a month ends, so a current monthly
-- figure dated at month end can be over 45 days old. Matches the seed.
UPDATE "commodities" SET "stale_after_days" = 60 WHERE "slug" = 'soybeans' AND "stale_after_days" = 45;
