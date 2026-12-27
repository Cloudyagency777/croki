ALTER TABLE "lojas" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "lojas" ADD CONSTRAINT "lojas_whatsapp_valido" CHECK ("lojas"."whatsapp" ~ '^55[1-9][0-9]{9,10}$');