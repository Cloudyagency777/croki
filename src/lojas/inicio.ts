import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { banco } from "../banco";
import { lojas, produtos, variacoes } from "../banco/tabelas";
import { buscarLojas } from "./consultas";
import { precoNaVitrine } from "./vitrine";

/** Quantos produtos aparecem junto de cada loja na lista. */
const PRODUTOS_POR_LOJA = 3;

/** Só fotos do próprio site: endereço de fora daria a outro site os dados de quem visita. A mesma regra da página da loja. */
const FOTO = /^\/(?:fotos\/[0-9a-f-]{36}|demonstracao\/[a-z0-9-]+)\.jpg$/;
const fotoDoSite = (foto: string | null) => (foto && FOTO.test(foto) ? foto : null);

const simples = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type Filtro = Parameters<typeof buscarLojas>[0];

/** Quem procura coxinha vê a coxinha primeiro, mesmo esgotada. No resto, vem antes o que tem e o que tem foto. */
function escolher<P extends { nome: string; foto: string | null; esgotado: boolean }>(itens: P[], texto?: string) {
  const procurado = simples(texto ?? "");
  const peso = (p: P) => (procurado && simples(p.nome).includes(procurado) ? 0 : 4) + (p.esgotado ? 2 : 0) + (p.foto ? 0 : 1);
  return itens.sort((a, b) => peso(a) - peso(b)).slice(0, PRODUTOS_POR_LOJA);
}

/** As lojas da busca, com alguns produtos, só com o que é público. Quem acha as lojas é sempre buscarLojas. */
export async function lojasParaMostrar(filtro: Filtro = {}) {
  const { lojas: achadas, haMais } = await buscarLojas(filtro);
  const itens = achadas.length
    ? await banco.select({
        lojaId: produtos.lojaId, id: produtos.id, nome: produtos.nome, foto: produtos.foto,
        precoCentavos: produtos.precoCentavos, disponivel: produtos.disponivel,
        opcoes: sql<Parameters<typeof precoNaVitrine>[0]["opcoes"]>`coalesce(json_agg(json_build_object(
          'precoCentavos', ${variacoes.precoCentavos}, 'disponivel', ${variacoes.disponivel})) filter (where ${variacoes.id} is not null), '[]')`,
      }).from(produtos).leftJoin(variacoes, eq(variacoes.produtoId, produtos.id))
        .where(and(inArray(produtos.lojaId, achadas.map((l) => l.id)), isNull(produtos.arquivadoEm)))
        .groupBy(produtos.id).orderBy(asc(produtos.ordem), asc(produtos.nome))
    : [];
  return {
    haMais,
    lojas: achadas.map((l) => ({
      apelido: l.apelido, nome: l.nome, foto: fotoDoSite(l.fotoCapa) ?? fotoDoSite(l.fotoPerfil),
      bairro: l.bairro, cidade: l.cidade, uf: l.uf, aberta: l.aberta, demonstracao: l.demonstracao,
      fazRetirada: l.fazRetirada, fazEntrega: l.fazEntrega, taxaEntregaCentavos: l.taxaEntregaCentavos,
      produtos: escolher(
        itens.filter((p) => p.lojaId === l.id).map((p) => ({ id: p.id, nome: p.nome, foto: fotoDoSite(p.foto), ...precoNaVitrine(p) })),
        filtro.texto,
      ),
    })),
  };
}

export type LojaNaLista = Awaited<ReturnType<typeof lojasParaMostrar>>["lojas"][number];

const MAXIMO_ATALHOS = 8;

/** Nome do atalho, que também é o texto da busca, e o que ele aceita no nome do produto. */
const COMIDAS: [nome: string, padrao: string][] = [
  ["Pipoca", "pipoca"], ["Brigadeiro", "brigadeiro"], ["Bolo", "bolo"], ["Coxinha", "coxinha"], ["Pastel", "pastel"],
  ["Pão de queijo", "p[aã]o de queijo"], ["Açaí", "a[cç]a[ií]"], ["Marmita", "marmita"], ["Espetinho", "espetinho"],
  ["Churros", "churros"], ["Torta", "torta"], ["Sorvete", "sorvete"], ["Pizza", "pizza"], ["Tapioca", "tapioca"], ["Suco", "suco"],
];

/** Só atalho que acha alguma coisa hoje. A foto é a de um produto de verdade. A demonstração só conta enquanto não há outra loja. */
export async function atalhosDeComida() {
  const { rows } = await banco.execute<{ nome: string; foto: string | null }>(sql`
    select atalho.nome, achado.foto
    from (values ${sql.join(COMIDAS.map(([nome, padrao], i) => sql`(${nome}, ${padrao}, ${i}::int)`), sql`, `)}) as atalho(nome, padrao, ordem)
    cross join lateral (
      select ${produtos.foto} as foto from ${produtos} join ${lojas} on ${lojas.id} = ${produtos.lojaId}
      where ${lojas.situacao} = 'publicada' and ${produtos.arquivadoEm} is null and ${produtos.disponivel} and ${produtos.nome} ~* atalho.padrao
        and ${lojas.demonstracao} = not exists (select 1 from ${lojas} where ${lojas.situacao} = 'publicada' and not ${lojas.demonstracao})
      order by ${produtos.foto} is null, ${lojas.aberta} desc, ${produtos.ordem}, ${produtos.id} limit 1
    ) as achado
    order by atalho.ordem limit ${MAXIMO_ATALHOS}`);
  return rows.map(({ nome, foto }) => ({ nome, foto: fotoDoSite(foto) }));
}

/** Cidades com loja publicada, no formato "Contagem/MG". A mesma cidade escrita com e sem acento aparece uma vez. */
export async function cidadesComLoja() {
  const achadas = await banco.selectDistinct({ cidade: lojas.cidade, uf: lojas.uf }).from(lojas).where(eq(lojas.situacao, "publicada"));
  const unicas = new Map(achadas.map(({ cidade, uf }) => [`${simples(cidade)}/${uf}`, `${cidade}/${uf}`]));
  return [...unicas.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
