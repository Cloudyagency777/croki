import type { Metadata } from "next";
import { Mascote } from "../_site/mascote";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };
/** Montada a cada visita, para o formulário já vir na primeira resposta. */
export const dynamic = "force-dynamic";

export default function Entrar() {
  return (
    <main className="cartaz folha">
      <div>
        <h1>Entrar</h1>
        <p>Para cuidar da sua loja.</p>
      </div>
      <Mascote />
      <div className="balcao">
        <noscript><p className="aviso">Para entrar, ligue o JavaScript do navegador.</p></noscript>
        <FormularioEntrar />
      </div>
    </main>
  );
}
