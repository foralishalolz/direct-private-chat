CREATE SCHEMA "bkcho";
--> statement-breakpoint
CREATE TABLE "bkcho"."accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"username" text,
	"pic" text NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"password" text,
	"desk" jsonb NOT NULL,
	"created" bigint NOT NULL,
	"reason" text,
	"until" bigint,
	"appeal" text,
	"appealed_at" bigint,
	"banned" boolean DEFAULT false NOT NULL,
	"restriction" jsonb,
	"blocked" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "accounts_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "bkcho"."audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" bigint NOT NULL,
	"account" uuid,
	"actor" text NOT NULL,
	"event" text NOT NULL,
	"ip" text NOT NULL,
	"location" text NOT NULL,
	"device" text NOT NULL,
	"detail" text
);
--> statement-breakpoint
CREATE TABLE "bkcho"."call_records" (
	"id" uuid PRIMARY KEY NOT NULL,
	"caller" uuid NOT NULL,
	"recipient" uuid NOT NULL,
	"started" bigint NOT NULL,
	"answered" bigint,
	"ended" bigint,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bkcho"."conversations" (
	"a" uuid NOT NULL,
	"b" uuid NOT NULL,
	"room" jsonb NOT NULL,
	"changed" bigint NOT NULL,
	CONSTRAINT "conversations_a_b_pk" PRIMARY KEY("a","b")
);
--> statement-breakpoint
CREATE TABLE "bkcho"."media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" uuid NOT NULL,
	"peer" uuid,
	"share" boolean DEFAULT false NOT NULL,
	"once" boolean DEFAULT false NOT NULL,
	"claimed" boolean DEFAULT false NOT NULL,
	"mime" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bkcho"."moments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" uuid NOT NULL,
	"post" jsonb NOT NULL,
	"created" bigint NOT NULL,
	"highlighted" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bkcho"."reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" uuid NOT NULL,
	"reporter" uuid,
	"kind" text NOT NULL,
	"item" uuid,
	"category" text NOT NULL,
	"note" text NOT NULL,
	"at" bigint NOT NULL,
	"resolved" bigint,
	"resolution" text
);
--> statement-breakpoint
CREATE TABLE "bkcho"."app_sessions" (
	"hash" text PRIMARY KEY NOT NULL,
	"account" uuid,
	"staff" boolean DEFAULT false NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bkcho"."call_signals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from" uuid NOT NULL,
	"to" uuid NOT NULL,
	"call" uuid NOT NULL,
	"type" text NOT NULL,
	"data" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bkcho"."web_push_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" uuid NOT NULL,
	"device" text NOT NULL,
	"endpoint" text NOT NULL,
	"auth" text NOT NULL,
	"publicKey" text NOT NULL,
	"created" bigint NOT NULL,
	"last_test" bigint,
	CONSTRAINT "web_push_devices_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
ALTER TABLE "bkcho"."call_records" ADD CONSTRAINT "call_records_caller_accounts_id_fk" FOREIGN KEY ("caller") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."call_records" ADD CONSTRAINT "call_records_recipient_accounts_id_fk" FOREIGN KEY ("recipient") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."conversations" ADD CONSTRAINT "conversations_a_accounts_id_fk" FOREIGN KEY ("a") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."conversations" ADD CONSTRAINT "conversations_b_accounts_id_fk" FOREIGN KEY ("b") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."media" ADD CONSTRAINT "media_owner_accounts_id_fk" FOREIGN KEY ("owner") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."moments" ADD CONSTRAINT "moments_owner_accounts_id_fk" FOREIGN KEY ("owner") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."reports" ADD CONSTRAINT "reports_subject_accounts_id_fk" FOREIGN KEY ("subject") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."reports" ADD CONSTRAINT "reports_reporter_accounts_id_fk" FOREIGN KEY ("reporter") REFERENCES "bkcho"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."app_sessions" ADD CONSTRAINT "app_sessions_account_accounts_id_fk" FOREIGN KEY ("account") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."call_signals" ADD CONSTRAINT "call_signals_from_accounts_id_fk" FOREIGN KEY ("from") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."call_signals" ADD CONSTRAINT "call_signals_to_accounts_id_fk" FOREIGN KEY ("to") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."web_push_devices" ADD CONSTRAINT "web_push_devices_owner_accounts_id_fk" FOREIGN KEY ("owner") REFERENCES "bkcho"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bkcho"."web_push_devices" ADD CONSTRAINT "web_push_devices_device_app_sessions_hash_fk" FOREIGN KEY ("device") REFERENCES "bkcho"."app_sessions"("hash") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_time" ON "bkcho"."audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "attempts" ON "bkcho"."audit_log" USING btree ("ip","at");--> statement-breakpoint
CREATE INDEX "calls_started" ON "bkcho"."call_records" USING btree ("started");--> statement-breakpoint
CREATE INDEX "second_peer" ON "bkcho"."conversations" USING btree ("b");--> statement-breakpoint
CREATE INDEX "post_owner" ON "bkcho"."moments" USING btree ("owner","created");--> statement-breakpoint
CREATE INDEX "reports_subject" ON "bkcho"."reports" USING btree ("subject","at");--> statement-breakpoint
CREATE INDEX "session_owner" ON "bkcho"."app_sessions" USING btree ("account");--> statement-breakpoint
CREATE INDEX "signals_inbox" ON "bkcho"."call_signals" USING btree ("to","at");--> statement-breakpoint
CREATE INDEX "push_owner" ON "bkcho"."web_push_devices" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "push_device" ON "bkcho"."web_push_devices" USING btree ("device");--> statement-breakpoint
REVOKE ALL ON SCHEMA "bkcho" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA "bkcho" FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE role_name text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA bkcho FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA bkcho FROM %I', role_name);
    END IF;
  END LOOP;
END $$;
