import { z } from "zod";
import { buscarLojas, LIMITE_BUSCA, verCardapio } from "../lojas/consultas";
import { ErroParaPessoa } from "../erros";
import { ferramenta } from "./definir";
import { formatoLoja, formatoLojaAberta, formatoProduto, mostrarLoja, mostrarLojaAberta, mostrarProduto } from "./formatos";

const definir = ferramenta<undefined>();

/** Conector "Croki": quem compra. Sem cadastro. */
export const ferramentasCliente = [
  definir({
    nome: "buscar_lojas",
    titulo: "Buscar lojas",
    descricao:
      `Procura lojas publicadas no Croki por nome, produto ou cidade. Sem filtros, lista todas. Devolve até ${LIMITE_BUSCA}. ` +
      "Lojas de demonstração vêm marcadas e não vendem de verdade.",
    tipo: "leitura",
    entrada: z.object({
      texto: z.string().trim().min(1).max(80).optional().describe("Nome da loja ou do produto, por exemplo: pipoca"),
      cidade: z.string().trim().min(1).max(80).optional().describe("Nome da cidade, por exemplo: Belo Horizonte"),
      uf: z.string().trim().length(2).toUpperCase().optional().describe("Sigla do estado, por exemplo: MG"),
    }),
    saida: z.object({
      lojas: z.array(formatoLoja),
      ha_mais: z.boolean().describe("true: há mais lojas além das mostradas"),
    }),
    async executar(filtro) {
      const { lojas, haMais } = await buscarLojas(filtro);
      return { lojas: lojas.map(mostrarLoja), ha_mais: haMais };
    },
  }),
  definir({
    nome: "ver_cardapio",
    titulo: "Ver cardápio",
    descricao:
      "Mostra uma loja e seus produtos: preço, opções, foto, se está esgotado, ingredientes e alergênicos informados pela loja, e o WhatsApp dela quando ela deixou público. " +
      "Não reserva nem compra nada.",
    tipo: "leitura",
    entrada: z.object({ loja: z.string().trim().toLowerCase().min(3).max(40).describe("Apelido da loja, como em buscar_lojas") }),
    saida: z.object({ loja: formatoLojaAberta, produtos: z.array(formatoProduto) }),
    async executar({ loja }) {
      const achada = await verCardapio(loja);
      if (!achada) throw new ErroParaPessoa("Não achei uma loja publicada com esse apelido.");
      return { loja: mostrarLojaAberta(achada), produtos: achada.produtos.map((p) => mostrarProduto(p, achada)) };
    },
  }),
];
