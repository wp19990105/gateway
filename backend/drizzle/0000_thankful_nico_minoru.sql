CREATE TABLE IF NOT EXISTS "gateway_instance" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar NOT NULL,
	"upstream_id" uuid NOT NULL,
	"auth_mode" varchar(20) NOT NULL,
	"path_prefix" varchar,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone,
	CONSTRAINT "gateway_instance_path_prefix_unique" UNIQUE("path_prefix")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "upstream_llm" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar NOT NULL,
	"protocol" varchar(20) NOT NULL,
	"base_url" varchar NOT NULL,
	"api_key" varchar NOT NULL,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
DO $$
DECLARE
  existing_fk record;
BEGIN
  FOR existing_fk IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'gateway_instance'::regclass AND contype = 'f'
  LOOP
    EXECUTE format('ALTER TABLE gateway_instance DROP CONSTRAINT %I', existing_fk.conname);
  END LOOP;

  ALTER TABLE "gateway_instance" ADD CONSTRAINT "gateway_instance_upstream_id_upstream_llm_id_fk" FOREIGN KEY ("upstream_id") REFERENCES "public"."upstream_llm"("id") ON DELETE cascade ON UPDATE no action;
END $$;
--> statement-breakpoint
ALTER TABLE "gateway_instance" DROP COLUMN IF EXISTS "enabled";
