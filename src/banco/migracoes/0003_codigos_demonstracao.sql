-- Os produtos da demonstração tinham códigos com o mesmo começo, que é a parte usada no link da página do produto.
-- Um comando só: a ligação entre opção e produto é conferida no fim dele.
WITH "novos" ("antigo", "novo") AS (
  VALUES
    ('00000000-0000-4000-8000-000000000011'::uuid, '821c5470-e7f4-472b-8fe3-719d209b8d98'::uuid),
    ('00000000-0000-4000-8000-000000000012'::uuid, '0f8ce7ed-4ef2-4868-93b0-cb96254b3403'::uuid),
    ('00000000-0000-4000-8000-000000000013'::uuid, 'ae553486-486d-4b6c-8e63-3022cc4955b0'::uuid),
    ('00000000-0000-4000-8000-000000000014'::uuid, 'f52a3640-70c9-4e94-aed3-d077c4b938da'::uuid)
), "opcoes" AS (
  UPDATE "variacoes" SET "produto_id" = "novo" FROM "novos" WHERE "produto_id" = "antigo"
)
UPDATE "produtos" SET "id" = "novo" FROM "novos" WHERE "id" = "antigo";
