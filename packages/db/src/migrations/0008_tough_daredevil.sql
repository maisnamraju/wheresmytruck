CREATE TABLE "delivery_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_order_id" uuid NOT NULL,
	"trip_id" uuid NOT NULL,
	"received_by" uuid NOT NULL,
	"status" varchar(20) NOT NULL,
	"received_quantity" text,
	"damaged_quantity" text,
	"missing_quantity" text,
	"reason" text,
	"photo_keys" text[],
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "distributor_receivers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_id" uuid NOT NULL,
	"receiver_org_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "distributor_receivers_unique" UNIQUE("distributor_id","receiver_org_id")
);
--> statement-breakpoint
ALTER TABLE "delivery_receipts" ADD CONSTRAINT "delivery_receipts_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_receipts" ADD CONSTRAINT "delivery_receipts_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_receipts" ADD CONSTRAINT "delivery_receipts_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributor_receivers" ADD CONSTRAINT "distributor_receivers_distributor_id_distributors_id_fk" FOREIGN KEY ("distributor_id") REFERENCES "public"."distributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributor_receivers" ADD CONSTRAINT "distributor_receivers_receiver_org_id_organizations_id_fk" FOREIGN KEY ("receiver_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_receipts_do_id_idx" ON "delivery_receipts" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "delivery_receipts_trip_id_idx" ON "delivery_receipts" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "delivery_receipts_received_by_idx" ON "delivery_receipts" USING btree ("received_by");--> statement-breakpoint
CREATE INDEX "distributor_receivers_distributor_id_idx" ON "distributor_receivers" USING btree ("distributor_id");--> statement-breakpoint
CREATE INDEX "distributor_receivers_receiver_org_id_idx" ON "distributor_receivers" USING btree ("receiver_org_id");