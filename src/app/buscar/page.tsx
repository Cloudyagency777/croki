import type { Metadata } from "next";
import { LIMITE_BUSCA } from "@/lojas/consultas";
import { atalhosDeComida, cidadesComLoja, lojasParaMostrar } from "@/lojas/inicio";
import { Atalhos } from "../_site/atalhos";
import { Busca, enderecoDaBusca } from "../_site/busca";
import { COMO_COMPRAR, ListaDeLojas } from "../_site/lojas";
import { Mascote } from "../_site/mascote";
import { Navegacao } from "../_site/navegacao";
import estilo from "../_site/site.module.css";
import { lerProcura } from "./procura";

export const metadata: Metadata = { title: "Buscar", robots: { index: false } };
// Só na visita: a página muda a cada busca.
export const dynamic = "force-dynamic";

export default async function Buscar({ searchParams }: PageProps<"/buscar">) {
  const cidades = await cidadesComLoja();
  const { texto, cidade, uf, onde } = lerProcura(await searchParams, cidades);
  const { lojas, haMais } = await lojasParaMostrar({ texto, cidade, uf });
  const lugar = onde ? ` em ${onde}` : "";
  return (
    <>
      <Navegacao />
      <main className={estilo.site}>
        <section className="cartaz">
          <Busca cidades={onde && !cidades.includes(onde) ? [onde, ...cidades] : cidades} texto={texto} cidade={onde} />
        </section>
        {lojas.length ? (
          <section className={estilo.secao}>
            <h1>{texto ? <>Lojas com “{texto}”{lugar}</> : `Todas as lojas${lugar}`}</h1>
            <p>
              {haMais ? `Mais de ${LIMITE_BUSCA} lojas. Aqui estão as ${LIMITE_BUSCA} primeiras: escreva mais ou escolha a cidade para achar as outras.`
                : lojas.length === 1 ? "1 loja." : `${lojas.length} lojas.`}
              {" "}{COMO_COMPRAR}
            </p>
            <ListaDeLojas lojas={lojas} noAlto />
          </section>
        ) : <NadaAchado texto={texto} lugar={lugar} />}
      </main>
    </>
  );
}

async function NadaAchado({ texto, lugar }: { texto?: string; lugar: string }) {
  const [atalhos, outras] = await Promise.all([atalhosDeComida(), texto && lugar ? lojasParaMostrar({ texto }) : undefined]);
  return (
    <section className={`cartaz ${estilo.nada}`}>
      <Mascote />
      <div className="balcao">
        <h1>{texto ? <>Nada com “{texto}”{lugar}.</> : `Ainda não tem loja${lugar}.`}</h1>
        {outras?.lojas.length ? (
          <>
            <p>Mas tem em outra cidade.</p>
            <a className="botao" href={enderecoDaBusca({ texto })}>Ver em todas as cidades</a>
          </>
        ) : atalhos.length > 0 ? (
          <>
            <p>{texto ? "Confira se escreveu certo ou tente uma palavra só." : "Tente outra cidade."} Isto dá para achar hoje:</p>
            <Atalhos atalhos={atalhos} />
            <a className="botao leve" href="/buscar">Ver todas as lojas</a>
          </>
        ) : <p>Nenhuma loja está no ar agora.</p>}
      </div>
    </section>
  );
}
