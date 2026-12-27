import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/login";
import { desconectarIA, listarIAs } from "@/login/ias-conectadas";
import { ESCREVER } from "@/login/permissoes";
import { ExcluirConta, Sair } from "./conta";

export const metadata: Metadata = { title: "Painel" };

async function pessoaLogada() {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) redirect("/entrar");
  return sessao.user;
}

async function desconectar(dados: FormData) {
  "use server";
  const pessoa = await pessoaLogada();
  await desconectarIA(pessoa.id, String(dados.get("clientId")));
  revalidatePath("/painel");
}

export default async function Painel() {
  const pessoa = await pessoaLogada();
  const ias = await listarIAs(pessoa.id);
  return (
    <main>
      <h1>Olá, {pessoa.name}</h1>
      <p className="aviso">Montar a loja ainda não está disponível. É a próxima parte do Croki.</p>
      <h2>IAs conectadas</h2>
      {ias.length === 0 ? (
        <p className="apagado">Nenhuma IA tem acesso à sua conta.</p>
      ) : (
        <ul className="linhas">
          {ias.map((ia) => (
            <li key={ia.clientId}>
              <span>
                <strong>{ia.nome || "IA sem nome"}</strong><br />
                <span className="apagado menor">{ia.permissoes.includes(ESCREVER) ? "Ver e mudar" : "Só ver"}</span>
              </span>
              <form action={desconectar}>
                <input type="hidden" name="clientId" value={ia.clientId} />
                <button className="texto">Tirar acesso</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <h2>Sua conta</h2>
      <p className="apagado">{pessoa.email}</p>
      <Sair />
      <ExcluirConta />
    </main>
  );
}
