import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { banco } from "@/banco";
import { oauthClient } from "@/banco/tabelas";
import { auth } from "@/login";
import { CONTINUAR, ESCREVER, HORAS_DE_ACESSO, LER } from "@/login/permissoes";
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
  const pedidas = texto(pedido.scope).split(" ");
  const permissoes = pedidas.filter((p) => p === LER || p === ESCREVER);
  const destino = URL.canParse(texto(pedido.redirect_uri)) ? new URL(texto(pedido.redirect_uri)).host : "";

  if (!ia || ia.desativada || !destino || permissoes.length === 0) {
    return (
      <main className="cartaz folha">
        <div><h1 className="longo">Esse pedido não é válido</h1></div>
        <div className="balcao"><p>Nenhum acesso foi dado. Volte para a sua IA e peça a conexão de novo.</p></div>
      </main>
    );
  }

  return (
    <main className="cartaz folha">
      <div><h1 className="longo">{ia.nome || "Uma IA"} quer acesso à sua loja</h1></div>
      <div className="balcao">
        <p>
          Depois de decidir, você volta para <strong>{destino}</strong>. O nome acima foi informado por quem fez o pedido.
          Se você não reconhece esse endereço, não autorize.
        </p>
        <p>
          {pedidas.includes(CONTINUAR)
            ? "A conexão continua valendo, mesmo se você sair do Croki, até você tirar o acesso no painel. Também acaba se a IA ficar um ano sem usar."
            : `Essa IA não pediu para continuar conectada: o acesso acaba em ${HORAS_DE_ACESSO} horas. Dá para tirar antes, no painel.`}
        </p>
        <FormularioAutorizar permissoes={permissoes} />
        <p className="apagado menor" style={{ marginTop: "1rem" }}>
          Você entrou como {sessao.user.email}. Sua senha não é enviada para a IA.
        </p>
      </div>
    </main>
  );
}
