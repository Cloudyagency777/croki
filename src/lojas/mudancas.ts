import { and, asc, count, eq, isNull, max, notInArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { banco } from "../banco";
import { lojas, produtos, variacoes } from "../banco/tabelas";
import { ErroParaPessoa } from "../erros";
import { faltaParaPublicar, lojaDoDono, type LojaComProdutos } from "./consultas";
import { MAXIMO_PRODUTOS, type CriarLoja, type CriarProduto, type EditarLoja, type EditarProduto } from "./entradas";
import { emEndereco } from "./enderecos";

// Quem chama já conferiu login e formato; aqui se confere a quem pertence cada coisa.
export type Produto = LojaComProdutos["produtos"][number];
type Transacao = Parameters<Parameters<typeof banco.transaction>[0]>[0];
type Loja = typeof lojas.$inferSelect;
type Opcao = NonNullable<CriarProduto["opcoes"]>[number];

const SEM_LOJA = "Você ainda não tem loja. Crie a loja primeiro.";
const LOJA_SUSPENSA = "A loja está suspensa pelo Croki.";

/** A página da loja fica em /<apelido>. Aqui entram os caminhos do site, de hoje ou previstos, e nomes que enganariam o cliente. */
const RESERVADOS = new Set([
  "admin", "administrador", "ajuda", "api", "app", "apple-icon", "assets", "assinatura", "atendimento", "autorizar", "blog",
  "busca", "buscar", "cardapio", "conta", "contato", "criar-conta", "criar-loja", "croki", "demonstracao", "docs", "entrar",
  "entrega", "favicon", "foto", "fotos", "icon", "inicio", "llms", "login", "loja", "lojas", "manifest", "marca", "mcp", "oficial",
  "openapi", "opengraph-image", "pagamento", "pagar", "painel", "pedido", "pedidos", "pix", "precos", "privacidade", "produto",
  "produtos", "public", "recibo", "recibos", "reembolso", "robots", "sair", "seguranca", "senha", "sitemap", "sobre", "static",
  "status", "suporte", "termos", "twitter-image", "well-known", "www",
]);
export const apelidoReservado = (apelido: string) => RESERVADOS.has(apelido);

/** pipoca-da-ana, depois pipoca-da-ana-2, pipoca-da-ana-3... */
function* apelidosPara(nome: string) {
  let base = emEndereco(nome);
  if (base.length < 3) base = emEndereco(`loja ${nome}`);
  if (!apelidoReservado(base)) yield base;
  for (let n = 2; n <= 100; n++) yield `${base.slice(0, 39 - String(n).length).replace(/-$/, "")}-${n}`;
}

const colunasDaLoja = (d: EditarLoja) => ({
  nome: d.nome, descricao: d.descricao, cidade: d.cidade, uf: d.uf, bairro: d.bairro, whatsapp: d.whatsapp,
  fazRetirada: d.retirada, fazEntrega: d.entrega, taxaEntregaCentavos: d.taxa_entrega_centavos,
});

function conferirTaxa(dados: EditarLoja, entregaHoje: boolean) {
  if (dados.taxa_entrega_centavos && !(dados.entrega ?? entregaHoje)) {
    throw new ErroParaPessoa("A taxa de entrega só vale para loja que entrega. Ligue a entrega junto ou tire a taxa.");
  }
}

function conferirSeMudaAlgo(dados: object) {
  if (Object.values(dados).every((v) => v === undefined)) throw new ErroParaPessoa("Diga o que você quer mudar.");
}

async function minhaLoja(donoId: string) {
  const loja = await lojaDoDono(donoId);
  if (!loja) throw new ErroParaPessoa(SEM_LOJA);
  return loja;
}

/** Trava a loja do dono: duas chamadas ao mesmo tempo rodam uma depois da outra, cada uma vendo o que a anterior fez. */
async function naLoja<T>(donoId: string, fazer: (tx: Transacao, loja: Loja) => Promise<T>): Promise<T> {
  try {
    return await banco.transaction(async (tx) => {
      const [loja] = await tx.select().from(lojas).where(eq(lojas.donoId, donoId)).for("no key update");
      if (!loja) throw new ErroParaPessoa(SEM_LOJA);
      return fazer(tx, loja);
    });
  } catch (erro) {
    const { code, constraint } = ((erro as Error).cause ?? {}) as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "produtos_nome_unico") {
      throw new ErroParaPessoa("Sua loja já tem outro produto com esse nome.");
    }
    throw erro;
  }
}

async function mudarLoja(donoId: string, mudar: (loja: Loja) => Partial<typeof lojas.$inferInsert>) {
  await naLoja(donoId, (tx, loja) => tx.update(lojas).set(mudar(loja)).where(eq(lojas.id, loja.id)));
  return minhaLoja(donoId);
}

export async function criarLoja(donoId: string, dados: CriarLoja): Promise<LojaComProdutos> {
  conferirTaxa(dados, false);
  if (dados.apelido && apelidoReservado(dados.apelido)) {
    throw new ErroParaPessoa("Esse final de link é reservado para o site do Croki. Escolha outro.");
  }
  const { nome, cidade, uf } = dados;
  for (const apelido of dados.apelido ? [dados.apelido] : apelidosPara(nome)) {
    const [nova] = await banco.insert(lojas).values({ ...colunasDaLoja(dados), nome, cidade, uf, donoId, apelido })
      .onConflictDoNothing().returning({ id: lojas.id });
    if (nova) return minhaLoja(donoId);
    // Um dos índices únicos recusou: a pessoa já tem loja ou o apelido está em uso.
    if (await lojaDoDono(donoId)) throw new ErroParaPessoa("Você já tem uma loja. Cada conta tem uma só.");
  }
  throw new ErroParaPessoa("Esse final de link já está em uso. Escolha outro.");
}

export async function editarLoja(donoId: string, dados: EditarLoja): Promise<LojaComProdutos> {
  conferirSeMudaAlgo(dados);
  return mudarLoja(donoId, (loja) => {
    conferirTaxa(dados, loja.fazEntrega);
    if (loja.situacao === "publicada" && !(dados.retirada ?? loja.fazRetirada) && !(dados.entrega ?? loja.fazEntrega)) {
      throw new ErroParaPessoa("A loja está no ar e precisa ter retirada, entrega ou as duas.");
    }
    return colunasDaLoja(dados);
  });
}

export async function abrirOuFechar(donoId: string, aberta: boolean): Promise<LojaComProdutos> {
  return mudarLoja(donoId, (loja) => {
    if (aberta && loja.situacao === "suspensa") throw new ErroParaPessoa(`${LOJA_SUSPENSA} Por isso não dá para abrir.`);
    return { aberta };
  });
}

export async function publicarLoja(donoId: string): Promise<LojaComProdutos> {
  const loja = await minhaLoja(donoId);
  if (loja.situacao === "publicada") return loja;
  const falta = await faltaParaPublicar(loja);
  if (falta.length) throw new ErroParaPessoa(`Ainda não dá para publicar a loja. O que falta resolver: ${falta.join(" ")}`);
  return mudarLoja(donoId, (atual) => {
    // Pode ter sido suspensa depois da conferência acima.
    if (atual.situacao === "suspensa") throw new ErroParaPessoa(LOJA_SUSPENSA);
    return { situacao: "publicada" };
  });
}

export async function tirarDoAr(donoId: string): Promise<LojaComProdutos> {
  return mudarLoja(donoId, (loja) => ({ situacao: loja.situacao === "suspensa" ? "suspensa" : "rascunho" }));
}

const menorPreco = (opcoes: { precoCentavos: number }[]) => Math.min(...opcoes.map((o) => o.precoCentavos));
const mesmoNome = (nome: string) => nome.toLowerCase();

function conferirOpcoes(opcoes: Opcao[]) {
  const vistos = new Set<string>();
  for (const { nome } of opcoes) {
    if (vistos.has(mesmoNome(nome))) throw new ErroParaPessoa(`A opção "${nome}" está repetida. Cada opção precisa de um nome diferente.`);
    vistos.add(mesmoNome(nome));
  }
}

async function conferirLimite(tx: Transacao, lojaId: string) {
  const [{ ativos }] = await tx.select({ ativos: count() }).from(produtos)
    .where(and(eq(produtos.lojaId, lojaId), isNull(produtos.arquivadoEm)));
  if (ativos >= MAXIMO_PRODUTOS) {
    throw new ErroParaPessoa(`A loja já tem ${MAXIMO_PRODUTOS} produtos, que é o máximo. Arquive um produto antes.`);
  }
}

const opcoesDo = (tx: Transacao, produtoId: string) =>
  tx.select().from(variacoes).where(eq(variacoes.produtoId, produtoId)).orderBy(asc(variacoes.ordem), asc(variacoes.nome));

/** Só acha produto da loja do dono. O de outra pessoa responde igual a um que não existe. */
async function mudarProduto(
  donoId: string,
  produtoId: string,
  mudar: (tx: Transacao, atual: Produto) => Promise<Partial<typeof produtos.$inferInsert>>,
  aceitaArquivado = false,
): Promise<Produto> {
  return naLoja(donoId, async (tx, loja) => {
    const [produto] = z.guid().safeParse(produtoId).success
      ? await tx.select().from(produtos).where(and(eq(produtos.id, produtoId), eq(produtos.lojaId, loja.id))).for("no key update")
      : [];
    if (!produto) throw new ErroParaPessoa("Não achei esse produto na sua loja.");
    if (produto.arquivadoEm && !aceitaArquivado) {
      throw new ErroParaPessoa("Esse produto está arquivado. Tire do arquivo antes de mudar.");
    }
    const mudancas = await mudar(tx, { ...produto, variacoes: await opcoesDo(tx, produto.id) });
    const [mudado] = await tx.update(produtos).set(mudancas).where(eq(produtos.id, produto.id)).returning();
    return { ...mudado, variacoes: await opcoesDo(tx, produto.id) };
  });
}

const nomesDasOpcoes = (produto: Produto) => produto.variacoes.map((v) => `"${v.nome}"`).join(", ");

function acharOpcao(produto: Produto, opcaoId: string) {
  if (!produto.variacoes.length) throw new ErroParaPessoa("Esse produto não tem opções. Mude o produto todo, sem dizer a opção.");
  const opcao = produto.variacoes.find((v) => v.id === opcaoId);
  if (!opcao) throw new ErroParaPessoa(`Não achei essa opção nesse produto. As opções são: ${nomesDasOpcoes(produto)}.`);
  return opcao;
}

export async function criarProduto(donoId: string, dados: CriarProduto): Promise<Produto> {
  const { nome, descricao, ingredientes, alergenicos, preco_centavos: preco } = dados;
  const opcoes = (dados.opcoes ?? []).map((o, ordem) => ({ nome: o.nome, precoCentavos: o.preco_centavos, ordem }));
  if (preco !== undefined && opcoes.length) {
    throw new ErroParaPessoa("Escolha entre um preço único e opções com preço. Os dois juntos não dá.");
  }
  if (preco === undefined && !opcoes.length) throw new ErroParaPessoa("Falta o preço do produto, ou as opções com o preço de cada uma.");
  conferirOpcoes(dados.opcoes ?? []);
  return naLoja(donoId, async (tx, loja) => {
    await conferirLimite(tx, loja.id);
    const [{ ultima }] = await tx.select({ ultima: max(produtos.ordem) }).from(produtos).where(eq(produtos.lojaId, loja.id));
    const [novo] = await tx.insert(produtos).values({
      lojaId: loja.id, nome, descricao, ingredientes, alergenicos,
      precoCentavos: preco ?? menorPreco(opcoes), ordem: (ultima ?? 0) + 1,
    }).returning();
    if (opcoes.length) await tx.insert(variacoes).values(opcoes.map((o) => ({ ...o, produtoId: novo.id })));
    return { ...novo, variacoes: await opcoesDo(tx, novo.id) };
  });
}

export async function editarProduto(donoId: string, produtoId: string, dados: EditarProduto): Promise<Produto> {
  conferirSeMudaAlgo(dados);
  const { nome, descricao, ingredientes, alergenicos, opcoes } = dados;
  if (opcoes) conferirOpcoes(opcoes);
  return mudarProduto(donoId, produtoId, async (tx, atual) => {
    const textos = { nome, descricao, ingredientes, alergenicos };
    return opcoes ? { ...textos, precoCentavos: await trocarOpcoes(tx, atual, opcoes) } : textos;
  });
}

/** Opção com o mesmo nome continua a mesma, com o id e o esgotado que tinha. Devolve o novo menor preço. */
async function trocarOpcoes(tx: Transacao, atual: Produto, opcoes: Opcao[]) {
  const novas = opcoes.map((o, ordem) => ({
    id: atual.variacoes.find((v) => mesmoNome(v.nome) === mesmoNome(o.nome))?.id ?? randomUUID(),
    produtoId: atual.id, nome: o.nome, precoCentavos: o.preco_centavos, ordem,
  }));
  await tx.delete(variacoes).where(and(eq(variacoes.produtoId, atual.id), notInArray(variacoes.id, novas.map((n) => n.id))));
  if (!novas.length) return atual.precoCentavos;
  await tx.insert(variacoes).values(novas).onConflictDoUpdate({
    target: variacoes.id,
    set: { nome: sql`excluded.nome`, precoCentavos: sql`excluded.preco_centavos`, ordem: sql`excluded.ordem` },
  });
  return menorPreco(novas);
}

export async function mudarPreco(donoId: string, produtoId: string, precoCentavos: number, opcaoId?: string): Promise<Produto> {
  return mudarProduto(donoId, produtoId, async (tx, atual) => {
    if (opcaoId === undefined) {
      if (atual.variacoes.length) {
        throw new ErroParaPessoa(`Esse produto tem um preço por opção. Diga qual mudar: ${nomesDasOpcoes(atual)}.`);
      }
      return { precoCentavos };
    }
    const opcao = acharOpcao(atual, opcaoId);
    await tx.update(variacoes).set({ precoCentavos }).where(eq(variacoes.id, opcao.id));
    return { precoCentavos: menorPreco(atual.variacoes.map((v) => (v === opcao ? { precoCentavos } : v))) };
  });
}

export async function marcarEsgotado(donoId: string, produtoId: string, esgotado: boolean, opcaoId?: string): Promise<Produto> {
  const disponivel = !esgotado;
  return mudarProduto(donoId, produtoId, async (tx, atual) => {
    const todas = eq(variacoes.produtoId, atual.id);
    if (opcaoId === undefined) {
      // Voltar o produto com todas as opções esgotadas não mudaria nada para o cliente. Por isso elas voltam junto.
      const nenhuma = atual.variacoes.length > 0 && atual.variacoes.every((v) => !v.disponivel);
      if (disponivel && nenhuma) await tx.update(variacoes).set({ disponivel }).where(todas);
      return { disponivel };
    }
    const opcao = acharOpcao(atual, opcaoId);
    // Com o produto todo esgotado, voltar uma opção volta só ela, e não as outras.
    if (disponivel && !atual.disponivel) await tx.update(variacoes).set({ disponivel: false }).where(todas);
    await tx.update(variacoes).set({ disponivel }).where(eq(variacoes.id, opcao.id));
    return { disponivel: atual.disponivel || disponivel };
  });
}

export async function arquivarProduto(donoId: string, produtoId: string, arquivado: boolean): Promise<Produto> {
  return mudarProduto(donoId, produtoId, async (tx, atual) => {
    if (arquivado) return { arquivadoEm: atual.arquivadoEm ?? new Date() };
    if (atual.arquivadoEm) await conferirLimite(tx, atual.lojaId);
    return { arquivadoEm: null };
  }, true);
}
