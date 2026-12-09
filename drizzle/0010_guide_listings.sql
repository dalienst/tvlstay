CREATE TABLE "guide_listings" (
	"property_id" integer NOT NULL,
	"outlet_id" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "guide_listings_property_id_outlet_id_pk" PRIMARY KEY("property_id","outlet_id")
);
--> statement-breakpoint
ALTER TABLE "guide_listings" ADD CONSTRAINT "guide_listings_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guide_listings" ADD CONSTRAINT "guide_listings_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE cascade ON UPDATE no action;