ALTER TABLE "sales" ADD COLUMN "cancelledAt" timestamp;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "cancelledById" text;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_cancelledById_user_id_fk" FOREIGN KEY ("cancelledById") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;