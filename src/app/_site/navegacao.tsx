import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/login";
import estilo from "./site.module.css";

/** Uma consulta por visita, mesmo quando mais de uma parte da página pergunta. */
export const sessaoAtual = cache(async () => auth.api.getSession({ headers: await headers() }));

/** Links do lado direito da faixa amarela. Ficam fora do layout para só estas páginas consultarem o login. */
export async function Navegacao() {
  const sessao = await sessaoAtual();
  return (
    <nav className={estilo.navegacao} aria-label="Sua conta">
      {sessao ? <a href="/painel">Meu painel</a> : (
        <>
          <a href="/#vender">Vender</a>
          <a href="/entrar">Entrar</a>
        </>
      )}
    </nav>
  );
}
