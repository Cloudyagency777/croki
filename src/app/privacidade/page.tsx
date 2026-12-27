import type { Metadata } from "next";
import { VERSAO_TERMOS_POR_EXTENSO } from "@/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Privacidade() {
  return (
    <main>
      <h1>Política de Privacidade</h1>
      <p className="apagado">Versão de {VERSAO_TERMOS_POR_EXTENSO}</p>
      <p className="aviso">Rascunho. Falta a revisão por advogado e definir o canal de atendimento sobre dados antes da abertura ao público.</p>
      <h2>O que guardamos da sua conta e para quê</h2>
      <p><strong>Nome, e-mail e senha</strong>, para você ter uma conta. A senha é guardada embaralhada: nem nós conseguimos ler.</p>
      <p><strong>Endereço de internet (IP) e navegador</strong> de cada acesso, para proteger a conta.</p>
      <p><strong>A versão dos termos que você aceitou e quando</strong>, para comprovar o aceite.</p>
      <p><strong>Quais IAs você autorizou e com qual permissão</strong>, para respeitar o que você escolheu.</p>
      <h2>O que guardamos da sua loja</h2>
      <p><strong>Nome da loja, descrição, cidade, estado e bairro</strong>, se está aberta, se há retirada ou entrega e a taxa de entrega.</p>
      <p><strong>WhatsApp da loja</strong>, só se você quiser informar, para o cliente chamar você.</p>
      <p><strong>Produtos</strong>: nome, descrição, preço, opções, ingredientes, alergênicos e se está esgotado.</p>
      <p><strong>Fotos.</strong> Antes de guardar, reduzimos o tamanho e tiramos a localização e os dados do aparelho que vêm escondidos no arquivo. A foto original não fica guardada.</p>
      <h2>O que fica público</h2>
      <p>Enquanto a loja está em rascunho, só você e as IAs que você autorizou veem os dados dela. Depois de publicada, tudo o que está em “O que guardamos da sua loja” pode ser visto por qualquer pessoa e lido por qualquer IA, menos os produtos que você arquivar. Isso inclui o número de WhatsApp, se você informou. Apagar o número no painel tira ele da página na hora. Seu nome, seu e-mail e os outros dados da conta não aparecem na loja.</p>
      <p>Cada foto tem um endereço próprio. Quem tiver esse endereço consegue abrir a foto, mesmo com a loja em rascunho.</p>
      <h2>O que não fazemos</h2>
      <p>Não vendemos seus dados, não usamos para anúncio e não guardamos número de cartão.</p>
      <h2>Quem mais recebe</h2>
      <p>Quem toca em “Chamar no WhatsApp” sai do Croki. A conversa fica entre a pessoa, a loja e o WhatsApp, e nós não vemos.</p>
      <p>Uma IA só recebe o que não é público se você autorizar. A partir daí, valem também as regras da empresa dona dessa IA. As empresas que hospedam o site e o banco de dados guardam os dados em nosso nome.</p>
      <h2>Por quanto tempo</h2>
      <p>Enquanto sua conta existir. Ao excluir a conta no painel, a conta, a loja, os produtos e as fotos saem do banco na hora, e as IAs perdem o acesso.</p>
      <p>Uma cópia da foto pode continuar guardada por até 7 dias no aparelho de quem já viu e em sistemas que aceleram a internet. Cópias de segurança do banco também podem levar alguns dias para sumir. Não temos como apagar o que outra pessoa ou IA copiou da loja publicada.</p>
      <h2>Seus direitos</h2>
      <p>Pela LGPD, você pode ver, corrigir, levar e apagar seus dados. Hoje você já consegue ver e corrigir os dados da loja e apagar a conta sozinho. Os outros pedidos dependem do canal de atendimento, que ainda vamos publicar aqui.</p>
      <p className="apagado">Croki, Belo Horizonte/MG.</p>
    </main>
  );
}
