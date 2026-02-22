CREATE TABLE "broadcast_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"broadcast_code" varchar(50) NOT NULL,
	"consignment_plan_id" uuid NOT NULL,
	"delivery_order_id" uuid NOT NULL,
	"vehicle_type_id" uuid NOT NULL,
	"vehicle_type_code" varchar(20) NOT NULL,
	"vehicle_type_name" varchar(100) NOT NULL,
	"plant_id" uuid NOT NULL,
	"distributor_id" uuid NOT NULL,
	"category" varchar(20) NOT NULL,
	"weight_kg" numeric(12, 4) NOT NULL,
	"volume_cbm" numeric(12, 6) NOT NULL,
	"delivery_date" date NOT NULL,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"claimed_by_org_id" uuid,
	"claimed_by_user_id" uuid,
	"claimed_at" timestamp,
	"details_deadline" timestamp,
	"round" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "broadcast_orders_broadcast_code_unique" UNIQUE("broadcast_code")
);
--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_consignment_plan_id_consignment_plans_id_fk" FOREIGN KEY ("consignment_plan_id") REFERENCES "public"."consignment_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_vehicle_type_id_vehicle_types_id_fk" FOREIGN KEY ("vehicle_type_id") REFERENCES "public"."vehicle_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_plant_id_plants_id_fk" FOREIGN KEY ("plant_id") REFERENCES "public"."plants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_distributor_id_distributors_id_fk" FOREIGN KEY ("distributor_id") REFERENCES "public"."distributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_claimed_by_org_id_organizations_id_fk" FOREIGN KEY ("claimed_by_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD CONSTRAINT "broadcast_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "broadcast_orders_status_idx" ON "broadcast_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "broadcast_orders_consignment_plan_id_idx" ON "broadcast_orders" USING btree ("consignment_plan_id");--> statement-breakpoint
CREATE INDEX "broadcast_orders_delivery_order_id_idx" ON "broadcast_orders" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "broadcast_orders_claimed_by_org_id_idx" ON "broadcast_orders" USING btree ("claimed_by_org_id");--> statement-breakpoint
CREATE INDEX "broadcast_orders_expires_at_idx" ON "broadcast_orders" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "broadcast_orders_delivery_date_idx" ON "broadcast_orders" USING btree ("delivery_date");