# Plano do Croki

Aprovado pelo dono em 27/12/2026.

## Tecnologia

- TypeScript com Next.js, como aplicativo Node.js no Hostinger (plano Business). Trocado da Vercel a pedido do dono em 27/12/2026.
- Neon em São Paulo (`aws-sa-east-1`): banco `croki`, dentro do projeto `neon-violet-cloud`, que o dono reservou só para o Croki. Com Drizzle. As mudanças de tabela ficam em `src/banco/migracoes`.
- Better Auth com OAuth 2.1. Onde guardar as fotos: em aberto, decidir antes da etapa 3.
- Uma definição única de cada ferramenta gera o MCP e o OpenAPI.
- Dois conectores: **Croki** (comprar, sem cadastro) e **Croki Loja** (vender, com login, em `/mcp/loja`).

## Ferramentas

| | Vendedora | Cliente |
|---|---|---|
| Leitura | `ver_loja`, `listar_produtos`, `listar_pedidos`, `ver_pedido`, `resumo_vendas`, `ver_assinatura` | `buscar_lojas`, `ver_cardapio`, `ver_pedido`, `ver_recibo` |
| Escrita | `criar_loja` (rascunho), `editar_loja`, `abrir_fechar_loja`, `criar_produto`, `editar_produto`, `mudar_preco`, `marcar_esgotado`, `arquivar_produto`, `enviar_foto`, `atualizar_andamento` | `orcar_pedido` |
| Sensível | `publicar_loja`, `cancelar_pedido`, `reembolsar_pedido` | `confirmar_e_pagar`, `cancelar_pedido`, `pedir_reembolso`, `falar_com_a_loja` |

Conectar a conta de recebimento e excluir a loja ficam só na página segura.

## Pagamento

- **Vendas: Mercado Pago.** Cada loja conecta a própria conta e recebe direto. O Croki não cobra comissão.
- **Mensalidade: Asaas**, separada das vendas.
- Cartão por agente (Stripe Link, Visa, Mastercard): preparado, sem anunciar, até funcionar no Brasil.
- Orçado (vale 15 minutos) → pendente (Pix copia e cola na conversa) → confirmado (só após o Mercado Pago confirmar) → recibo. Falhou ou cancelado: dizer se houve cobrança. Pix pago fora do prazo é devolvido.
- Cada orçamento gera no máximo um pedido e uma cobrança.
- Conferir tarifas e regras nas contas reais antes de programar esta parte.

## Etapas

- [x] 1. Base: projeto, tabelas de acesso e de loja, login, autorização de IA. No ar em https://croki.cloudagency.com.br desde 27/12/2026.
- [ ] 2. Primeiro contato com o Muse: loja de demonstração e 3 ferramentas. Descobrir como ele envia fotos, faz login e mostra o Pix.
  - Feito: loja `pipoca-demonstracao`, `buscar_lojas` e `ver_cardapio` em `/mcp`, `ver_loja` em `/mcp/loja`. Documentação em `docs/FERRAMENTAS.md`.
  - Muse, 27/12/2026: o conector Croki foi criado como personalizado, pela conversa, sem login e sem análise da Meta. Leu as 2 ferramentas, reconheceu como leitura, avisou que a loja é de teste, marcou a coxinha como esgotada e mostrou "a partir de" no produto com opções. O Muse diz que o conector também vale no WhatsApp e no computador (não conferido).
  - Fotos no Muse: o endereço direto do JPG vira um cartão com o nome do site e do produto, sem a imagem. A testar na etapa 4: mandar o link de uma página com imagem de prévia (`og:image`), que também serve para o status do WhatsApp.
  - Login no Muse: ele leu a descrição do Croki Loja e pediu só `loja:ler`, porque é o que a resposta 401 anuncia. Na etapa 3, anunciar também `offline_access` (sem ele, o login vence em 1 hora) e `loja:escrever`; quem escolhe o nível continua sendo a pessoa, na página do Croki.
  - Falta: concluir o login do Croki Loja pelo Muse. Foto enviada e Pix só dá para testar quando existirem as ferramentas (etapas 3 e 5).
- [ ] 3. Vendedora completa: ferramentas e tela no celular.
- [ ] 4. Vitrine: página da loja, `llms.txt` e OpenAPI.
- [ ] 5. Compra de teste no Muse, sem cobrança real (tabelas de venda entram aqui).
- [ ] 6. Pix real: compra pequena e reembolso.
- [ ] 7. Envio à Meta: conta de teste, documentação, Termos e Privacidade revisados.

## Antes de abrir ao público

- Limite de chamadas por minuto nos conectores.
- Recuperação de senha e confirmação de e-mail (falta serviço de envio).
- Exportação de dados e canal de atendimento da LGPD.
- Revisão dos textos por advogado, incluindo endereço de quem vende e arrependimento em comida.
