import type { Metadata } from "next";
import { Mascote } from "../_site/mascote";
import { FormularioCriarConta } from "./formulario";

export const metadata: Metadata = { title: "Criar conta" };
/** Montada a cada visita, para o formulário já vir na primeira resposta. */
export const dynamic = "force-dynamic";

export default function CriarConta() {
  return (
    <main className="cartaz folha">
      <div>
        <h1>Criar conta</h1>
        <p>Para montar sua loja no Croki.</p>
      </div>
      <Mascote />
      <div className="balcao">
        <noscript><p className="aviso">Para criar a conta, ligue o JavaScript do navegador.</p></noscript>
        <FormularioCriarConta />
      </div>
    </main>
  );
}
