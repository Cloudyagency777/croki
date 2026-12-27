import type { Metadata } from "next";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <main>
      <h1>Não achamos esta página</h1>
      <p>O link pode ter vindo cortado ou com uma letra trocada. Toque de novo no link original ou peça outro para quem mandou.</p>
      <p>A loja também pode ainda não estar no ar ou ter saído do Croki.</p>
      <a className="botao" href="/buscar">Procurar lojas</a>
      <h2>A loja é sua?</h2>
      <p>No painel você vê se ela já está no ar e copia o link certo.</p>
      <a className="botao leve" href="/painel">Ir para o painel</a>
    </main>
  );
}
