import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { emReais } from "@/lojas/dinheiro";
import { caminhoDaLoja, caminhoDoProduto, enderecoCompleto } from "@/lojas/enderecos";
import { produtoNaVitrine } from "@/lojas/vitrine";
import { Compartilhar } from "../compartilhar";
import { AvisoDemonstracao, ChamarNoWhatsapp, comoReceber, DadosParaMaquinas, Foto, fichaParaMaquinas, Preco, previa, Situacao } from "../pecas";
import estilo from "../vitrine.module.css";

type Props = { params: Promise<{ loja: string; produto: string }> };

async function abrir({ params }: Props) {
  const partes = await params;
  const achado = await produtoNaVitrine(partes.loja.toLowerCase(), partes.produto.toLowerCase());
  if (!achado) notFound();
  const caminho = caminhoDoProduto(achado.loja.apelido, achado.produto);
  // Desvio temporário: o permanente ficaria guardado no navegador e daria volta sem fim se a loja voltasse ao nome antigo.
  if (`/${partes.loja}/${partes.produto}` !== caminho) redirect(caminho);
  return { ...achado, caminho };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { loja, produto, caminho } = await abrir(props);
  return previa(loja, {
    titulo: `${produto.nome} | ${loja.nome}`,
    texto: produto.descricao ?? `No cardápio de ${loja.nome}, em ${loja.cidade}/${loja.uf}.`,
    caminho,
    foto: produto.foto ?? loja.fotoCapa ?? loja.fotoPerfil,
  });
}

export default async function PaginaDoProduto(props: Props) {
  const { loja, produto, caminho } = await abrir(props);
  const receber = comoReceber(loja);

  return (
    <main className={`${estilo.vitrine} ${estilo.detalhe}`}>
      {loja.demonstracao ? <AvisoDemonstracao /> : <DadosParaMaquinas dados={fichaParaMaquinas(loja, produto)} />}
      <nav className={estilo.voltar} aria-label="Voltar para a loja">
        <a href={caminhoDaLoja(loja.apelido)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 4.5 7.5 12l7.5 7.5" />
          </svg>
          <span>{loja.nome}</span>
        </a>
        <Situacao aberta={loja.aberta} />
      </nav>

      {produto.foto && (
        <div className={`${estilo.foto} ${produto.esgotado ? estilo.esgotado : ""}`}>
          <Foto src={produto.foto} alt={`Foto de ${produto.nome}`} sizes="(min-width: 60rem) 34rem, (min-resolution: 2.5dppx) 64vw, 100vw" primeira />
        </div>
      )}

      <article className={estilo.ficha}>
        <h1>{produto.nome}</h1>
        <div className={estilo.titulo}>
          <Preco produto={produto} />
          <Compartilhar titulo={`${produto.nome}, ${loja.nome}`} endereco={enderecoCompleto(caminho)} />
        </div>
        {produto.esgotado && <strong className={estilo.acabou}>Esgotado</strong>}
        {produto.descricao && <p className={estilo.texto}>{produto.descricao}</p>}

        {produto.opcoes.length > 0 && (
          <>
            <h2>Opções</h2>
            <ul className={estilo.opcoes}>
              {produto.opcoes.map((o) => (
                <li key={o.id}>
                  <span>{o.nome}{!produto.esgotado && !o.disponivel && <strong> Esgotada</strong>}</span>
                  <span>{emReais(o.precoCentavos)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {!loja.demonstracao && (
          <p className={estilo.pedido}>
            Ainda não dá para pedir pelo Croki. Para comprar, {loja.whatsapp ? "chame a loja no WhatsApp." : "fale com a loja por onde você recebeu o link."}
          </p>
        )}
        {loja.whatsapp && <ChamarNoWhatsapp numero={loja.whatsapp} mensagem={`Oi! Vi no Croki: ${produto.nome}\n${enderecoCompleto(caminho)}`} />}

        <h2>Ingredientes</h2>
        <p className={estilo.texto}>{produto.ingredientes?.trim() || "Não informado pela loja."}</p>
        <h2>Alergênicos</h2>
        <p className={estilo.texto}>{produto.alergenicos?.trim() || "Não informado pela loja. Se você tem alergia, pergunte antes."}</p>

        {receber && <><h2>Como receber</h2><p>{receber}, em {[loja.bairro, `${loja.cidade}/${loja.uf}`].filter(Boolean).join(", ")}.</p></>}
        <a className={loja.whatsapp ? `${estilo.cheio} ${estilo.leve}` : estilo.cheio} href={caminhoDaLoja(loja.apelido)}>Ver o cardápio todo</a>
        {!loja.demonstracao && <p className={estilo.vendedor}>Quem vende é {loja.nome}. Os textos, as fotos e os preços são da loja.</p>}
      </article>
    </main>
  );
}
