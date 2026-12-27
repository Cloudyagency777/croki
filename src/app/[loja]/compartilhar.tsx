"use client";

import { useState } from "react";
import estilo from "./vitrine.module.css";

export function Compartilhar({ titulo, endereco }: { titulo: string; endereco: string }) {
  const [aviso, setAviso] = useState("");

  async function compartilhar() {
    if (navigator.share) {
      try {
        return await navigator.share({ title: titulo, url: endereco });
      } catch (erro) {
        // A pessoa fechou a janela de compartilhar: não é erro.
        if ((erro as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(endereco);
      setAviso("Link copiado.");
    } catch {
      setAviso(`Copie o link: ${endereco}`);
    }
  }

  return (
    <>
      <button type="button" className={estilo.compartilhar} onClick={compartilhar}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V20h14v-7.5" />
        </svg>
        Compartilhar
      </button>
      <noscript><style>{`.${estilo.compartilhar}{display:none}`}</style></noscript>
      <p role="status" className={estilo.copiado}>{aviso}</p>
    </>
  );
}
