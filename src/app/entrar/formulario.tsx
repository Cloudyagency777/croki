"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { explicarErro, login } from "@/login/navegador";

export function FormularioEntrar() {
  const parametros = useSearchParams();
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const pedidoDeIA = parametros.has("client_id");

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    setErro("");
    setEnviando(true);
    const { error } = await login.signIn.email({
      email: String(dados.get("email")),
      password: String(dados.get("senha")),
    });
    if (error) {
      setErro(explicarErro(error));
      setEnviando(false);
    } else if (!pedidoDeIA) {
      window.location.assign("/painel");
    }
    // Com pedido de IA, a biblioteca leva sozinha para a página de autorização.
  }

  return (
    <form method="post" onSubmit={enviar}>
      {pedidoDeIA && <p>Uma IA pediu acesso à sua loja. Entre para ver o que ela pede e decidir.</p>}
      <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
      <label>Senha<input name="senha" type="password" autoComplete="current-password" required /></label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      <Link className="botao leve" href={`/criar-conta?${parametros}`}>Criar conta</Link>
    </form>
  );
}
