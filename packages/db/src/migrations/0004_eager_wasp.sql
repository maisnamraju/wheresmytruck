CREATE TABLE "consignment_plan_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consignment_plan_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"case_quantity" integer NOT NULL,
	"total_weight_kg" numeric(12, 4) NOT NULL,
	"total_volume_cbm" numeric(12, 6) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consignment_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_code" varchar(50) NOT NULL,
	"plant_id" uuid NOT NULL,
	"distributor_id" uuid NOT NULL,
	"category" varchar(20) NOT NULL,
	"total_weight_kg" numeric(12, 4) NOT NULL,
	"total_volume_cbm" numeric(12, 6) NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"optimization_result" jsonb,
	"created_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "consignment_plans_plan_code_unique" UNIQUE("plan_code")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sku" varchar(50) NOT NULL,
	"name" varchar(200) NOT NULL,
	"category" varchar(30) NOT NULL,
	"unit_size" varchar(50) NOT NULL,
	"units_per_case" integer NOT NULL,
	"case_length_cm" numeric(10, 2) NOT NULL,
	"case_width_cm" numeric(10, 2) NOT NULL,
	"case_height_cm" numeric(10, 2) NOT NULL,
	"case_weight_kg" numeric(10, 2) NOT NULL,
	"case_volume_cbm" numeric(10, 6) NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "products_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "vehicle_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(30) NOT NULL,
	"name" varchar(100) NOT NULL,
	"capacity_kg" integer NOT NULL,
	"capacity_cbm" numeric(10, 2) NOT NULL,
	"length_m" numeric(10, 2) NOT NULL,
	"width_m" numeric(10, 2) NOT NULL,
	"height_m" numeric(10, 2) NOT NULL,
	"cost_per_trip_idr" integer NOT NULL,
	"axles" integer NOT NULL,
	"wheels" integer NOT NULL,
	"suitable_for" text[] NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "vehicle_types_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "consignment_plan_items" ADD CONSTRAINT "consignment_plan_items_consignment_plan_id_consignment_plans_id_fk" FOREIGN KEY ("consignment_plan_id") REFERENCES "public"."consignment_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consignment_plan_items" ADD CONSTRAINT "consignment_plan_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consignment_plans" ADD CONSTRAINT "consignment_plans_plant_id_plants_id_fk" FOREIGN KEY ("plant_id") REFERENCES "public"."plants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consignment_plans" ADD CONSTRAINT "consignment_plans_distributor_id_distributors_id_fk" FOREIGN KEY ("distributor_id") REFERENCES "public"."distributors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consignment_plans" ADD CONSTRAINT "consignment_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consignment_plan_items_plan_id_idx" ON "consignment_plan_items" USING btree ("consignment_plan_id");--> statement-breakpoint
CREATE INDEX "consignment_plan_items_product_id_idx" ON "consignment_plan_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "consignment_plans_status_idx" ON "consignment_plans" USING btree ("status");--> statement-breakpoint
CREATE INDEX "consignment_plans_plant_id_idx" ON "consignment_plans" USING btree ("plant_id");--> statement-breakpoint
CREATE INDEX "consignment_plans_distributor_id_idx" ON "consignment_plans" USING btree ("distributor_id");--> statement-breakpoint
CREATE INDEX "consignment_plans_created_by_idx" ON "consignment_plans" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category");--> statement-breakpoint
CREATE INDEX "products_sku_idx" ON "products" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "vehicle_types_code_idx" ON "vehicle_types" USING btree ("code");