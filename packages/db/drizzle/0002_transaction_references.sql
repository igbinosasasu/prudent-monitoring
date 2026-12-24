CREATE SEQUENCE "public"."transaction_reference_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
-- Written by hand: drizzle-kit does not track functions. At least four digits,
-- and more once the count passes 9999, so a reference is never cut short.
CREATE FUNCTION next_transaction_reference() RETURNS text
LANGUAGE sql VOLATILE AS $$
  SELECT 'PRU-' || lpad(n::text, greatest(4, length(n::text)), '0')
  FROM (SELECT nextval('public.transaction_reference_seq') AS n) AS next_number
$$;--> statement-breakpoint
ALTER TABLE "transactions" ALTER COLUMN "reference" SET DEFAULT next_transaction_reference();
