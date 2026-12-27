import Link from "next/link";

export default function Inicio() {
  return (
    <main>
      <h1>Sua lojinha pronta, que você cuida conversando.</h1>
      <p>
        Pipoca, doce, salgado: o Croki vai ser o cardápio de quem vende por conta própria. Um link só para mandar no
        status, e uma IA da sua escolha para mudar preço e marcar o que acabou.
      </p>
      <p className="aviso">
        O Croki está em construção. Já dá para montar e publicar sua loja, com um link só. Ainda não dá para pedir nem
        pagar por aqui.
      </p>
      <Link className="botao" href="/criar-conta">Criar conta</Link>
      <Link className="botao leve" href="/entrar">Já tenho conta</Link>
    </main>
  );
}
