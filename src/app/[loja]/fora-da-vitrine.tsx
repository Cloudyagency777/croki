"use client";

import { useParams } from "next/navigation";

/** Na página da loja quem aparece é a loja: a faixa e o rodapé do Croki ficam de fora. */
export function ForaDaVitrine({ children }: { children: React.ReactNode }) {
  return "loja" in useParams() ? null : children;
}
