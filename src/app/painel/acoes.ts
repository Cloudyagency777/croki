"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ErroParaPessoa } from "@/erros";
import { desconectarIA } from "@/login/ias-conectadas";
import { centavosDoTexto } from "@/lojas/dinheiro";
import { entradaCriarLoja, entradaCriarProduto, entradaEditarLoja, entradaEditarProduto } from "@/lojas/entradas";
import * as lojas from "@/lojas/mudancas";
import { explicar } from "./explicar";
import { pessoaLogada } from "./sessao";

// O que as telas do painel fazem. Cada ação confere o login de novo e usa as mesmas regras das ferramentas de IA.
export type Resultado = { erro?: string; produtoId?: string };

async function comLogin(fazer: (donoId: string) => Promise<unknown>): Promise<Resultado> {
  const { id } = await pessoaLogada();
  try {
    await fazer(id);
  } catch (erro) {
    return { erro: explicar(erro) };
  }
  revalidatePath("/painel", "layout");
  return {};
}

const texto = (dados: FormData, campo: string) => String(dados.get(campo) ?? "").trim();

function centavos(digitado: string, oQue: string): number {
  if (!digitado) throw new ErroParaPessoa(`Falta ${oQue}.`);
  const valor = centavosDoTexto(digitado);
  if (valor === null) throw new ErroParaPessoa(`Não entendi ${oQue}: “${digitado}”. Escreva só o valor, assim: 8,50`);
  return valor;
}

export async function criarLoja(dados: FormData) {
  return comLogin((dono) => lojas.criarLoja(dono, entradaCriarLoja.parse({
    nome: texto(dados, "nome"), cidade: texto(dados, "cidade"), uf: texto(dados, "uf"), bairro: texto(dados, "bairro"),
  })));
}

export async function editarLoja(dados: FormData) {
  return comLogin((dono) => {
    const entrega = dados.has("entrega");
    const taxa = texto(dados, "taxa");
    return lojas.editarLoja(dono, entradaEditarLoja.parse({
      nome: texto(dados, "nome"), descricao: texto(dados, "descricao"),
      cidade: texto(dados, "cidade"), uf: texto(dados, "uf"), bairro: texto(dados, "bairro"), whatsapp: texto(dados, "whatsapp"),
      retirada: dados.has("retirada"), entrega,
      taxa_entrega_centavos: !entrega ? undefined : taxa ? centavos(taxa, "a taxa de entrega") : 0,
    }));
  });
}

export async function abrirOuFechar(dados: FormData) {
  return comLogin((dono) => lojas.abrirOuFechar(dono, texto(dados, "aberta") === "sim"));
}

export async function publicarLoja(_: FormData) {
  return comLogin((dono) => lojas.publicarLoja(dono));
}

export async function tirarDoAr(_: FormData) {
  return comLogin((dono) => lojas.tirarDoAr(dono));
}

/** Lê o formulário de produto. As linhas de opção vazias não contam. */
function lerProduto(dados: FormData) {
  const precos = dados.getAll("opcao_preco");
  const opcoes = dados.getAll("opcao_nome")
    .map((nome, i) => ({ nome: String(nome).trim(), preco: String(precos[i] ?? "").trim() }))
    .filter((o) => o.nome || o.preco)
    .map((o) => {
      if (!o.nome) throw new ErroParaPessoa(`Falta o nome da opção que custa ${o.preco}. Por exemplo: Grande.`);
      return { nome: o.nome, preco_centavos: centavos(o.preco, `o preço de “${o.nome}”`) };
    });
  if (dados.has("opcao_nome") && !opcoes.length) throw new ErroParaPessoa("Preencha pelo menos um tamanho ou sabor, com o preço.");
  return {
    textos: {
      nome: texto(dados, "nome"), descricao: texto(dados, "descricao"),
      ingredientes: texto(dados, "ingredientes"), alergenicos: texto(dados, "alergenicos"),
    },
    opcoes,
    preco: opcoes.length ? undefined : centavos(texto(dados, "preco"), "o preço"),
  };
}

export async function criarProduto(dados: FormData) {
  let produtoId: string | undefined;
  const resultado = await comLogin(async (dono) => {
    const { textos, opcoes, preco } = lerProduto(dados);
    const entrada = entradaCriarProduto.parse({ ...textos, ...(opcoes.length ? { opcoes } : { preco_centavos: preco }) });
    produtoId = (await lojas.criarProduto(dono, entrada)).id;
  });
  return { ...resultado, produtoId };
}

export async function editarProduto(dados: FormData) {
  const id = texto(dados, "produto");
  const resultado = await comLogin(async (dono) => {
    const { textos, opcoes, preco } = lerProduto(dados);
    // Os dois formatos são conferidos antes de gravar o primeiro.
    const entrada = entradaEditarProduto.parse({ ...textos, opcoes });
    const { preco_centavos } = entradaCriarProduto.pick({ preco_centavos: true }).parse({ preco_centavos: preco });
    await lojas.editarProduto(dono, id, entrada);
    if (preco_centavos !== undefined) await lojas.mudarPreco(dono, id, preco_centavos);
  });
  if (resultado.erro) return resultado;
  redirect(`/painel#produto-${id}`);
}

export async function marcarEsgotado(dados: FormData) {
  return comLogin((dono) =>
    lojas.marcarEsgotado(dono, texto(dados, "produto"), texto(dados, "esgotado") === "sim", texto(dados, "opcao") || undefined));
}

export async function arquivarProduto(dados: FormData) {
  return comLogin((dono) => lojas.arquivarProduto(dono, texto(dados, "produto"), texto(dados, "arquivado") === "sim"));
}

export async function desconectar(dados: FormData) {
  return comLogin((dono) => desconectarIA(dono, texto(dados, "ia")));
}
