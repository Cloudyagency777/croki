import "@fontsource-variable/bricolage-grotesque";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./estilo.css";

export const metadata: Metadata = {
  title: { default: "Croki", template: "%s | Croki" },
  description: "Cardápio e vitrine para quem vende por conta própria.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffc62b" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topo"><div><Link className="marca" href="/">croki</Link></div></header>
        {children}
        <footer className="rodape">
          <Link href="/termos">Termos de Uso</Link>
          <Link href="/privacidade">Privacidade</Link>
          <div>Belo Horizonte/MG</div>
        </footer>
      </body>
    </html>
  );
}
