import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { caminhoDaLoja, caminhoDoProduto, enderecoCompleto } from "@/lojas/enderecos";
import { lojaNaVitrine } from "@/lojas/vitrine";
import { Compartilhar } from "./compartilhar";
import { AvisoDemonstracao, ChamarNoWhatsapp, comoReceber, DadosParaMaquinas, Foto, lojaParaMaquinas, Preco, previa, Situacao } from "./pecas";
import estilo from "./vitrine.module.css";

type Props = { params: Promise<{ loja: string }> };

async function abrir({ params }: Props) {
  const parte = (await params).loja;
  const loja = await lojaNaVitrine(parte.toLowerCase());
  if (!loja) notFound();
  if (parte !== loja.apelido) redirect(caminhoDaLoja(loja.apelido));
  return loja;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const loja = await abrir(props);
  return previa(loja, {
    titulo: loja.nome,
    texto: loja.descricao ?? `Cardápio de ${loja.nome}, em ${loja.cidade}/${loja.uf}.`,
    caminho: caminhoDaLoja(loja.apelido),
    foto: loja.fotoCapa ?? loja.fotoPerfil ?? loja.produtos.find((p) => p.foto)?.foto ?? null,
  });
}

export default async function PaginaDaLoja(props: Props) {
  const loja = await abrir(props);
  const receber = comoReceber(loja);
  // Com poucos produtos a foto ocupa a tela toda; com muitos, fica ao lado, para achar rápido sem rolar demais.
  const poucos = loja.produtos.length <= 2;
  const primeiraFoto = loja.produtos.findIndex((p) => p.foto);

  return (
    <main className={`${estilo.vitrine} ${estilo.loja}`}>
      {loja.demonstracao ? <AvisoDemonstracao /> : <DadosParaMaquinas dados={lojaParaMaquinas(loja)} />}
      {loja.fotoCapa && (
        <div className={estilo.capa}>
          <Foto src={loja.fotoCapa} alt={`Foto de capa de ${loja.nome}`} sizes="(min-width: 60rem) 72rem, (min-resolution: 2.5dppx) 64vw, 100vw" primeira />
        </div>
      )}

      <header className={estilo.perfil}>
        <div className={estilo.nome}>
          {loja.fotoPerfil && <Foto src={loja.fotoPerfil} alt={`Foto de ${loja.nome}`} sizes="(min-width: 60rem) 7rem, 5rem" primeira />}
          <div>
            <h1>{loja.nome}</h1>
            <p><Situacao aberta={loja.aberta} /></p>
          </div>
        </div>
        {loja.descricao && (loja.descricao.length > 160 ? (
          <details className={estilo.sobre}>
            <summary>Sobre a loja</summary>
            <p className={estilo.texto}>{loja.descricao}</p>
          </details>
        ) : <p className={estilo.texto}>{loja.descricao}</p>)}
        <ul className={estilo.dados}>
          <li>{[loja.bairro, `${loja.cidade}/${loja.uf}`].filter(Boolean).join(", ")}</li>
          {receber && <li>{receber}</li>}
        </ul>
        {loja.whatsapp && <ChamarNoWhatsapp numero={loja.whatsapp} mensagem="Oi! Vi seu cardápio no Croki." />}
      </header>

      <section className={estilo.cardapio} aria-labelledby="cardapio">
        <div className={estilo.titulo}>
          <h2 id="cardapio">Cardápio</h2>
          <Compartilhar titulo={loja.nome} endereco={enderecoCompleto(caminhoDaLoja(loja.apelido))} />
        </div>
        {!loja.demonstracao && loja.produtos.length > 0 && <p className={estilo.pedido}>{loja.whatsapp ? "Para comprar, chame a loja no WhatsApp. Ainda não dá para pedir pelo Croki." : "Só para ver: ainda não dá para pedir pelo Croki."}</p>}
        {loja.produtos.length === 0 && <p className={estilo.pedido}>Nenhum produto no momento.</p>}
        <ul className={poucos ? estilo.grandes : estilo.fila}>
          {loja.produtos.map((p, i) => (
            <li key={p.id} className={p.esgotado ? estilo.esgotado : undefined}>
              {p.foto && (
                <div className={estilo.foto}>
                  <Foto src={p.foto} alt={`Foto de ${p.nome}`} primeira={i === primeiraFoto && !loja.fotoCapa}
                    sizes={poucos
                      ? "(min-width: 60rem) 38rem, (min-resolution: 2.5dppx) 64vw, 100vw"
                      : "(min-width: 60rem) 15rem, (min-resolution: 2.5dppx) 29vw, 44vw"} />
                </div>
              )}
              <div className={estilo.produto}>
                <h3><a href={caminhoDoProduto(loja.apelido, p)}>{p.nome}</a></h3>
                <Preco produto={p} />
                {p.esgotado && <strong className={estilo.acabou}>Esgotado</strong>}
                {p.descricao && <p className={estilo.resumo}>{p.descricao}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {!loja.demonstracao && <p className={estilo.vendedor}>Quem vende é {loja.nome}. Os textos, as fotos e os preços são da loja.</p>}
    </main>
  );
}
