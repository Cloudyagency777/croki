import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { banco } from "@/banco";
import { oauthClient } from "@/banco/tabelas";
import { auth } from "@/login";
import { ESCREVER, LER } from "@/login/permissoes";
import { FormularioAutorizar } from "./formulario";

export const metadata: Metadata = { title: "Autorizar IA" };

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function Autorizar({ searchParams }: PageProps<"/autorizar">) {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) redirect("/entrar");

  const pedido = await searchParams;
  const [ia] = await banco
    .select({ nome: oauthClient.name, desativada: oauthClient.disabled })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, texto(pedido.client_id)));
  const permissoes = texto(pedido.scope).split(" ").filter((p) => p === LER || p === ESCREVER);
  const destino = URL.canParse(texto(pedido.redirect_uri)) ? new URL(texto(pedido.redirect_uri)).host : "";

  if (!ia || ia.desativada || !destino || permissoes.length === 0) {
    return (
      <main>
        <h1>Esse pedido não é válido</h1>
        <p>Nenhum acesso foi dado. Volte para a sua IA e peça a conexão de novo.</p>
      </main>
    );
  }

  return (
    <main>
      <h1>{ia.nome || "Uma IA"} quer acesso à sua loja</h1>
      <p>
        Depois de decidir, você volta para <strong>{destino}</strong>. O nome acima foi informado por quem fez o pedido.
        Se você não reconhece esse endereço, não autorize.
      </p>
      <FormularioAutorizar permissoes={permissoes} />
      <p className="apagado menor" style={{ marginTop: "1rem" }}>
        Você entrou como {sessao.user.email}. Sua senha não é enviada para a IA. Para tirar o acesso depois, abra o painel
        do Croki.
      </p>
    </main>
  );
}
