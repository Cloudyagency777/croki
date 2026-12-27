import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { cache } from "react";
import sharp from "sharp";
import { banco } from "../banco";
import { fotos, lojas, produtos, variacoes } from "../banco/tabelas";
import { caminhoDoProduto, idNoCaminho } from "./enderecos";

// Lista fechada de colunas: nada da conta de quem é dono chega à página pública.
const colunas = {
  loja: {
    apelido: lojas.apelido, nome: lojas.nome, descricao: lojas.descricao, fotoCapa: lojas.fotoCapa, fotoPerfil: lojas.fotoPerfil,
    bairro: lojas.bairro, cidade: lojas.cidade, uf: lojas.uf, aberta: lojas.aberta, demonstracao: lojas.demonstracao,
    fazRetirada: lojas.fazRetirada, fazEntrega: lojas.fazEntrega, taxaEntregaCentavos: lojas.taxaEntregaCentavos, whatsapp: lojas.whatsapp,
  },
  produto: {
    id: produtos.id, nome: produtos.nome, descricao: produtos.descricao, foto: produtos.foto, precoCentavos: produtos.precoCentavos,
    disponivel: produtos.disponivel, ingredientes: produtos.ingredientes, alergenicos: produtos.alergenicos,
  },
  opcao: { id: variacoes.id, nome: variacoes.nome, precoCentavos: variacoes.precoCentavos, disponivel: variacoes.disponivel },
};

type Opcao = { id: string; nome: string; precoCentavos: number; disponivel: boolean };

/** O preço que aparece na vitrine. Opção que acabou não conta, para não anunciar um preço que ninguém consegue. */
export function precoNaVitrine(p: { precoCentavos: number; disponivel: boolean; opcoes: Opcao[] }) {
  const disponiveis = p.disponivel ? p.opcoes.filter((o) => o.disponivel) : [];
  const precos = (disponiveis.length ? disponiveis : p.opcoes).map((o) => o.precoCentavos);
  if (!precos.length) precos.push(p.precoCentavos);
  const preco = Math.min(...precos);
  return { preco, aPartirDe: precos.some((outro) => outro !== preco), esgotado: !p.disponivel || (p.opcoes.length > 0 && !disponiveis.length) };
}

/** Só estas fotos entram na página. Endereço de fora daria a outro site os dados de quem visita. */
const FOTO = /^\/(?:fotos\/[0-9a-f-]{36}|demonstracao\/[a-z0-9-]+)\.jpg$/;
const fotoDoSite = (foto: string | null) => (foto && FOTO.test(foto) ? foto : null);

/** Uma ida só ao banco: cada ida a mais é espera para quem está no 4G. */
async function consultar(apelido: string, inicioDoId?: string) {
  if (apelido.length < 3 || apelido.length > 40 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(apelido)) return undefined;
  const linhas = await banco.select(colunas).from(lojas)
    .leftJoin(produtos, and(
      eq(produtos.lojaId, lojas.id), isNull(produtos.arquivadoEm),
      inicioDoId ? sql`starts_with(${produtos.id}::text, ${inicioDoId})` : undefined,
    ))
    .leftJoin(variacoes, eq(variacoes.produtoId, produtos.id))
    .where(and(eq(lojas.apelido, apelido), eq(lojas.situacao, "publicada")))
    .orderBy(asc(produtos.ordem), asc(produtos.nome), asc(produtos.id), asc(variacoes.ordem), asc(variacoes.nome));
  if (!linhas.length) return undefined;

  const itens = new Map<string, NonNullable<(typeof linhas)[number]["produto"]> & { opcoes: Opcao[] }>();
  for (const { produto, opcao } of linhas) {
    if (!produto) continue;
    const item = itens.get(produto.id) ?? { ...produto, foto: fotoDoSite(produto.foto), opcoes: [] };
    if (opcao) item.opcoes.push(opcao);
    itens.set(produto.id, item);
  }
  const { loja } = linhas[0];
  return {
    ...loja,
    fotoCapa: fotoDoSite(loja.fotoCapa),
    fotoPerfil: fotoDoSite(loja.fotoPerfil),
    produtos: [...itens.values()].map((p) => ({ ...p, ...precoNaVitrine(p) })),
  };
}

export type LojaNaVitrine = NonNullable<Awaited<ReturnType<typeof consultar>>>;
export type ProdutoNaVitrine = LojaNaVitrine["produtos"][number];

// O cache do React vale só para a mesma visita: o título e o corpo da página usam uma consulta, e preço velho nunca aparece.
export const lojaNaVitrine = cache((apelido: string) => consultar(apelido));

export const produtoNaVitrine = cache(async (apelido: string, parte: string) => {
  const inicioDoId = idNoCaminho(parte);
  const loja = inicioDoId && (await consultar(apelido, inicioDoId));
  if (!loja) return undefined;
  // Dois ids com o mesmo começo são raros, mas a demonstração tem. Aí vale o nome, e nunca um palpite.
  const produto = loja.produtos.find((p) => caminhoDoProduto(apelido, p) === `/${apelido}/${parte}`)
    ?? (loja.produtos.length === 1 ? loja.produtos[0] : undefined);
  return produto && { loja, produto };
});

type Medidas = { width: number; height: number };
const medidasLidas = new Map<string, Medidas>();

/**
 * Tamanho da foto para a prévia de link: sem ele, o Facebook e parentes podem mostrar o primeiro envio sem imagem.
 * Lê só o começo do arquivo e guarda, porque uma foto nunca muda (trocar cria outro id).
 */
export async function medidasDaFoto(foto: string): Promise<Medidas | undefined> {
  if (foto.startsWith("/demonstracao/")) return { width: 800, height: 800 };
  const lidas = medidasLidas.get(foto);
  if (lidas) return lidas;
  const [achada] = await banco.select({ comeco: sql<Buffer>`substring(${fotos.dados} from 1 for 1024)` })
    .from(fotos).where(eq(fotos.id, foto.slice("/fotos/".length, -".jpg".length)));
  const medidas = achada && (await sharp(achada.comeco).metadata().catch(() => undefined));
  if (!medidas) return undefined;
  if (medidasLidas.size >= 2000) medidasLidas.clear();
  const { width, height } = medidas;
  medidasLidas.set(foto, { width, height });
  return { width, height };
}
