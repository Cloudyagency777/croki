"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

const semMudanca = () => () => {};
const temCompartilhar = () => typeof navigator.share === "function";

/** Copia o texto. Com "compartilhar", abre as opções do celular (WhatsApp, por exemplo) quando ele tiver isso. */
export function Copiar({ texto, rotulo, compartilhar = false, className, descricao }: {
  texto: string;
  rotulo: string;
  compartilhar?: boolean;
  className?: string;
  descricao?: string;
}) {
  const podeCompartilhar = useSyncExternalStore(semMudanca, temCompartilhar, () => false) && compartilhar;
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const espera = setTimeout(() => setCopiado(false), 2500);
    return () => clearTimeout(espera);
  }, [copiado]);

  async function usar() {
    if (podeCompartilhar) {
      // Fechar a janela do celular sem escolher nada também cai no erro. Não há o que avisar.
      await navigator.share({ url: texto }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      window.prompt("Copie daqui:", texto);
    }
  }

  return (
    <button type="button" className={className} onClick={usar}>
      <span aria-live="polite">{copiado ? "Copiado" : podeCompartilhar ? "Compartilhar" : rotulo}</span>
      {descricao && <span className="so-leitor"> {descricao}</span>}
    </button>
  );
}
