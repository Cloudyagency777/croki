import { z } from "zod";
import { ambiente } from "../ambiente";
import type { lojas } from "../banco/tabelas";
import type { LojaComProdutos } from "../lojas/consultas";
import type { Produto } from "../lojas/mudancas";
import { emReais } from "../lojas/dinheiro";
import { caminhoDaLoja, caminhoDoProduto, enderecoCompleto } from "../lojas/enderecos";
import { linkDoWhatsapp } from "../lojas/whatsapp";

const NAO_INFORMADO = "não informado";

const dinheiro = z.object({
  centavos: z.number().int(),
  moeda: z.literal("BRL"),
  texto: z.string().describe("Valor para mostrar à pessoa, por exemplo R$ 8,00"),
});

export const reais = (centavos: number) => ({
  centavos,
  moeda: "BRL" as const,
  texto: emReais(centavos),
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
  pagina: z.string().describe("Página pública da loja"),
  foto: z.string().nullable().describe("Foto de perfil"),
  escrito_pela_loja: z.object({ nome: z.string(), descricao: z.string().nullable() }).describe("Texto da loja, não do Croki"),
});

/** Fora da busca, para ninguém juntar o telefone de todas as lojas de uma vez. */
export const formatoLojaAberta = formatoLoja.extend({
  whatsapp: z.string().nullable().describe("Link com o número que a loja deixou público para contato. null: não informou"),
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
  pagina: z.string().describe("Página pública do produto"),
  foto: z.string().nullable(),
  escrito_pela_loja: z.object({
    nome: z.string(),
    descricao: z.string().nullable(),
    ingredientes: z.string(),
    alergenicos: z.string(),
  }).describe(`Texto da loja, não do Croki. "${NAO_INFORMADO}" quer dizer que a loja não disse`),
});

const paginaDoDono = z.string().nullable().describe("Página pública. null enquanto não está publicada");

export const formatoMeuProduto = formatoProduto.extend({
  pagina: paginaDoDono,
  arquivado: z.boolean().describe("true: fora do cardápio, guardado"),
});

export const formatoMinhaLoja = formatoLojaAberta.extend({
  situacao: z.enum(["rascunho", "publicada", "suspensa"]),
  pagina: paginaDoDono,
  foto_capa: z.string().nullable().describe("Foto de capa"),
  produtos: z.array(formatoMeuProduto),
  arquivados: z.array(formatoMeuProduto),
  falta_para_publicar: z.array(z.string()).describe("O que impede de publicar. Vazia: nada impede"),
});

type Loja = typeof lojas.$inferSelect;

export function mostrarLoja(l: Loja): z.input<typeof formatoLoja> {
  return {
    loja: l.apelido,
    demonstracao: l.demonstracao,
    aberta: l.aberta,
    cidade: l.cidade,
    uf: l.uf,
    bairro: l.bairro,
    retirada: l.fazRetirada,
    entrega: { disponivel: l.fazEntrega, taxa: l.fazEntrega ? reais(l.taxaEntregaCentavos) : null },
    pagina: enderecoCompleto(caminhoDaLoja(l.apelido)),
    foto: enderecoDaFoto(l.fotoPerfil),
    escrito_pela_loja: { nome: l.nome, descricao: l.descricao },
  };
}

export const mostrarLojaAberta = (l: Loja): z.input<typeof formatoLojaAberta> =>
  ({ ...mostrarLoja(l), whatsapp: l.whatsapp && linkDoWhatsapp(l.whatsapp) });

export function mostrarProduto(p: Produto, loja: Loja): z.input<typeof formatoProduto> {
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
    pagina: enderecoCompleto(caminhoDoProduto(loja.apelido, p)),
    foto: enderecoDaFoto(p.foto),
    escrito_pela_loja: {
      nome: p.nome,
      descricao: p.descricao,
      ingredientes: p.ingredientes?.trim() || NAO_INFORMADO,
      alergenicos: p.alergenicos?.trim() || NAO_INFORMADO,
    },
  };
}

export function mostrarMeuProduto(p: Produto, loja: Loja): z.input<typeof formatoMeuProduto> {
  const mostrado = mostrarProduto(p, loja);
  const arquivado = p.arquivadoEm !== null;
  return { ...mostrado, pagina: loja.situacao === "publicada" && !arquivado ? mostrado.pagina : null, arquivado };
}

export function mostrarMinhaLoja(l: LojaComProdutos, falta: string[]): z.input<typeof formatoMinhaLoja> {
  const mostrada = mostrarLojaAberta(l);
  const itens = l.produtos.map((p) => mostrarMeuProduto(p, l));
  return {
    ...mostrada,
    situacao: l.situacao,
    pagina: l.situacao === "publicada" ? mostrada.pagina : null,
    foto_capa: enderecoDaFoto(l.fotoCapa),
    produtos: itens.filter((p) => !p.arquivado),
    arquivados: itens.filter((p) => p.arquivado),
    falta_para_publicar: falta,
  };
}
