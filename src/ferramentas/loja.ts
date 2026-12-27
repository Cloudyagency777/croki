import { z } from "zod";
import { lojaDoDono } from "../lojas/consultas";
import { ferramenta } from "./definir";
import { formatoLoja, formatoProduto, mostrarLoja, mostrarProduto } from "./formatos";

export type ContextoLoja = { usuarioId: string };

const definir = ferramenta<ContextoLoja>();

/** Conector "Croki Loja": quem vende. Pede login. */
export const ferramentasLoja = [
  definir({
    nome: "ver_loja",
    titulo: "Ver minha loja",
    descricao:
      "Mostra as lojas da pessoa que autorizou o acesso, com situação e produtos. Inclui loja em rascunho. " +
      "A lista vem vazia quando a conta ainda não tem loja.",
    tipo: "leitura",
    entrada: z.object({}),
    saida: z.object({
      lojas: z.array(formatoLoja.extend({
        situacao: z.enum(["rascunho", "publicada", "suspensa"]),
        produtos: z.array(formatoProduto),
      })),
    }),
    async executar(_, { usuarioId }) {
      const lojas = [await lojaDoDono(usuarioId)].filter((l) => l !== undefined);
      return {
        lojas: lojas.map((l) => ({ ...mostrarLoja(l), situacao: l.situacao, produtos: l.produtos.map(mostrarProduto) })),
      };
    },
  }),
];
