// Contrato. Ver docs/PLANO.md, etapa 3.
export type AlvoDaFoto = { para: "produto"; produtoId: string } | { para: "capa" } | { para: "perfil" };
export const TAMANHO_MAXIMO_FOTO = 8 * 1024 * 1024;
const aFazer = (): never => { throw new Error("a fazer"); };

/** Reduz, tira os dados do aparelho, guarda e troca a foto antiga. Devolve o caminho: /fotos/<id>.jpg */
export async function guardarFoto(donoId: string, alvo: AlvoDaFoto, bytes: Uint8Array): Promise<string> { return aFazer(); }
/** Baixa uma imagem de fora com segurança. Só https e endereço público. */
export async function baixarImagem(endereco: string): Promise<Uint8Array> { return aFazer(); }
/** Foto para a rota pública. */
export async function lerFoto(id: string): Promise<Buffer | undefined> { return aFazer(); }
