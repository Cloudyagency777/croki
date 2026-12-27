"use client";
import { useState } from "react";
import { ESCREVER, LER, type NivelDeAcesso, permissoesConcedidas } from "@/login/permissoes";
import { login } from "@/login/navegador";

export function FormularioAutorizar({ permissoes }: { permissoes: string[] }) {
  const podeLer = permissoes.includes(LER);
  const podeEscrever = permissoes.includes(ESCREVER);
  const [nivel, setNivel] = useState<NivelDeAcesso>(podeLer ? "leitura" : "completo");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function decidir(aceitar: boolean) {
    setErro("");
    setEnviando(true);
    const pedidas = (new URLSearchParams(window.location.search).get("scope") ?? "").split(" ");
    const { data, error } = await login.oauth2.consent({
      accept: aceitar,
      ...(aceitar && { scope: permissoesConcedidas(pedidas, nivel).join(" ") }),
    });
    if (error || !data?.url) {
      setErro("O pedido venceu ou não é válido. Nenhum acesso foi dado. Volte para a sua IA e peça de novo.");
      setEnviando(false);
    }
    // Se deu certo, a biblioteca leva sozinha de volta para a IA.
  }

  return (
    <form method="post" onSubmit={(e) => { e.preventDefault(); void decidir(true); }}>
      <fieldset>
        <legend className="apagado menor">O que ela vai poder fazer</legend>
        {podeLer && (
          <label className="opcao">
            <input type="radio" name="nivel" checked={nivel === "leitura"} onChange={() => setNivel("leitura")} />
            <span><strong>Só ver</strong>Lê sua loja e seus produtos, mesmo antes de publicar. Não muda nada.</span>
          </label>
        )}
        {podeEscrever && (
          <label className="opcao">
            <input type="radio" name="nivel" checked={nivel === "completo"} onChange={() => setNivel("completo")} />
            <span>
              <strong>Ver e mudar</strong>Também monta a loja, cria e edita produtos, muda preços e fotos, abre, fecha,
              publica e tira a loja do ar.
            </span>
          </label>
        )}
      </fieldset>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button disabled={enviando}>Autorizar</button>
      <button type="button" className="leve" disabled={enviando} onClick={() => decidir(false)}>Não autorizar</button>
    </form>
  );
}
