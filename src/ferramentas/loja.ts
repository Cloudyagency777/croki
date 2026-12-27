import { z } from "zod";
import { ErroParaPessoa } from "../erros";
import { faltaParaPublicar, lojaDoDono, type LojaComProdutos } from "../lojas/consultas";
import { entradaCriarLoja, entradaCriarProduto, entradaEditarLoja, entradaEditarProduto, precoEmCentavos } from "../lojas/entradas";
import { baixarImagem, guardarFoto } from "../lojas/fotos";
import {
  abrirOuFechar, arquivarProduto, criarLoja, criarProduto, editarLoja, editarProduto, marcarEsgotado, mudarPreco, publicarLoja, tirarDoAr,
  type Produto,
} from "../lojas/mudancas";
import { ferramenta } from "./definir";
import { formatoMeuProduto, formatoMinhaLoja, mostrarMeuProduto, mostrarMinhaLoja } from "./formatos";

export type ContextoLoja = { usuarioId: string };

const definir = ferramenta<ContextoLoja>();

const saidaLoja = z.object({ loja: formatoMinhaLoja });
const saidaProduto = z.object({ produto: formatoMeuProduto });

const mostrar = async (l: LojaComProdutos) => mostrarMinhaLoja(l, await faltaParaPublicar(l));
const comLoja = async (l: LojaComProdutos) => ({ loja: await mostrar(l) });
const comProduto = async (p: Produto, usuarioId: string) => ({ produto: mostrarMeuProduto(p, (await lojaDoDono(usuarioId))!) });

const produto_id = z.uuid("não é um código de produto").toLowerCase().describe("Código do produto, como em ver_loja");
const opcao_id = z.uuid("não é um código de opção").toLowerCase().optional().describe("Código da opção, como em ver_loja. Sem ele, vale para o produto");

const NA_HORA = "Numa loja publicada, a mudança aparece na hora para os clientes.";

/** Aceita com ou sem o começo "data:image/jpeg;base64,". */
function lerBase64(texto: string) {
  const limpo = texto.replace(/^data:[^,]*,/, "").replace(/\s/g, "");
  if (/[^A-Za-z0-9+/_=-]/.test(limpo)) throw new ErroParaPessoa("Não consegui ler a foto: o texto em imagem_base64 não é base64.");
  return Buffer.from(limpo, "base64");
}

/**
 * Conector "Croki Loja": quem vende. Pede login.
 * As entradas são strict: ignorar um campo que não existe faria a IA achar que a mudança foi feita.
 */
export const ferramentasLoja = [
  definir({
    nome: "ver_loja",
    titulo: "Ver minha loja",
    descricao:
      "Mostra a loja da pessoa que autorizou o acesso: situação, fotos, produtos, produtos arquivados e o que falta para publicar. " +
      "Inclui loja em rascunho. O campo loja vem null quando a conta ainda não tem loja.",
    tipo: "leitura",
    entrada: z.object({}),
    saida: z.object({ loja: formatoMinhaLoja.nullable() }),
    async executar(_, { usuarioId }) {
      const loja = await lojaDoDono(usuarioId);
      return { loja: loja ? await mostrar(loja) : null };
    },
  }),
  definir({
    nome: "criar_loja",
    titulo: "Criar loja",
    descricao:
      "Cria a loja da conta em rascunho, que só a própria pessoa vê. Cada conta tem uma loja. " +
      "O apelido é o final do link e não muda depois. Sem ele, o Croki monta um a partir do nome.",
    tipo: "escrita",
    entrada: entradaCriarLoja.strict(),
    saida: saidaLoja,
    executar: async (dados, { usuarioId }) => comLoja(await criarLoja(usuarioId, dados)),
  }),
  definir({
    nome: "editar_loja",
    titulo: "Editar loja",
    descricao:
      "Muda nome, descrição, cidade, bairro, retirada, entrega, taxa de entrega ou WhatsApp. Só muda os campos enviados. " +
      "O número de WhatsApp fica público: aparece na página da loja e nas respostas às IAs. " +
      `Uma loja publicada não pode ficar sem retirada e sem entrega. ${NA_HORA}`,
    tipo: "escrita",
    repetivel: true,
    entrada: entradaEditarLoja.strict(),
    saida: saidaLoja,
    executar: async (dados, { usuarioId }) => comLoja(await editarLoja(usuarioId, dados)),
  }),
  definir({
    nome: "abrir_fechar_loja",
    titulo: "Abrir ou fechar loja",
    descricao: `Marca a loja como aberta ou fechada. Fechada, ela continua visível para os clientes, com o aviso de fechada. ${NA_HORA}`,
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({ aberta: z.boolean().describe("true abre, false fecha") }),
    saida: saidaLoja,
    executar: async ({ aberta }, { usuarioId }) => comLoja(await abrirOuFechar(usuarioId, aberta)),
  }),
  definir({
    nome: "publicar_loja",
    titulo: "Publicar loja",
    descricao:
      "Torna a loja pública: ela aparece na busca do Croki e qualquer pessoa vê nome, cidade, bairro, descrição, fotos, produtos, preços e o WhatsApp, se ele foi informado. " +
      "Não abre nem fecha a loja. Se ela já está publicada, nada muda. Quando falta algo para publicar, nada muda e a resposta diz o que falta.",
    tipo: "sensivel",
    repetivel: true,
    entrada: z.strictObject({}),
    saida: saidaLoja,
    executar: async (_, { usuarioId }) => comLoja(await publicarLoja(usuarioId)),
  }),
  definir({
    nome: "tirar_loja_do_ar",
    titulo: "Tirar loja do ar",
    descricao:
      "Volta a loja para rascunho. Ela some na hora da busca e do cardápio, e o link dela para de abrir. " +
      "Dados, produtos e fotos continuam guardados e a loja pode ser publicada de novo.",
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({}),
    saida: saidaLoja,
    executar: async (_, { usuarioId }) => comLoja(await tirarDoAr(usuarioId)),
  }),
  definir({
    nome: "criar_produto",
    titulo: "Criar produto",
    descricao:
      "Cadastra um produto com um preço único ou com opções, cada uma com seu preço. O produto já entra disponível. " +
      "Numa loja publicada, aparece na hora para os clientes.",
    tipo: "escrita",
    entrada: entradaCriarProduto.strict(),
    saida: saidaProduto,
    executar: async (dados, { usuarioId }) => comProduto(await criarProduto(usuarioId, dados), usuarioId),
  }),
  definir({
    nome: "editar_produto",
    titulo: "Editar produto",
    descricao:
      "Muda nome, descrição, ingredientes, alergênicos ou opções de um produto. Só muda os campos enviados. " +
      `A lista de opções é trocada inteira, com os preços dela. O preço único muda em mudar_preco. ${NA_HORA}`,
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({ produto_id, ...entradaEditarProduto.shape }),
    saida: saidaProduto,
    executar: async ({ produto_id, ...dados }, { usuarioId }) => comProduto(await editarProduto(usuarioId, produto_id, dados), usuarioId),
  }),
  definir({
    nome: "mudar_preco",
    titulo: "Mudar preço",
    descricao: `Muda o preço de um produto ou de uma opção dele. ${NA_HORA}`,
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({ produto_id, opcao_id, preco_centavos: precoEmCentavos }),
    saida: saidaProduto,
    executar: async ({ produto_id, opcao_id, preco_centavos }, { usuarioId }) =>
      comProduto(await mudarPreco(usuarioId, produto_id, preco_centavos, opcao_id), usuarioId),
  }),
  definir({
    nome: "marcar_esgotado",
    titulo: "Marcar esgotado",
    descricao:
      "Marca um produto, ou uma opção dele, como esgotado ou de volta à venda. Esgotado continua no cardápio, com o aviso. " +
      "Voltar uma opção de um produto todo esgotado volta só essa opção. Voltar um produto com todas as opções esgotadas volta todas. " +
      NA_HORA,
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({ produto_id, opcao_id, esgotado: z.boolean().describe("true esgota, false volta à venda") }),
    saida: saidaProduto,
    executar: async ({ produto_id, opcao_id, esgotado }, { usuarioId }) =>
      comProduto(await marcarEsgotado(usuarioId, produto_id, esgotado, opcao_id), usuarioId),
  }),
  definir({
    nome: "arquivar_produto",
    titulo: "Arquivar produto",
    descricao: `Tira um produto do cardápio sem apagar, ou traz de volta um arquivado. ${NA_HORA}`,
    tipo: "escrita",
    repetivel: true,
    entrada: z.strictObject({ produto_id, arquivado: z.boolean().describe("true arquiva, false traz de volta") }),
    saida: saidaProduto,
    executar: async ({ produto_id, arquivado }, { usuarioId }) => comProduto(await arquivarProduto(usuarioId, produto_id, arquivado), usuarioId),
  }),
  definir({
    nome: "enviar_foto",
    titulo: "Enviar foto",
    descricao:
      "Põe uma foto num produto, na capa ou no perfil da loja, a partir de um endereço da internet ou do arquivo em base64. " +
      "Troca a foto que havia, e a antiga é apagada. O Croki reduz a imagem e tira os dados do aparelho, como o local. " +
      `Aceita JPEG, PNG e WebP de até 8 MB. ${NA_HORA}`,
    tipo: "escrita",
    externa: true,
    entrada: z.strictObject({
      para: z.enum(["produto", "capa", "perfil"]),
      produto_id: produto_id.optional().describe("Código do produto, como em ver_loja. Só quando para for produto"),
      imagem_url: z.string().trim().max(2048).regex(/^https:\/\//i, "precisa começar com https://").optional()
        .describe("Endereço público e direto da imagem, com https. Usar este ou imagem_base64"),
      imagem_base64: z.string().min(1).optional().describe("Arquivo da imagem em base64, com ou sem o começo data:. Usar este ou imagem_url"),
    })
      .refine((d) => (d.para === "produto") === (d.produto_id !== undefined), "mande produto_id quando para for produto, e só nesse caso")
      .refine((d) => (d.imagem_url === undefined) !== (d.imagem_base64 === undefined), "mande imagem_url ou imagem_base64, só um dos dois"),
    saida: z.object({
      loja: formatoMinhaLoja.nullable().describe("Vem quando a foto é da capa ou do perfil"),
      produto: formatoMeuProduto.nullable().describe("Vem quando a foto é de um produto"),
    }),
    async executar({ para, produto_id, imagem_url, imagem_base64 }, { usuarioId }) {
      // Antes de baixar, para não gastar rede com uma foto que não teria onde ficar.
      const antes = await lojaDoDono(usuarioId);
      if (!antes) throw new ErroParaPessoa("Você ainda não tem loja. Crie a loja primeiro.");
      if (produto_id && !antes.produtos.some((p) => p.id === produto_id)) throw new ErroParaPessoa("Não achei esse produto na sua loja.");
      const bytes = imagem_url ? await baixarImagem(imagem_url) : lerBase64(imagem_base64!);
      await guardarFoto(usuarioId, para === "produto" ? { para, produtoId: produto_id! } : { para }, bytes);
      const loja = (await lojaDoDono(usuarioId))!;
      const produto = loja.produtos.find((p) => p.id === produto_id);
      return produto ? { loja: null, produto: mostrarMeuProduto(produto, loja) } : { loja: await mostrar(loja), produto: null };
    },
  }),
];
