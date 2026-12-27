import type { Metadata } from "next";
import { ambiente } from "@/ambiente";
import { atalhosDeComida, cidadesComLoja, lojasParaMostrar } from "@/lojas/inicio";
import { Atalhos } from "./_site/atalhos";
import { Busca } from "./_site/busca";
import { COMO_COMPRAR, ListaDeLojas } from "./_site/lojas";
import { Mascote } from "./_site/mascote";
import { Navegacao, sessaoAtual } from "./_site/navegacao";
import estilo from "./_site/site.module.css";

export const metadata: Metadata = {
  title: { absolute: "Croki: comida de quem vende por conta própria" },
  description: "Procure pipoca, doce, salgado e outras comidas por loja, produto ou cidade. Vende comida? Monte sua loja no Croki.",
};

// Só na visita. Sem isto, o Next tenta montar a página durante a publicação e consulta o banco à toa.
export const dynamic = "force-dynamic";

/** Quantas lojas o início mostra. O resto fica na busca. */
const LOJAS_NO_INICIO = 8;

export default async function Inicio() {
  const [{ lojas, haMais }, atalhos, cidades] = await Promise.all([lojasParaMostrar(), atalhosDeComida(), cidadesComLoja()]);
  const deVerdade = lojas.filter((l) => !l.demonstracao);
  // A demonstração serve para mostrar como é. Com loja de verdade no ar, ela só ocuparia lugar.
  const mostradas = (deVerdade.length ? deVerdade : lojas).slice(0, LOJAS_NO_INICIO);
  return (
    <>
      <Navegacao />
      <main className={estilo.site}>
        <section className="cartaz">
          <h1>{lojas.length ? "O que você quer comer?" : "Ainda não tem loja aqui."}</h1>
          <Mascote />
          {lojas.length ? <Busca cidades={cidades} /> : (
            <div className="balcao">
              <p className="recado">Quando a primeira loja for publicada, ela aparece nesta página. Você vende comida? Pode ser a sua.</p>
              <a className="botao" href="#vender">Ver como funciona</a>
            </div>
          )}
          <Atalhos atalhos={atalhos} />
        </section>
        {mostradas.length > 0 && (
          <section className={estilo.secao}>
            {deVerdade.length ? (
              <>
                <h2>Lojas no Croki</h2>
                <p>{COMO_COMPRAR}</p>
              </>
            ) : (
              <>
                <h2>Veja como fica uma loja</h2>
                <p>Ainda não há lojas de verdade no ar. Esta é de demonstração: as imagens são desenhos e nada está à venda.</p>
              </>
            )}
            <ListaDeLojas lojas={mostradas} />
            {(haMais || deVerdade.length > mostradas.length) && <a className={`botao leve ${estilo.todas}`} href="/buscar">Ver todas as lojas</a>}
          </section>
        )}
        <Vender />
      </main>
    </>
  );
}

async function Vender() {
  const sessao = await sessaoAtual();
  return (
    <section className={estilo.vender} id="vender">
      <h2>Vende comida?<br />Monte sua loja.</h2>
      <div>
        <p className={estilo.abre}>
          Pipoca, doce, salgado, marmita. Você põe nome, foto e preço pelo celular, e a loja ganha uma página só dela.
        </p>
        <h3>Um link só para o status</h3>
        <p className={estilo.link}>{new URL(ambiente.url).host}/<b>nome-da-sua-loja</b></p>
        <p>Mudou o preço ou acabou um sabor? O link é o mesmo e já abre atualizado. Se você quiser, a página tem um botão para o cliente chamar no seu WhatsApp.</p>
      </div>
      <div className={estilo.conversando}>
        <h3>Cuide dela conversando</h3>
        <figure className={estilo.conversa}>
          <p>Acabou a pipoca doce</p>
          <p><b className="so-leitor">Resposta da IA: </b>Pronto. A pipoca doce está marcada como esgotada.</p>
          <p>E o brigadeiro agora é 4 reais</p>
          <p><b className="so-leitor">Resposta da IA: </b>Mudei o brigadeiro para R$ 4,00.</p>
          <figcaption>Exemplo de conversa</figcaption>
        </figure>
        <p>Conecte uma IA da sua escolha. Você decide se ela só vê ou também muda a loja. Se preferir, faça tudo na tela.</p>
      </div>
      <div className={estilo.comecar}>
        <a className="botao" href={sessao ? "/painel" : "/criar-conta"}>{sessao ? "Ir para o meu painel" : "Criar conta"}</a>
        <p>O Croki está em construção. Já dá para montar e publicar a loja. Ainda não dá para receber pedido nem pagamento por aqui.</p>
      </div>
    </section>
  );
}
