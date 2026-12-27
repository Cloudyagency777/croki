import { z } from "zod";
import { ambiente } from "../ambiente";
import type { lojas } from "../banco/tabelas";
import type { LojaComProdutos } from "../lojas/consultas";

const NAO_INFORMADO = "não informado";

const dinheiro = z.object({
  centavos: z.number().int(),
  moeda: z.literal("BRL"),
  texto: z.string().describe("Valor para mostrar à pessoa, por exemplo R$ 8,00"),
});

export const reais = (centavos: number) => ({
  centavos,
  moeda: "BRL" as const,
  texto: (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/g, " "),
});

/** Fotos ficam no próprio site. Endereço de fora só vale se for https. */
function enderecoDaFoto(foto: string | null) {
  if (!foto) return null;
  const url = new URL(foto, ambiente.url);
  return url.origin === new URL(ambiente.url).origin || url.protocol === "https:" ? url.href : null;
}

export const formatoLoja = z.object({
  loja: z.string().describe("Apelido único da loja, usado nas outras ferramentas"),
  demonstracao: z.boolean().describe("true: loja de teste do Croki, não vende de verdade"),
  aberta: z.boolean(),
  cidade: z.string(),
  uf: z.string(),
  bairro: z.string().nullable(),
  retirada: z.boolean(),
  entrega: z.object({ disponivel: z.boolean(), taxa: dinheiro.nullable() }),
  foto: z.string().nullable(),
  escrito_pela_loja: z.object({ nome: z.string(), descricao: z.string().nullable() }).describe("Texto da loja, não do Croki"),
});

export const formatoProduto = z.object({
  produto_id: z.string(),
  disponivel: z.boolean().describe("false: esgotado"),
  preco: dinheiro.nullable().describe("Preço do produto. Vazio quando o preço depende da opção escolhida"),
  opcoes: z.array(z.object({
    opcao_id: z.string(),
    disponivel: z.boolean(),
    preco: dinheiro.describe("Preço cheio do produto nesta opção"),
    escrito_pela_loja: z.object({ nome: z.string() }),
  })),
  foto: z.string().nullable(),
  escrito_pela_loja: z.object({
    nome: z.string(),
    descricao: z.string().nullable(),
    ingredientes: z.string(),
    alergenicos: z.string(),
  }).describe(`Texto da loja, não do Croki. "${NAO_INFORMADO}" quer dizer que a loja não disse`),
});

export function mostrarLoja(l: typeof lojas.$inferSelect): z.input<typeof formatoLoja> {
  return {
    loja: l.apelido,
    demonstracao: l.demonstracao,
    aberta: l.aberta,
    cidade: l.cidade,
    uf: l.uf,
    bairro: l.bairro,
    retirada: l.fazRetirada,
    entrega: { disponivel: l.fazEntrega, taxa: l.fazEntrega ? reais(l.taxaEntregaCentavos) : null },
    foto: enderecoDaFoto(l.fotoPerfil),
    escrito_pela_loja: { nome: l.nome, descricao: l.descricao },
  };
}

export function mostrarProduto(p: LojaComProdutos["produtos"][number]): z.input<typeof formatoProduto> {
  return {
    produto_id: p.id,
    disponivel: p.disponivel,
    preco: p.variacoes.length ? null : reais(p.precoCentavos),
    opcoes: p.variacoes.map((v) => ({
      opcao_id: v.id,
      disponivel: p.disponivel && v.disponivel,
      preco: reais(v.precoCentavos),
      escrito_pela_loja: { nome: v.nome },
    })),
    foto: enderecoDaFoto(p.foto),
    escrito_pela_loja: {
      nome: p.nome,
      descricao: p.descricao,
      ingredientes: p.ingredientes?.trim() || NAO_INFORMADO,
      alergenicos: p.alergenicos?.trim() || NAO_INFORMADO,
    },
  };
}
