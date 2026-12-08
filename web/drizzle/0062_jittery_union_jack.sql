ALTER TABLE "solvedac_problems" ADD COLUMN "gives_no_rating" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "solvedac_problems" ADD COLUMN "no_rating_checked_at" timestamp;