import { ambiente } from "../ambiente";

/** "Pipoca da Ana" vira "pipoca-da-ana". Pode devolver vazio. */
export function emEndereco(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "");
}

/** Página pública da loja: /pipoca-da-ana */
export const caminhoDaLoja = (apelido: string) => `/${apelido}`;

/** Página pública do produto: /pipoca-da-ana/pipoca-doce-1a2b3c4d. O final vem do id, para o link sobreviver à troca de nome. */
export const caminhoDoProduto = (apelido: string, produto: { id: string; nome: string }) =>
  `/${apelido}/${[emEndereco(produto.nome), produto.id.slice(0, 8)].filter(Boolean).join("-")}`;

/** Começo do id do produto a partir do caminho, ou undefined se o formato não servir. */
export const idNoCaminho = (parte: string) => /(?:^|-)([0-9a-f]{8})$/.exec(parte)?.[1];

/** Para mandar a alguém ou devolver a uma IA. */
export const enderecoCompleto = (caminho: string) => `${ambiente.url}${caminho}`;
