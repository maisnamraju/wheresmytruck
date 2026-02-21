CREATE TABLE "allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_order_id" uuid NOT NULL,
	"transporter_org_id" uuid NOT NULL,
	"allocation_date" date NOT NULL,
	"allocation_batch" varchar(20) NOT NULL,
	"status" varchar(30) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "confirmations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"allocation_id" uuid NOT NULL,
	"confirmed_by" uuid NOT NULL,
	"status" varchar(20) NOT NULL,
	"vehicle_id" uuid,
	"vehicle_plate" varchar(20),
	"pickup_date" date,
	"pickup_time" time,
	"eta_mdc" timestamp,
	"exception" boolean DEFAULT false,
	"closing_date" date,
	"etd_vessel" date,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "confirmations_allocation_id_unique" UNIQUE("allocation_id")
);
--> statement-breakpoint
CREATE TABLE "delivery_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"do_number" varchar(50) NOT NULL,
	"category" varchar(20) NOT NULL,
	"plant_id" uuid NOT NULL,
	"distributor_id" uuid NOT NULL,
	"incoterms" varchar(100),
	"volume_cbm" numeric(10, 4),
	"weight_kg" numeric(10, 4),
	"piece_count" integer,
	"ship_to_party" varchar(255),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "delivery_orders_do_number_unique" UNIQUE("do_number")
);
--> statement-breakpoint
CREATE TABLE "trip_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"delivery_order_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_code" varchar(50) NOT NULL,
	"transporter_org_id" uuid NOT NULL,
	"vehicle_id" uuid,
	"driver_id" uuid,
	"driver_phone" varchar(20),
	"status" varchar(30) DEFAULT 'planned' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "trips_trip_code_unique" UNIQUE("trip_code")
);
--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_transporter_org_id_organizations_id_fk" FOREIGN KEY ("transporter_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmations" ADD CONSTRAINT "confirmations_allocation_id_allocations_id_fk" FOREIGN KEY ("allocation_id") REFERENCES "public"."allocations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmations" ADD CONSTRAINT "confirmations_confirmed_by_users_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmations" ADD CONSTRAINT "confirmations_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_orders" ADD CONSTRAINT "delivery_orders_plant_id_plants_id_fk" FOREIGN KEY ("plant_id") REFERENCES "public"."plants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_orders" ADD CONSTRAINT "delivery_orders_distributor_id_distributors_id_fk" FOREIGN KEY ("distributor_id") REFERENCES "public"."distributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_orders" ADD CONSTRAINT "trip_orders_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_orders" ADD CONSTRAINT "trip_orders_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_transporter_org_id_organizations_id_fk" FOREIGN KEY ("transporter_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "allocations_delivery_order_id_idx" ON "allocations" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "allocations_transporter_org_id_idx" ON "allocations" USING btree ("transporter_org_id");--> statement-breakpoint
CREATE INDEX "allocations_status_idx" ON "allocations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "allocations_allocation_date_idx" ON "allocations" USING btree ("allocation_date");--> statement-breakpoint
CREATE INDEX "delivery_orders_category_idx" ON "delivery_orders" USING btree ("category");--> statement-breakpoint
CREATE INDEX "delivery_orders_plant_id_idx" ON "delivery_orders" USING btree ("plant_id");--> statement-breakpoint
CREATE INDEX "delivery_orders_distributor_id_idx" ON "delivery_orders" USING btree ("distributor_id");--> statement-breakpoint
CREATE INDEX "trip_orders_trip_id_idx" ON "trip_orders" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "trip_orders_delivery_order_id_idx" ON "trip_orders" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "trips_transporter_org_id_idx" ON "trips" USING btree ("transporter_org_id");--> statement-breakpoint
CREATE INDEX "trips_vehicle_id_idx" ON "trips" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "trips_status_idx" ON "trips" USING btree ("status");