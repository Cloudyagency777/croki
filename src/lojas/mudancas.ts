import type { CriarLoja, CriarProduto, EditarLoja, EditarProduto } from "./entradas";
import type { LojaComProdutos } from "./consultas";

// Contrato. Quem chama já conferiu login e formato; aqui se confere a quem pertence cada coisa.
export type Produto = LojaComProdutos["produtos"][number];
const aFazer = (): never => { throw new Error("a fazer"); };

export async function criarLoja(donoId: string, dados: CriarLoja): Promise<LojaComProdutos> { return aFazer(); }
export async function editarLoja(donoId: string, dados: EditarLoja): Promise<LojaComProdutos> { return aFazer(); }
export async function abrirOuFechar(donoId: string, aberta: boolean): Promise<LojaComProdutos> { return aFazer(); }
export async function publicarLoja(donoId: string): Promise<LojaComProdutos> { return aFazer(); }
export async function tirarDoAr(donoId: string): Promise<LojaComProdutos> { return aFazer(); }
export async function criarProduto(donoId: string, dados: CriarProduto): Promise<Produto> { return aFazer(); }
export async function editarProduto(donoId: string, produtoId: string, dados: EditarProduto): Promise<Produto> { return aFazer(); }
export async function mudarPreco(donoId: string, produtoId: string, precoCentavos: number, opcaoId?: string): Promise<Produto> { return aFazer(); }
export async function marcarEsgotado(donoId: string, produtoId: string, esgotado: boolean, opcaoId?: string): Promise<Produto> { return aFazer(); }
export async function arquivarProduto(donoId: string, produtoId: string, arquivado: boolean): Promise<Produto> { return aFazer(); }
