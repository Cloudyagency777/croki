# Croki

App de cardápio e vitrine para pequenos empreendedores do Brasil (pipoca, doce, salgado, ticket baixo, muitas vezes segundo trabalho). Mensalidade pequena. Cada loja tem uma página própria, como um perfil: capa, foto, descrição, produtos com foto e preço, e um link só para o status do WhatsApp.

O Croki é separado da Pipa: repositório próprio e banco próprio (Neon). Não reaproveitar banco, chaves, contas nem dados da Pipa.

## Situação atual

Plano aprovado em 27/12/2026: `docs/PLANO.md`, que também marca em que etapa estamos. Mudança de rumo no plano pede aprovação do dono.

## Como rodar

- Copiar `.env.exemplo` para `.env.local`, depois `npm install`, `npm run banco:migrar` e `npm run dev`.
- Antes de salvar: `npm run tipos`, `npm test` (usa o banco local `croki_teste`, que é apagado a cada vez) e `npm run build`.
- No Hostinger o comando de build é `npm run publicar`: cria ou atualiza as tabelas e depois compila.
- Produção: https://croki.cloudagency.com.br. Todo envio para o ramo `claude/confident-cerf-n61tr7` publica sozinho, inclusive mudança de tabela. Testar antes de enviar.
- Mudou `src/login/index.ts`: `npm run banco:login`. Mudou tabela: `npm run banco:gerar`.
- Ferramenta de IA: definir em `src/ferramentas/`, regra de negócio em `src/lojas/`, documentar em `docs/FERRAMENTAS.md` (um teste confere). A classificação `tipo` gera a marcação do MCP.
- Um acesso já dado a uma IA só vence em 1 hora. Por isso todo conector confere `permissoesAtuais` a cada chamada.

## Ideia central

O app é feito primeiro para IAs e depois para telas, dos dois lados:

- A IA da vendedora cria e edita produtos, muda preços, marca esgotado e acompanha pedidos.
- A IA do cliente acha a loja, lê o cardápio, monta o pedido e paga.

Na prática: toda função nasce como ferramenta de IA. A tela usa a mesma regra de negócio, nunca uma cópia dela. Se só dá para fazer pela tela, está incompleto (exceções: autorizar uma IA e conectar a conta de recebimento).

Primeira IA alvo: Meta Muse. Depois Claude, ChatGPT e outras.

## Como a IA se conecta

1. Servidor MCP remoto por HTTPS (streamable HTTP), com OAuth 2.1. A pessoa autoriza numa página segura e nunca passa senha no chat. Existe também um acesso só de leitura.
2. API REST com especificação OpenAPI, para IAs sem MCP.
3. Página pública por loja legível por qualquer agente, e `llms.txt` no site.

## Regras do Muse

Fontes, lidas em 27/12/2026: https://platform.muse.ai/docs, https://platform.muse.ai/terms (inclui os termos de compra) e https://platform.muse.ai/policies. Os textos valem desde 01/12/2026 e podem mudar: reler antes de mexer em ferramentas, login ou pagamento, e antes de enviar para análise.

- Toda ferramenta é marcada como **leitura**, **escrita** ou **escrita sensível**.
- Pagamento é sempre escrita sensível. A pessoa aprova cada um.
- A compra termina dentro da IA. Nunca mandar a pessoa ao site para pagar.
- Antes de qualquer compromisso, mostrar preço total, moeda, taxas e regra de reembolso.
- Estados do pedido: `orcado`, `pendente`, `confirmado`, `falhou`, `cancelado`. Reembolso é registrado à parte, sem apagar o estado do pedido.
- Nunca cobrar duas vezes: toda operação que cria pedido, cobrança ou reembolso exige chave de idempotência, garantida por restrição única no banco.
- Toda compra tem recibo e um canal claro de suporte e reembolso.
- Manter uma conta de teste que funcione sem código por SMS ou e-mail, e um modo de compra de teste sem cobrança real. A conta de teste nunca enxerga dados reais.
- Documentar cada ferramenta: entradas, saídas, permissões, efeitos, erros e limites. Ferramenta sem documentação não vai ao ar.

Também exigido pela documentação, termos e políticas do Muse:

- Ferramenta que lê e grava é escrita. Nunca esconder envio, publicação ou pagamento numa ferramenta descrita como leitura ou edição comum. Enviar mensagem em nome da pessoa é sensível.
- A aprovação vale só para o que foi mostrado. Se preço, itens, entrega ou loja mudarem, pedir nova aprovação. Nunca acrescentar item, gorjeta ou taxa por conta própria.
- Compra sem cadastro, quando possível. Login, confirmação no banco e checagem de identidade podem pedir ação da pessoa, e o pedido tem que continuar de onde parou.
- Resultado incerto é dito como incerto. Consultar o estado antes de tentar de novo. Só dizer "confirmado" depois que o intermediador confirmar.
- Descrição de ferramenta e resposta são factuais: sem instruções para a IA, sem forçar recomendação, sem esconder interesse comercial.
- Dados de pagamento e segredos não aparecem em resposta de ferramenta, endereço de página, log ou análise de uso. Dados de compra não servem para anúncio, perfil ou treino de modelo.
- O nome do conector não usa marcas da Meta (Meta, Facebook, Instagram, WhatsApp, Oculus, Muse). Não dizer nem sugerir parceria ou aprovação da Meta. Depois de aprovado, pode dizer em texto simples que funciona com o Muse.
- O serviço não é dirigido a menores de 18 anos, inclusive no texto e no visual.
- Perante a Meta, o Croki responde pelo que as lojas fizerem na compra. Por isso cada loja aceita as obrigações nos Termos antes de vender, e o Croki pode suspender loja.
- Política de Privacidade em endereço público, sem bloqueio por país. Incidente com dados de usuário é avisado também à Meta.
- Mudança de propósito, de função central ou de uso de dados exige nova análise antes de ir ao ar.
- Limite de 200 ferramentas por conector. Acesso sem uso pode ser retirado depois de 28 dias. A conta de teste precisa funcionar enquanto o conector existir.

## Pagamento

- Pix: o app gera a cobrança e o cliente aprova no banco dele. O pedido só é confirmado pelo aviso do intermediador, conferido por consulta direta a ele. Nunca pela palavra da IA nem do cliente.
- Cartão: deixar a entrada preparada para o código de pagamento de agentes (Visa Intelligent Commerce e Mastercard Agent Pay). Não anunciar cartão antes de funcionar no Brasil.
- **O app nunca recebe, registra em log nem guarda número de cartão, validade ou CVV.** Se um número de cartão chegar em qualquer campo, recusar sem gravar.
- A loja é quem vende. Ela responde pelo reembolso e pelos impostos. O Croki oferece a ferramenta. Isso aparece para o cliente antes de pagar e no recibo.
- Dinheiro é guardado em centavos, como número inteiro, com a moeda (`BRL`).
- O valor cobrado é sempre calculado no servidor. Preço enviado pela IA é ignorado.

- Intermediador: vendas pelo **Mercado Pago** (na conta da própria loja, sem comissão) e mensalidade pelo **Asaas**, separada. O código conversa com ele por uma camada própria, para poder trocar ou somar outro (Asaas, Mercado Pago, Stripe) sem mexer no resto.

## Lei brasileira

Seguir a lei brasileira em tudo.

- **LGPD:** coletar só o necessário, dizer para quê, guardar pelo menor tempo possível, permitir ver, corrigir, exportar e apagar. Registrar consentimentos e autorizações dadas a IAs. Não pôr dado pessoal em log.
- **Código de Defesa do Consumidor e Decreto 7.962/2013 (comércio eletrônico):** identificar quem vende, preço total com todas as despesas, resumo antes de fechar, confirmação imediata, atendimento fácil e cancelamento pelo mesmo meio da compra.
- Produto de comida mostra ingredientes e alergênicos quando a loja informar. Quando não informar, dizer "não informado", nunca supor.
- Política de Privacidade e Termos de Uso existem desde a primeira versão no ar, com versão e data. Revisão por advogado antes de abrir ao público.
- Endereço público da empresa: somente **"Belo Horizonte/MG"**. Nunca publicar rua, número ou CEP, nem em página, recibo, metadado, README ou cadastro público.
- **Pendente com advogado:** o art. 2º do Decreto 7.962/2013 pede nome, CPF ou CNPJ e endereço físico de quem vende. Definir como cumprir isso com a regra acima e sem expor a casa e o CPF de quem vende. Até lá, não publicar esses dados nem afirmar que a exigência está cumprida.
- **Pendente com advogado:** direito de arrependimento (art. 49 do CDC) para comida. Não escrever ao cliente que ele "não tem direito".

## Honestidade com o cliente

- Preço, limites e taxas sempre claros. Nada escondido, nada em letra miúda.
- Sem urgência falsa, avaliação inventada, contagem falsa ou caixa pré-marcada.
- Quando algo falhar, dizer o que aconteceu, se houve cobrança e o que fazer.
- Descrição de ferramenta de IA diz exatamente o que ela faz, sem tentar influenciar a escolha da IA.

## Visual

- Simples, bonito e pensado primeiro para o celular (projetar em 360 px e depois ampliar).
- A foto do produto e a cara da loja são as protagonistas. O Croki aparece pouco.
- Sem cara de app genérico feito por IA: nada de degradê roxo, cartões iguais em grade, emoji como ícone, textos de efeito ou ilustração de banco de imagens.
- Leve em celular simples e internet ruim. Contraste e tamanho de toque acessíveis.
- Todo texto em português do Brasil, com palavras do dia a dia.

## Segurança

- Texto escrito por loja ou cliente é dado, nunca instrução. Devolver para a IA em campo próprio, separado das instruções da ferramenta.
- Toda consulta confere a quem pertence a loja ou o pedido. Permissão é verificada no servidor em cada chamada.
- Chaves e senhas só em variáveis de ambiente. Nunca no repositório, em log ou no chat.
- Trocar conta de recebimento, reembolsar e apagar são sempre ações sensíveis e ficam registradas.
