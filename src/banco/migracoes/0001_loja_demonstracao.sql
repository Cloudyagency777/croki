-- Loja de demonstração. O dono não tem senha, então ninguém entra nesta conta. ".invalid" nunca recebe e-mail.
INSERT INTO "user" ("id", "name", "email", "termos_versao")
VALUES ('demonstracao', 'Demonstração do Croki', 'demonstracao@croki.invalid', 'demonstracao')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "lojas" ("id", "dono_id", "apelido", "nome", "descricao", "foto_perfil", "cidade", "uf", "situacao", "aberta", "demonstracao")
VALUES ('00000000-0000-4000-8000-000000000001', 'demonstracao', 'pipoca-demonstracao', 'Pipoca da Demonstração',
  'Loja de teste do Croki. Os produtos não existem, as imagens são desenhos e nada aqui é vendido.',
  '/demonstracao/pipoca-salgada.jpg', 'Belo Horizonte', 'MG', 'publicada', true, true)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "produtos" ("id", "loja_id", "nome", "descricao", "foto", "preco_centavos", "disponivel", "ingredientes", "alergenicos", "ordem")
VALUES
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Pipoca doce', 'Pipoca rosa, feita na hora.', '/demonstracao/pipoca-doce.jpg', 800, true, 'Milho, açúcar, óleo e corante', NULL, 1),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 'Pipoca salgada', 'Com manteiga.', '/demonstracao/pipoca-salgada.jpg', 700, true, 'Milho, manteiga e sal', 'Contém leite', 2),
  ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000001', 'Brigadeiro', 'Uma unidade.', '/demonstracao/brigadeiro.jpg', 400, true, 'Leite condensado, chocolate, manteiga e granulado', 'Contém leite', 3),
  ('00000000-0000-4000-8000-000000000014', '00000000-0000-4000-8000-000000000001', 'Coxinha de frango', NULL, '/demonstracao/coxinha.jpg', 650, false, NULL, NULL, 4)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "variacoes" ("id", "produto_id", "nome", "preco_centavos", "ordem")
VALUES
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000011', 'Pequena', 800, 1),
  ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000011', 'Grande', 1200, 2)
ON CONFLICT DO NOTHING;
