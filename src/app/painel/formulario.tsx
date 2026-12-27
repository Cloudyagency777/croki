"use client";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import type { Resultado } from "./acoes";

type Acao = (dados: FormData) => Promise<Resultado>;
type Estado = Resultado & { digitado?: FormData };
/** Texto inicial de um campo. Depois de um erro, é o que a pessoa tinha digitado. */
export type Valor = (campo: string, atual?: string | null) => string;

function useAcao(acao: Acao) {
  return useActionState(async (_: Estado, dados: FormData): Promise<Estado> => {
    try {
      return { ...(await acao(dados)), digitado: dados };
    } catch (erro) {
      unstable_rethrow(erro);
      return { erro: "Não consegui falar com o Croki. Confira a internet e tente de novo.", digitado: dados };
    }
  }, {});
}

export function Formulario({ acao, botao, salvando, salvo, children }: {
  acao: Acao;
  botao: string;
  salvando: React.ReactNode;
  /** Frase de confirmação, para quando a pessoa continua na mesma tela. */
  salvo?: string;
  children: (valor: Valor) => React.ReactNode;
}) {
  const [estado, enviar, enviando] = useAcao(acao);
  const [mexeu, setMexeu] = useState(false);
  const { digitado, erro } = estado;
  const pronto = !!digitado && !erro;

  function aoEnviar(evento: React.FormEvent<HTMLFormElement>) {
    // Enviado pelo "action", o React limpa os campos no fim, até quando dá erro. Por aqui, não.
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    setMexeu(false);
    startTransition(() => enviar(dados));
  }

  return (
    <form className="formulario" action={enviar} onSubmit={aoEnviar} onInput={() => setMexeu(true)}>
      {children((campo, atual) => (digitado ? String(digitado.get(campo) ?? "") : (atual ?? "")))}
      {erro && !enviando && <p className="erro" role="alert">{erro}</p>}
      {/* Sem "salvo", a pessoa muda de tela quando dá certo. O botão fica parado para não enviar duas vezes. */}
      <button disabled={enviando || (pronto && !salvo)}>{enviando || (pronto && !salvo) ? salvando : botao}</button>
      <p className="salvo" role="status">{salvo && pronto && !enviando && !mexeu && salvo}</p>
    </form>
  );
}

/** Um botão que faz uma coisa só, com o erro logo abaixo. */
export function BotaoAcao({ acao, campos = {}, className, descricao, children }: {
  acao: Acao;
  campos?: Record<string, string>;
  className?: string;
  /** Para leitor de tela, quando o texto do botão sozinho não diz de que item se trata. */
  descricao?: string;
  children: React.ReactNode;
}) {
  const [{ erro }, enviar, enviando] = useAcao(acao);
  return (
    <form action={enviar} className="botao-acao">
      {Object.entries(campos).map(([nome, valor]) => <input key={nome} type="hidden" name={nome} value={valor} />)}
      <button className={className} disabled={enviando} aria-label={descricao}>{enviando ? "Salvando…" : children}</button>
      {erro && !enviando && <p className="erro" role="alert">{erro}</p>}
    </form>
  );
}
