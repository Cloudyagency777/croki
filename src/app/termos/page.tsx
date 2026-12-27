import type { Metadata } from "next";
import { VERSAO_TERMOS_POR_EXTENSO } from "@/legal";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function Termos() {
  return (
    <main>
      <h1>Termos de Uso</h1>
      <p className="apagado">Versão de {VERSAO_TERMOS_POR_EXTENSO}</p>
      <p className="aviso">Rascunho. Este texto ainda vai ser revisado por advogado antes da abertura ao público.</p>
      <h2>O que é o Croki</h2>
      <p>Uma vitrine para quem vende por conta própria. Está em construção: hoje só é possível criar a conta e conectar uma IA. Ainda não há loja, venda nem cobrança.</p>
      <h2>Quem pode usar</h2>
      <p>Pessoas com 18 anos ou mais, com dados verdadeiros. Você é responsável por guardar sua senha.</p>
      <h2>IAs conectadas</h2>
      <p>Você escolhe se a IA só vê ou também muda sua loja. O que ela fizer com a sua autorização vale como feito por você. Você pode tirar o acesso quando quiser, no painel.</p>
      <h2>Quando as vendas começarem</h2>
      <p>Quem vende é a loja, que responde pelo produto, pela entrega, pelos impostos e pelo reembolso. Isso não tira nenhum direito que a lei dá ao consumidor. As regras de venda e o preço da mensalidade serão publicados aqui, e pediremos um novo aceite antes de qualquer cobrança.</p>
      <h2>Sair</h2>
      <p>Você pode excluir sua conta a qualquer momento, no painel, sem custo. Podemos suspender contas usadas para golpe ou atividade ilegal.</p>
      <h2>Lei</h2>
      <p>Valem as leis brasileiras, incluindo o Código de Defesa do Consumidor e a LGPD.</p>
    </main>
  );
}
