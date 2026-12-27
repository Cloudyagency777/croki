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
      <p>Uma vitrine para quem vende por conta própria. Está em construção: hoje dá para criar a conta, montar e publicar a loja e conectar uma IA. Ainda não há venda, pagamento nem cobrança pelo Croki.</p>
      <h2>Quem pode usar</h2>
      <p>Pessoas com 18 anos ou mais, com dados verdadeiros. Você é responsável por guardar sua senha.</p>
      <h2>O que você publica</h2>
      <p>Quem publica responde pelo que está na loja. Ao publicar, você garante que:</p>
      <ul>
        <li>nomes, descrições e preços são verdadeiros;</li>
        <li>ingredientes e alergênicos estão corretos. Se você não souber, deixe em branco: a loja mostra “não informado”;</li>
        <li>você fez as fotos ou tem direito de usá-las, e elas mostram o que você vende;</li>
        <li>o que você vende é permitido por lei.</li>
      </ul>
      <p>O conteúdo continua sendo seu. Você só permite que o Croki guarde, ajuste o tamanho das fotos e mostre a loja enquanto ela estiver publicada.</p>
      <h2>Loja publicada é pública</h2>
      <p>Qualquer pessoa pode ver, e qualquer IA pode ler para responder a quem procura. Não escreva nada que você não queira que todos vejam, como seu endereço de casa. Você pode tirar a loja do ar quando quiser, mas quem já viu pode ter guardado uma cópia.</p>
      <h2>IAs conectadas</h2>
      <p>Você escolhe se a IA só vê ou também muda sua loja. O que ela fizer com a sua autorização vale como feito por você, então confira o que foi publicado. A conexão continua até você tirar o acesso no painel ou a IA ficar um ano sem usar.</p>
      <h2>Quando o Croki pode suspender</h2>
      <p>Podemos tirar do ar uma loja, ou suspender uma conta, usada para golpe, atividade ilegal, informação falsa, risco à saúde ou conteúdo de outra pessoa sem permissão.</p>
      <h2>Quando as vendas começarem</h2>
      <p>Quem vende é a loja, que responde pelo produto, pela entrega, pelos impostos e pelo reembolso. Isso não tira nenhum direito que a lei dá ao consumidor. As regras de venda e o preço da mensalidade serão publicados aqui, e pediremos um novo aceite antes de qualquer cobrança.</p>
      <h2>Mudanças nestes termos</h2>
      <p>Quando o texto mudar, a versão muda e o painel mostra o que mudou. Sem aceitar a versão nova, você continua usando a conta, mas não consegue publicar a loja.</p>
      <h2>Sair</h2>
      <p>Você pode excluir sua conta a qualquer momento, no painel, sem custo. A loja, os produtos e as fotos são apagados junto.</p>
      <h2>Lei</h2>
      <p>Valem as leis brasileiras, incluindo o Código de Defesa do Consumidor e a LGPD.</p>
      <p className="apagado">Croki, Belo Horizonte/MG.</p>
    </main>
  );
}
