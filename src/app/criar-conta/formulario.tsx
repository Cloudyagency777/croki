"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { VERSAO_TERMOS } from "@/legal";
import { explicarErro, login } from "@/login/navegador";

export function FormularioCriarConta() {
  const parametros = useSearchParams();
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    setErro("");
    setEnviando(true);
    const { error } = await login.signUp.email({
      name: String(dados.get("nome")),
      email: String(dados.get("email")),
      password: String(dados.get("senha")),
      termosVersao: VERSAO_TERMOS,
    });
    if (error) {
      setErro(explicarErro(error));
      setEnviando(false);
    } else if (!parametros.has("client_id")) {
      window.location.assign("/painel");
    }
  }

  return (
    <form method="post" onSubmit={enviar}>
      <label>Seu nome<input name="nome" autoComplete="name" maxLength={80} required /></label>
      <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
      <label>
        Senha <span className="apagado menor">(10 caracteres ou mais)</span>
        <input name="senha" type="password" autoComplete="new-password" minLength={10} maxLength={128} required />
      </label>
      <p className="apagado menor" style={{ marginTop: ".5rem" }}>
        Guarde bem a senha: ainda não temos recuperação por <span className="junto">e-mail</span>.
      </p>
      <label className="aceite">
        <input type="checkbox" required />
        <span>
          Tenho 18 anos ou mais, aceito os <a href="/termos" target="_blank">Termos de Uso</a> e li
          a <a href="/privacidade" target="_blank">Política de Privacidade</a>.
        </span>
      </label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={enviando}>{enviando ? "Criando…" : "Criar conta"}</button>
      <Link className="botao leve" href={`/entrar?${parametros}`}>Já tenho conta</Link>
    </form>
  );
}
