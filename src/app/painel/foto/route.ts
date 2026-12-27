import { ambiente } from "@/ambiente";
import { ErroParaPessoa } from "@/erros";
import { auth } from "@/login";
import { type AlvoDaFoto, guardarFoto, TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { explicar } from "../explicar";

const recusar = (status: number, erro: string) => Response.json({ erro }, { status });

/** Para no limite, mesmo se o pedido mentir ou não disser o tamanho. */
async function lerCorpo(pedido: Request): Promise<Uint8Array> {
  const partes: Uint8Array[] = [];
  let total = 0;
  for await (const parte of pedido.body ?? []) {
    total += parte.length;
    if (total > TAMANHO_MAXIMO_FOTO) throw new ErroParaPessoa(`A foto passa de ${TAMANHO_MAXIMO_FOTO / 1024 / 1024} MB. Escolha uma menor.`);
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

/** Recebe a foto pura no corpo do pedido. Fica fora das ações do painel porque elas aceitam só 1 MB. */
export async function POST(pedido: Request) {
  // Só as telas do próprio Croki. Outro site não pode mandar foto com o login da pessoa.
  if (pedido.headers.get("origin") !== new URL(ambiente.url).origin) return recusar(403, "Esse envio não veio do Croki.");
  const sessao = await auth.api.getSession({ headers: pedido.headers });
  if (!sessao) return recusar(401, "Seu login venceu. Entre de novo e mande a foto outra vez.");

  const busca = new URL(pedido.url).searchParams;
  const para = busca.get("para");
  const alvo: AlvoDaFoto | undefined =
    para === "capa" || para === "perfil" ? { para }
    : para === "produto" ? { para, produtoId: busca.get("produto") ?? "" }
    : undefined;
  if (!alvo) return recusar(400, "Faltou dizer de que é a foto.");

  try {
    return Response.json({ foto: await guardarFoto(sessao.user.id, alvo, await lerCorpo(pedido)) });
  } catch (erro) {
    return recusar(400, explicar(erro));
  }
}
