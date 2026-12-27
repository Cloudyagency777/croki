import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/login";

/** Quem está usando a página. Sem login, vai para a tela de entrar. */
export async function pessoaLogada() {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) redirect("/entrar");
  return sessao.user;
}
