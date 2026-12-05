CREATE TABLE "caps_cutoff" (
	"date" date PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "caps_edit" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"changed_by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"old_total" integer NOT NULL,
	"new_total" integer NOT NULL,
	"event_id" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "caps_not_played" (
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "caps_not_played_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "caps_start" (
	"user_id" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "caps_edit" ADD CONSTRAINT "caps_edit_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caps_edit" ADD CONSTRAINT "caps_edit_changed_by_id_user_id_fk" FOREIGN KEY ("changed_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caps_edit" ADD CONSTRAINT "caps_edit_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caps_not_played" ADD CONSTRAINT "caps_not_played_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caps_not_played" ADD CONSTRAINT "caps_not_played_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caps_start" ADD CONSTRAINT "caps_start_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "caps_edit_user_id_idx" ON "caps_edit" USING btree ("user_id");