import { sql } from "drizzle-orm";
import { boolean, check, customType, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./tabelas-login";

const bytes = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const momento = (nome: string) => timestamp(nome, { withTimezone: true });

export const situacaoLoja = pgEnum("situacao_loja", ["rascunho", "publicada", "suspensa"]);

export const lojas = pgTable(
  "lojas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    donoId: text("dono_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** Parte final do link da loja: croki/<apelido> */
    apelido: text("apelido").notNull().unique(),
    nome: text("nome").notNull(),
    descricao: text("descricao"),
    fotoCapa: text("foto_capa"),
    fotoPerfil: text("foto_perfil"),
    cidade: text("cidade").notNull(),
    uf: text("uf").notNull(),
    bairro: text("bairro"),
    /** Só dígitos, com o 55. Quem vende escolhe informar, e aí ele é público. */
    whatsapp: text("whatsapp"),
    situacao: situacaoLoja("situacao").notNull().default("rascunho"),
    aberta: boolean("aberta").notNull().default(false),
    fazRetirada: boolean("faz_retirada").notNull().default(true),
    fazEntrega: boolean("faz_entrega").notNull().default(false),
    taxaEntregaCentavos: integer("taxa_entrega_centavos").notNull().default(0),
    /** Loja de demonstração: nunca gera cobrança real. */
    demonstracao: boolean("demonstracao").notNull().default(false),
    criadaEm: momento("criada_em").notNull().defaultNow(),
    atualizadaEm: momento("atualizada_em").notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    // Uma loja por conta.
    uniqueIndex("lojas_dono_unica").on(t.donoId),
    index("lojas_cidade_idx").on(t.uf, t.cidade),
    check("lojas_apelido_valido", sql`${t.apelido} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${t.apelido}) between 3 and 40`),
    check("lojas_uf_valida", sql`${t.uf} ~ '^[A-Z]{2}$'`),
    check("lojas_taxa_valida", sql`${t.taxaEntregaCentavos} >= 0`),
    check("lojas_whatsapp_valido", sql`${t.whatsapp} ~ '^55[1-9][0-9]{9,10}$'`),
  ],
);

export const produtos = pgTable(
  "produtos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    nome: text("nome").notNull(),
    descricao: text("descricao"),
    foto: text("foto"),
    precoCentavos: integer("preco_centavos").notNull(),
    moeda: text("moeda").notNull().default("BRL"),
    disponivel: boolean("disponivel").notNull().default(true),
    /** Vazio quer dizer "não informado". Nunca supor. */
    ingredientes: text("ingredientes"),
    alergenicos: text("alergenicos"),
    ordem: integer("ordem").notNull().default(0),
    arquivadoEm: momento("arquivado_em"),
    criadoEm: momento("criado_em").notNull().defaultNow(),
    atualizadoEm: momento("atualizado_em").notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    index("produtos_loja_idx").on(t.lojaId, t.ordem),
    // Se a IA repetir o pedido de criar, não nasce produto dobrado.
    uniqueIndex("produtos_nome_unico").on(t.lojaId, sql`lower(${t.nome})`).where(sql`${t.arquivadoEm} is null`),
    check("produtos_preco_valido", sql`${t.precoCentavos} > 0`),
    check("produtos_moeda_valida", sql`${t.moeda} = 'BRL'`),
  ],
);

export const variacoes = pgTable(
  "variacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    produtoId: uuid("produto_id").notNull().references(() => produtos.id, { onDelete: "cascade" }),
    /** Ex.: "Grande", "Chocolate" */
    nome: text("nome").notNull(),
    precoCentavos: integer("preco_centavos").notNull(),
    disponivel: boolean("disponivel").notNull().default(true),
    ordem: integer("ordem").notNull().default(0),
  },
  (t) => [
    index("variacoes_produto_idx").on(t.produtoId, t.ordem),
    check("variacoes_preco_valido", sql`${t.precoCentavos} > 0`),
  ],
);

/** Fotos já reduzidas e sem dados do aparelho. O endereço público é /fotos/<id>.jpg, ou <id>-384.webp e <id>-828.webp nas telas. */
export const fotos = pgTable(
  "fotos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lojaId: uuid("loja_id").notNull().references(() => lojas.id, { onDelete: "cascade" }),
    dados: bytes("dados").notNull(),
    largura384: bytes("largura_384").notNull(),
    largura828: bytes("largura_828").notNull(),
    criadaEm: momento("criada_em").notNull().defaultNow(),
  },
  (t) => [index("fotos_loja_idx").on(t.lojaId)],
);
