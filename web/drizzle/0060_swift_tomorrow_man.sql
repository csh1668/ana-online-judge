CREATE TYPE "public"."solvedac_outbox_kind" AS ENUM('problem_upsert', 'problem_remove', 'standing', 'account_remove');--> statement-breakpoint
CREATE TYPE "public"."solvedac_problem_state" AS ENUM('active', 'paused', 'removed');--> statement-breakpoint
CREATE TABLE "solvedac_links" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"tier" integer DEFAULT 0 NOT NULL,
	"rating" integer DEFAULT 0 NOT NULL,
	"linked_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solvedac_outbox" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "solvedac_outbox_kind" NOT NULL,
	"dedup_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp DEFAULT now() NOT NULL,
	"last_error" text,
	"failed_permanently" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solvedac_problems" (
	"problem_id" integer PRIMARY KEY NOT NULL,
	"state" "solvedac_problem_state" DEFAULT 'active' NOT NULL,
	"linked_by" integer,
	"linked_at" timestamp DEFAULT now() NOT NULL,
	"sent_hash" text,
	"solvedac_problem_id" integer,
	"level" integer,
	"tag_keys" text[] DEFAULT '{}'::text[] NOT NULL,
	"refused_code" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "algorithm_tags" ADD COLUMN "solvedac_key" text;--> statement-breakpoint
ALTER TABLE "languages" ADD COLUMN "solvedac_family" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "solvedac_account_id" text;--> statement-breakpoint
ALTER TABLE "solvedac_links" ADD CONSTRAINT "solvedac_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solvedac_problems" ADD CONSTRAINT "solvedac_problems_problem_id_problems_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."problems"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solvedac_problems" ADD CONSTRAINT "solvedac_problems_linked_by_users_id_fk" FOREIGN KEY ("linked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "solvedac_outbox_kind_dedup_uniq" ON "solvedac_outbox" USING btree ("kind","dedup_key");--> statement-breakpoint
CREATE INDEX "solvedac_outbox_pending_idx" ON "solvedac_outbox" USING btree ("failed_permanently","next_attempt_at");--> statement-breakpoint
CREATE INDEX "solvedac_problems_state_idx" ON "solvedac_problems" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "algorithm_tags_solvedac_key_idx" ON "algorithm_tags" USING btree ("solvedac_key");--> statement-breakpoint
CREATE UNIQUE INDEX "users_solvedac_account_id_lower_uniq" ON "users" USING btree (lower("solvedac_account_id"));
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'c' WHERE "id" = 'c';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'cpp' WHERE "id" = 'cpp';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'csharp' WHERE "id" = 'csharp';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'go' WHERE "id" = 'go';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'java' WHERE "id" = 'java';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'kotlin' WHERE "id" = 'kotlin';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'rust' WHERE "id" = 'rust';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'swift' WHERE "id" = 'swift';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'text' WHERE "id" = 'text';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'js' WHERE "id" = 'javascript';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'py' WHERE "id" = 'python';
--> statement-breakpoint
UPDATE "languages" SET "solvedac_family" = 'py' WHERE "id" = 'pypy';
