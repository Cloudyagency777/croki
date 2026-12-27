import type { Metadata, Viewport } from "next";
import estilo from "./vitrine.module.css";

// Preço e esgotado saem do banco a cada visita.
export const dynamic = "force-dynamic";
/** Fora dos buscadores até a abertura ao público. */
export const metadata: Metadata = { robots: { index: false } };
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function LayoutDaVitrine({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      {/* Links comuns, e não <Link>: ele baixaria as outras páginas no 4G de quem só quer ver o cardápio. */}
      <footer className={estilo.rodape}>
        <a href="/termos">Termos de Uso</a>
        <a href="/privacidade">Privacidade</a>
        <a href="/">Página feita com <img src="/marca/croki.svg" alt="Croki" width={65} height={30} loading="lazy" /></a>
      </footer>
    </>
  );
}
