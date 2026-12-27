import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { ambiente } from "@/ambiente";
import { ForaDaVitrine } from "./[loja]/fora-da-vitrine";
import "./[loja]/fonte-reserva.css";
import "./estilo.css";

// O next/font avisa o navegador da fonte já no começo. A reserva dele é a Arial, que não existe no Android: a nossa está em fonte-reserva.css.
const fonte = localFont({
  src: "../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  weight: "200 800",
  adjustFontFallback: false,
  fallback: ["Reserva", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(ambiente.url),
  title: { default: "Croki", template: "%s | Croki" },
  description: "Cardápio e vitrine para quem vende por conta própria.",
  openGraph: {
    siteName: "Croki", locale: "pt_BR", type: "website",
    images: [{ url: "/marca/previa.png", width: 1200, height: 630, alt: "Croki" }],
  },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffc92a" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={fonte.className}>
        <ForaDaVitrine>
          <header className="topo">
            <div>
              <Link className="marca" href="/">
                {/* Prioridade baixa: sem isso o React manda baixar o logo até na vitrine, onde a faixa não aparece. */}
                <img src="/marca/croki.svg" alt="Croki" width={103} height={48} fetchPriority="low" style={{ display: "block" }} />
              </Link>
            </div>
          </header>
        </ForaDaVitrine>
        {children}
        <ForaDaVitrine>
          <footer className="rodape">
            <Link href="/termos">Termos de Uso</Link>
            <Link href="/privacidade">Privacidade</Link>
            <div>Belo Horizonte/MG</div>
          </footer>
        </ForaDaVitrine>
      </body>
    </html>
  );
}
