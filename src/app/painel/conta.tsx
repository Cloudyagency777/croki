"use client";
import { useState } from "react";
import { explicarErro, login } from "@/login/navegador";

export function Sair() {
  return (
    <button className="leve" onClick={() => login.signOut().then(() => window.location.assign("/"))}>Sair</button>
  );
}

export function ExcluirConta() {
  const [erro, setErro] = useState("");

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const { error } = await login.deleteUser({ password: String(new FormData(evento.currentTarget).get("senha")) });
    if (error) setErro(explicarErro(error));
    else window.location.assign("/");
  }

  return (
    <details style={{ marginTop: "1.5rem" }}>
      <summary>Excluir minha conta</summary>
      <form method="post" onSubmit={enviar}>
        <p style={{ marginTop: ".75rem" }}>
          Apaga na hora sua conta, sua loja, seus produtos e o acesso das IAs. Não dá para desfazer.
        </p>
        <label>Confirme com sua senha<input name="senha" type="password" autoComplete="current-password" required /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button>Excluir para sempre</button>
      </form>
    </details>
  );
}
