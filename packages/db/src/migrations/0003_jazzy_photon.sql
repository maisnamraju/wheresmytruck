CREATE TABLE "cost_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"delivery_order_id" uuid,
	"vendor_org_id" uuid NOT NULL,
	"claim_type" varchar(30) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" varchar(3) DEFAULT 'IDR' NOT NULL,
	"description" text,
	"document_keys" jsonb DEFAULT '[]'::jsonb,
	"status" varchar(30) DEFAULT 'pending' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp,
	"review_notes" text,
	"submitted_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "pod_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_order_id" uuid NOT NULL,
	"trip_id" uuid,
	"vendor_org_id" uuid NOT NULL,
	"distributor_id" uuid,
	"distributor_name" varchar(255),
	"vehicle_plate" varchar(20) NOT NULL,
	"document_key" varchar(500) NOT NULL,
	"document_url" varchar(1000),
	"status" varchar(30) DEFAULT 'submitted' NOT NULL,
	"verified_by" uuid,
	"verified_at" timestamp,
	"rejection_reason" varchar(500),
	"submitted_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "cost_claims" ADD CONSTRAINT "cost_claims_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_claims" ADD CONSTRAINT "cost_claims_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_claims" ADD CONSTRAINT "cost_claims_vendor_org_id_organizations_id_fk" FOREIGN KEY ("vendor_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_claims" ADD CONSTRAINT "cost_claims_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_claims" ADD CONSTRAINT "cost_claims_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_delivery_order_id_delivery_orders_id_fk" FOREIGN KEY ("delivery_order_id") REFERENCES "public"."delivery_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_vendor_org_id_organizations_id_fk" FOREIGN KEY ("vendor_org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_distributor_id_distributors_id_fk" FOREIGN KEY ("distributor_id") REFERENCES "public"."distributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pod_documents" ADD CONSTRAINT "pod_documents_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_cost_claim_trip" ON "cost_claims" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "idx_cost_claim_vendor_org" ON "cost_claims" USING btree ("vendor_org_id");--> statement-breakpoint
CREATE INDEX "idx_cost_claim_status" ON "cost_claims" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_cost_claim_type" ON "cost_claims" USING btree ("claim_type");--> statement-breakpoint
CREATE INDEX "idx_pod_delivery_order" ON "pod_documents" USING btree ("delivery_order_id");--> statement-breakpoint
CREATE INDEX "idx_pod_vendor_org" ON "pod_documents" USING btree ("vendor_org_id");--> statement-breakpoint
CREATE INDEX "idx_pod_status" ON "pod_documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_pod_trip" ON "pod_documents" USING btree ("trip_id");