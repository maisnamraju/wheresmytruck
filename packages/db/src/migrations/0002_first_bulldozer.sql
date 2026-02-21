CREATE TABLE "delivery_status_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_status_id" uuid NOT NULL,
	"from_status" varchar(30),
	"to_status" varchar(30) NOT NULL,
	"changed_by" uuid NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "delivery_statuses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"delivery_order_id" uuid NOT NULL,
	"current_status" varchar(30) DEFAULT 'planned' NOT NULL,
	"entrance_mdc_at" timestamp,
	"entrance_mdc_by" uuid,
	"vehicle_plate_verified" varchar(20),
	"driver_phone" varchar(20),
	"has_ktp" boolean,
	"has_sim" boolean,
	"has_stnk" boolean,
	"has_kir" boolean,
	"truck_photo_key" varchar(500),
	"stuffing_start_at" timestamp,
	"stuffing_start_by" uuid,
	"stuffing_finish_at" timestamp,
	"stuffing_finish_by" uuid,
	"exit_mdc_at" timestamp,
	"exit_mdc_by" uuid,
	"exit_volume" numeric(10, 2),
	"exit_vehicle_no" varchar(20),
	"exit_driver_phone" varchar(20),
	"arrival_at" timestamp,
	"arrival_by" uuid,
	"unloading_start_at" timestamp,
	"unloading_finish_at" timestamp,
	"unloading_by" uuid,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "delivery_status_logs" ADD CONSTRAINT "delivery_status_logs_delivery_status_id_delivery_statuses_id_fk" FOREIGN KEY ("delivery_status_id") REFERENCES "public"."delivery_statuses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_status_logs" ADD CONSTRAINT "delivery_status_logs_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_entrance_mdc_by_users_id_fk" FOREIGN KEY ("entrance_mdc_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_stuffing_start_by_users_id_fk" FOREIGN KEY ("stuffing_start_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_stuffing_finish_by_users_id_fk" FOREIGN KEY ("stuffing_finish_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_exit_mdc_by_users_id_fk" FOREIGN KEY ("exit_mdc_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_arrival_by_users_id_fk" FOREIGN KEY ("arrival_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_statuses" ADD CONSTRAINT "delivery_statuses_unloading_by_users_id_fk" FOREIGN KEY ("unloading_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_status_logs_status_id_idx" ON "delivery_status_logs" USING btree ("delivery_status_id");--> statement-breakpoint
CREATE INDEX "delivery_status_logs_changed_by_idx" ON "delivery_status_logs" USING btree ("changed_by");--> statement-breakpoint
CREATE INDEX "delivery_statuses_trip_id_idx" ON "delivery_statuses" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "delivery_statuses_do_id_idx" ON "delivery_statuses" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "delivery_statuses_current_status_idx" ON "delivery_statuses" USING btree ("current_status");