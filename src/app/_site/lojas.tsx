import { emReais } from "@/lojas/dinheiro";
import { caminhoDaLoja, caminhoDoProduto } from "@/lojas/enderecos";
import type { LojaNaLista } from "@/lojas/inicio";
import { Foto } from "./foto";
import estilo from "./site.module.css";

/** Dito uma vez, antes da lista, onde a pessoa esperaria comprar. */
export const COMO_COMPRAR = "Ainda não dá para pedir nem pagar pelo Croki. Se a loja informou o WhatsApp, o botão para chamar fica na página dela.";

function comoReceber(l: LojaNaLista) {
  const taxa = l.taxaEntregaCentavos ? `taxa de ${emReais(l.taxaEntregaCentavos)}` : "sem taxa";
  if (l.fazEntrega) return `${l.fazRetirada ? "Retirada ou entrega" : "Só entrega"}, ${taxa}`;
  return l.fazRetirada ? "Só retirada" : null;
}

function Loja({ loja: l, primeira }: { loja: LojaNaLista; primeira: boolean }) {
  const nome = <h3><a href={caminhoDaLoja(l.apelido)}>{l.nome}</a></h3>;
  const receber = comoReceber(l);
  return (
    <li className={estilo.loja}>
      <div className={l.foto ? estilo.frente : `${estilo.frente} ${estilo.letreiro}`}>
        {l.foto ? <Foto src={l.foto} alt={`Foto de ${l.nome}`} sizes="(min-width: 60rem) 21rem, (min-resolution: 2.5dppx) 64vw, 100vw" primeira={primeira} /> : nome}
        {l.demonstracao ? <strong className={estilo.exemplo}>Demonstração</strong>
          : <strong className={l.aberta ? estilo.aberta : estilo.fechada}>{l.aberta ? "Aberta" : "Fechada"}</strong>}
      </div>
      <div className={estilo.dados}>
        {l.foto && nome}
        <p>{[l.bairro, `${l.cidade}/${l.uf}`].filter(Boolean).join(", ")}</p>
        {receber && <p>{receber}</p>}
        {l.demonstracao && <p className={estilo.demonstracao}>Loja de demonstração: nada aqui está à venda.</p>}
      </div>
      {l.produtos.length > 0 && (
        <ul className={estilo.produtos} aria-label={`Do cardápio de ${l.nome}`}>
          {l.produtos.map((p) => (
            <li key={p.id} className={p.esgotado ? estilo.esgotado : undefined}>
              {p.foto && <Foto src={p.foto} alt="" sizes="(min-width: 60rem) 8rem, 30vw" />}
              <a href={caminhoDoProduto(l.apelido, p)}>{p.nome}</a>
              <span>{p.esgotado ? "Esgotado" : <>{p.aPartirDe && <small>a partir de </small>}{emReais(p.preco)}</>}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export const ListaDeLojas = ({ lojas, noAlto = false }: { lojas: LojaNaLista[]; noAlto?: boolean }) => (
  <ul className={estilo.lista}>{lojas.map((l, i) => <Loja key={l.apelido} loja={l} primeira={noAlto && i === 0} />)}</ul>
);
