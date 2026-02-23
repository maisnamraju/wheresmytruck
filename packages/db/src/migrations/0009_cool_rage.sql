CREATE TABLE "broadcast_queues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consignment_plan_id" uuid NOT NULL,
	"slot_index" integer NOT NULL,
	"vehicle_type_id" uuid NOT NULL,
	"vendor_org_id" uuid NOT NULL,
	"priority" integer NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"broadcast_order_id" uuid,
	"activated_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "broadcast_queues_plan_slot_priority_uniq" UNIQUE("consignment_plan_id","slot_index","priority")
);
--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD COLUMN "slot_index" integer;--> statement-breakpoint
ALTER TABLE "broadcast_orders" ADD COLUMN "broadcast_queue_id" uuid;--> statement-breakpoint
ALTER TABLE "broadcast_queues" ADD CONSTRAINT "broadcast_queues_consignment_plan_id_consignment_plans_id_fk" FOREIGN KEY ("consignment_plan_id") REFERENCES "public"."consignment_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_queues" ADD CONSTRAINT "broadcast_queues_vehicle_type_id_vehicle_types_id_fk" FOREIGN KEY ("vehicle_type_id") REFERENCES "public"."vehicle_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_queues" ADD CONSTRAINT "broadcast_queues_vendor_org_id_organizations_id_fk" FOREIGN KEY ("vendor_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "broadcast_queues" ADD CONSTRAINT "broadcast_queues_broadcast_order_id_broadcast_orders_id_fk" FOREIGN KEY ("broadcast_order_id") REFERENCES "public"."broadcast_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "broadcast_queues_status_idx" ON "broadcast_queues" USING btree ("status");--> statement-breakpoint
CREATE INDEX "broadcast_queues_expires_at_idx" ON "broadcast_queues" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "broadcast_queues_consignment_plan_id_idx" ON "broadcast_queues" USING btree ("consignment_plan_id");