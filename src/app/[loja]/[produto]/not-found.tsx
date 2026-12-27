import type { Metadata } from "next";

export const metadata: Metadata = { title: "Produto não encontrado" };

export default function ProdutoNaoEncontrado() {
  return (
    <main>
      <h1>Não achamos este produto</h1>
      <p>Ele pode ter saído do cardápio, ou o link veio cortado.</p>
      <a className="botao" href="./">Ver o cardápio da loja</a>
    </main>
  );
}
