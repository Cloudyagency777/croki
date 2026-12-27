import { z } from "zod";
import { emReais, PRECO_MAXIMO, PRECO_MINIMO } from "./dinheiro";

// Formatos aceitos para mudar a loja. As ferramentas de IA e as telas usam estes mesmos.
z.config(z.locales.pt());

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN",
  "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] as const;
export const MAXIMO_PRODUTOS = 200;
export const MAXIMO_OPCOES = 20;

/** Texto que pode ficar em branco. Vazio apaga o que havia. */
const livre = (maximo: number) => z.string().trim().max(maximo).transform((t) => t || null);

export const precoEmCentavos = z.number().int()
  .min(PRECO_MINIMO, `O preço mínimo é ${emReais(PRECO_MINIMO)}. O valor é em centavos: 800 é R$ 8,00.`)
  .max(PRECO_MAXIMO, `O preço máximo é ${emReais(PRECO_MAXIMO)}.`)
  .describe("Preço em centavos. 800 é R$ 8,00");

const camposLoja = {
  nome: z.string().trim().min(2).max(60).describe("Nome da loja"),
  descricao: livre(500).describe("Descrição curta. Vazio apaga"),
  cidade: z.string().trim().min(2).max(80),
  uf: z.string().trim().toUpperCase().pipe(z.enum(UFS)).describe("Sigla do estado, por exemplo: MG"),
  bairro: livre(80).describe("Só o bairro, sem rua nem número. Vazio apaga"),
  retirada: z.boolean().describe("A pessoa pode buscar o pedido"),
  entrega: z.boolean().describe("A loja entrega"),
  taxa_entrega_centavos: z.number().int().min(0).max(100_000).describe("Taxa de entrega em centavos. 500 é R$ 5,00"),
};

const apelido = z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use só letras sem acento, números e hífen.")
  .describe("Final do link da loja, por exemplo: pipoca-da-ana");

export const entradaCriarLoja = z.object({
  nome: camposLoja.nome,
  cidade: camposLoja.cidade,
  uf: camposLoja.uf,
  apelido: apelido.optional(),
  descricao: camposLoja.descricao.optional(),
  bairro: camposLoja.bairro.optional(),
  retirada: camposLoja.retirada.optional(),
  entrega: camposLoja.entrega.optional(),
  taxa_entrega_centavos: camposLoja.taxa_entrega_centavos.optional(),
});
/** O apelido não muda depois de criado, para não quebrar links já divulgados. */
export const entradaEditarLoja = z.object(camposLoja).partial();

const opcao = z.object({ nome: z.string().trim().min(1).max(60).describe("Por exemplo: Grande"), preco_centavos: precoEmCentavos });
const opcoes = z.array(opcao).max(MAXIMO_OPCOES);

const camposProduto = {
  nome: z.string().trim().min(1).max(80).describe("Nome do produto"),
  descricao: livre(500).describe("Vazio apaga"),
  ingredientes: livre(500).describe("Só o que a loja informou. Vazio apaga e mostra não informado"),
  alergenicos: livre(300).describe("Só o que a loja informou, por exemplo: contém leite. Vazio apaga e mostra não informado"),
};

export const entradaCriarProduto = z.object({
  nome: camposProduto.nome,
  preco_centavos: precoEmCentavos.optional().describe("Preço em centavos. 800 é R$ 8,00. Deixe de fora quando houver opções"),
  opcoes: opcoes.optional().describe("Tamanhos ou sabores, cada um com seu preço cheio. Deixe de fora quando o preço for único"),
  descricao: camposProduto.descricao.optional(),
  ingredientes: camposProduto.ingredientes.optional(),
  alergenicos: camposProduto.alergenicos.optional(),
});
export const entradaEditarProduto = z.object({
  ...camposProduto,
  opcoes: opcoes.describe("Lista completa: troca todas as opções. Lista vazia tira as opções e o produto fica com o menor preço que tinha"),
}).partial();

export type CriarLoja = z.output<typeof entradaCriarLoja>;
export type EditarLoja = z.output<typeof entradaEditarLoja>;
export type CriarProduto = z.output<typeof entradaCriarProduto>;
export type EditarProduto = z.output<typeof entradaEditarProduto>;
