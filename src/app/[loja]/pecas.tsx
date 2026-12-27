import type { Metadata } from "next";
import { getImageProps } from "next/image";
import { emReais } from "@/lojas/dinheiro";
import { caminhoDaLoja, caminhoDoProduto, enderecoCompleto } from "@/lojas/enderecos";
import { medidasDaFoto, type LojaNaVitrine, type ProdutoNaVitrine } from "@/lojas/vitrine";
import { linkDoWhatsapp } from "@/lojas/whatsapp";
import estilo from "./vitrine.module.css";

/** Foto no tamanho certo para a tela, sem JavaScript. `sizes` pede no máximo o dobro da resolução: além disso só pesa. */
export function Foto({ src, alt, sizes, primeira }: { src: string; alt: string; sizes: string; primeira?: boolean }) {
  const { props } = getImageProps({ src, alt, sizes, width: 1200, height: 1200 });
  return (
    <img src={props.src} srcSet={props.srcSet} sizes={sizes} alt={alt} width={1200} height={1200} decoding="async"
      loading={primeira ? "eager" : "lazy"} fetchPriority={primeira ? "high" : undefined} />
  );
}

export const Situacao = ({ aberta }: { aberta: boolean }) => (
  <strong className={aberta ? estilo.aberta : estilo.fechada}>{aberta ? "Aberta agora" : "Fechada agora"}</strong>
);

export const Preco = ({ produto: p }: { produto: ProdutoNaVitrine }) => (
  <p className={estilo.preco}>
    {p.aPartirDe && <span>a partir de </span>}
    {emReais(p.preco)}
  </p>
);

export function comoReceber(l: LojaNaVitrine): string | null {
  const taxa = l.taxaEntregaCentavos ? `taxa de ${emReais(l.taxaEntregaCentavos)}` : "sem taxa";
  if (l.fazRetirada && l.fazEntrega) return `Retirada ou entrega (${taxa})`;
  if (l.fazEntrega) return `Só entrega (${taxa})`;
  return l.fazRetirada ? "Só retirada, sem entrega" : null;
}

export const ChamarNoWhatsapp = ({ numero, mensagem }: { numero: string; mensagem: string }) => (
  <a className={`${estilo.cheio} ${estilo.chamar}`} href={linkDoWhatsapp(numero, mensagem)}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16v11.5h-8.5L7 20.5v-4H4z" />
    </svg>
    Chamar no WhatsApp
  </a>
);

export const AvisoDemonstracao = () => (
  <p className={estilo.demonstracao}>Loja de demonstração: nada aqui está à venda.</p>
);

/** Dados para buscadores e IAs. O "<" sai escapado: um texto da loja com </script> não pode fechar a marcação. */
export const DadosParaMaquinas = ({ dados }: { dados: object }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, "\\u003c") }} />
);

const quemVende = (l: LojaNaVitrine) => ({ "@type": "Store", name: l.nome, url: enderecoCompleto(caminhoDaLoja(l.apelido)) });

const produtoParaMaquinas = (l: LojaNaVitrine, p: ProdutoNaVitrine) => ({
  "@type": "Product", name: p.nome, url: enderecoCompleto(caminhoDoProduto(l.apelido, p)), image: p.foto ? enderecoCompleto(p.foto) : undefined,
});

/** Uma oferta por opção, ou uma só quando o preço é único. */
const ofertas = (p: ProdutoNaVitrine) =>
  (p.opcoes.length ? p.opcoes : [{ nome: undefined, precoCentavos: p.precoCentavos, disponivel: true }]).map((o) => ({
    "@type": "Offer", name: o.nome, price: (o.precoCentavos / 100).toFixed(2), priceCurrency: "BRL",
    availability: `https://schema.org/${p.disponivel && o.disponivel ? "InStock" : "OutOfStock"}`,
  }));

export function lojaParaMaquinas(l: LojaNaVitrine) {
  const foto = l.fotoCapa ?? l.fotoPerfil;
  return {
    "@context": "https://schema.org",
    ...quemVende(l),
    description: l.descricao ?? undefined,
    image: foto ? enderecoCompleto(foto) : undefined,
    address: { "@type": "PostalAddress", addressLocality: l.cidade, addressRegion: l.uf, addressCountry: "BR" },
    makesOffer: l.produtos.flatMap((p) => ofertas(p).map((o) => ({ ...o, itemOffered: produtoParaMaquinas(l, p) }))),
  };
}

export const fichaParaMaquinas = (l: LojaNaVitrine, p: ProdutoNaVitrine) => ({
  "@context": "https://schema.org",
  ...produtoParaMaquinas(l, p),
  description: p.descricao ?? undefined,
  offers: ofertas(p).map((o) => ({ ...o, seller: quemVende(l) })),
});

/** O que aparece quando alguém manda o link. Sem preço: a prévia fica guardada na conversa e mostraria um valor antigo. */
export async function previa(l: LojaNaVitrine, { titulo, texto, caminho, foto }: { titulo: string; texto: string; caminho: string; foto: string | null }): Promise<Metadata> {
  const limpo = `${l.demonstracao ? "Loja de demonstração, nada está à venda. " : ""}${texto}`.replace(/\s+/g, " ").trim();
  const description = limpo.length > 200 ? `${limpo.slice(0, 199).trimEnd()}…` : limpo;
  const url = enderecoCompleto(caminho);
  const imagem = foto
    ? { url: enderecoCompleto(foto), type: "image/jpeg", alt: titulo, ...(await medidasDaFoto(foto)) }
    : { url: enderecoCompleto("/marca/previa.png"), type: "image/png", alt: "Croki", width: 1200, height: 630 };
  return {
    title: { absolute: titulo },
    description,
    alternates: { canonical: url },
    openGraph: { title: titulo, description, url, siteName: "Croki", locale: "pt_BR", type: "website", images: [imagem] },
    twitter: { card: "summary_large_image", title: titulo, description, images: [imagem] },
  };
}
