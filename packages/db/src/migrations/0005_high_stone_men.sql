CREATE TABLE "location_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"driver_id" uuid NOT NULL,
	"latitude" numeric(10, 7) NOT NULL,
	"longitude" numeric(10, 7) NOT NULL,
	"accuracy" numeric(6, 1),
	"speed" numeric(5, 1),
	"heading" numeric(5, 1),
	"timestamp" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "location_logs" ADD CONSTRAINT "location_logs_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_logs" ADD CONSTRAINT "location_logs_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "location_logs_trip_id_idx" ON "location_logs" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "location_logs_driver_id_idx" ON "location_logs" USING btree ("driver_id");--> statement-breakpoint
CREATE INDEX "location_logs_timestamp_idx" ON "location_logs" USING btree ("timestamp");