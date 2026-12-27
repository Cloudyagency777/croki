import { and, asc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { ambiente } from "../ambiente";
import { banco } from "../banco";
import { lojas, produtos, user, variacoes } from "../banco/tabelas";
import { VERSAO_TERMOS } from "../legal";

export const LIMITE_BUSCA = 20;

const ACENTOS = "áàâãäéèêëíìîïóòôõöúùûüç";
const SEM_ACENTOS = "aaaaaeeeeiiiiooooouuuuc";
/** O Postgres recusa o caractere nulo: sem isto, um texto estranho viraria erro em vez de "não achei". */
const semNulo = (texto: string) => texto.replaceAll("\0", "");
const simples = (texto: string) => semNulo(texto).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const coluna = (c: PgColumn) => sql`translate(lower(coalesce(${c}, '')), ${ACENTOS}, ${SEM_ACENTOS})`;
const contem = (c: PgColumn, texto: string) => sql`strpos(${coluna(c)}, ${simples(texto)}) > 0`;

/** Só lojas publicadas. Loja em rascunho ou suspensa nunca aparece para o cliente. */
export async function buscarLojas(filtro: { texto?: string; cidade?: string; uf?: string }) {
  const condicoes: (SQL | undefined)[] = [eq(lojas.situacao, "publicada")];
  if (filtro.uf) condicoes.push(eq(lojas.uf, semNulo(filtro.uf)));
  if (filtro.cidade) condicoes.push(sql`${coluna(lojas.cidade)} = ${simples(filtro.cidade)}`);
  if (filtro.texto) {
    condicoes.push(sql`(${contem(lojas.nome, filtro.texto)} or ${contem(lojas.descricao, filtro.texto)} or exists (
      select 1 from ${produtos} where ${produtos.lojaId} = ${lojas.id} and ${produtos.arquivadoEm} is null
      and ${contem(produtos.nome, filtro.texto)}))`);
  }
  const achadas = await banco.select().from(lojas).where(and(...condicoes))
    .orderBy(asc(lojas.demonstracao), sql`${lojas.aberta} desc`, asc(lojas.nome), asc(lojas.id))
    .limit(LIMITE_BUSCA + 1);
  return { lojas: achadas.slice(0, LIMITE_BUSCA), haMais: achadas.length > LIMITE_BUSCA };
}

async function comProdutos(achadas: (typeof lojas.$inferSelect)[], arquivados = false) {
  if (!achadas.length) return [];
  const itens = await banco.select().from(produtos)
    .where(and(inArray(produtos.lojaId, achadas.map((l) => l.id)), arquivados ? undefined : isNull(produtos.arquivadoEm)))
    .orderBy(asc(produtos.ordem), asc(produtos.nome));
  const opcoes = itens.length
    ? await banco.select().from(variacoes).where(inArray(variacoes.produtoId, itens.map((p) => p.id)))
        .orderBy(asc(variacoes.ordem), asc(variacoes.nome))
    : [];
  return achadas.map((loja) => ({
    ...loja,
    produtos: itens.filter((p) => p.lojaId === loja.id)
      .map((p) => ({ ...p, variacoes: opcoes.filter((v) => v.produtoId === p.id) })),
  }));
}

export type LojaComProdutos = Awaited<ReturnType<typeof comProdutos>>[number];

export async function verCardapio(apelido: string): Promise<LojaComProdutos | undefined> {
  const achadas = await banco.select().from(lojas).where(and(eq(lojas.apelido, semNulo(apelido)), eq(lojas.situacao, "publicada")));
  return (await comProdutos(achadas))[0];
}

/** A loja da pessoa, em qualquer situação, com os produtos arquivados. O dono vem sempre do login, nunca do pedido da IA. */
export async function lojaDoDono(donoId: string): Promise<LojaComProdutos | undefined> {
  return (await comProdutos(await banco.select().from(lojas).where(eq(lojas.donoId, donoId)), true))[0];
}

/** O que ainda impede a loja de ir ao ar. Vazio: pode publicar. */
export async function faltaParaPublicar(loja: LojaComProdutos): Promise<string[]> {
  const [dono] = await banco.select({ termos: user.termosVersao }).from(user).where(eq(user.id, loja.donoId));
  const falta: string[] = [];
  if (loja.situacao === "suspensa") falta.push("A loja está suspensa pelo Croki.");
  if (!loja.produtos.some((p) => !p.arquivadoEm)) falta.push("Cadastrar pelo menos um produto.");
  if (!loja.fazRetirada && !loja.fazEntrega) falta.push("Escolher retirada, entrega ou as duas.");
  if (dono?.termos !== VERSAO_TERMOS) falta.push(`Aceitar os Termos atuais no painel: ${ambiente.url}/painel`);
  return falta;
}
