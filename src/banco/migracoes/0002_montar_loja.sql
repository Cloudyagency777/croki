CREATE TABLE "fotos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loja_id" uuid NOT NULL,
	"dados" "bytea" NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "lojas_dono_idx";--> statement-breakpoint
ALTER TABLE "fotos" ADD CONSTRAINT "fotos_loja_id_lojas_id_fk" FOREIGN KEY ("loja_id") REFERENCES "public"."lojas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fotos_loja_idx" ON "fotos" USING btree ("loja_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lojas_dono_unica" ON "lojas" USING btree ("dono_id");--> statement-breakpoint
CREATE UNIQUE INDEX "produtos_nome_unico" ON "produtos" USING btree ("loja_id",lower("nome")) WHERE "produtos"."arquivado_em" is null;