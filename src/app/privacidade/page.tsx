import type { Metadata } from "next";
import { VERSAO_TERMOS_POR_EXTENSO } from "@/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Privacidade() {
  return (
    <main>
      <h1>Política de Privacidade</h1>
      <p className="apagado">Versão de {VERSAO_TERMOS_POR_EXTENSO}</p>
      <p className="aviso">Rascunho. Falta a revisão por advogado e definir o canal de atendimento sobre dados antes da abertura ao público.</p>
      <h2>O que guardamos e para quê</h2>
      <p><strong>Nome, e-mail e senha</strong>, para você ter uma conta. A senha é guardada embaralhada: nem nós conseguimos ler.</p>
      <p><strong>Endereço de internet (IP) e navegador</strong> de cada acesso, para proteger a conta.</p>
      <p><strong>A versão dos termos que você aceitou e quando</strong>, para comprovar o aceite.</p>
      <p><strong>Quais IAs você autorizou e com qual permissão</strong>, para respeitar o que você escolheu.</p>
      <h2>O que não fazemos</h2>
      <p>Não vendemos seus dados, não usamos para anúncio e não guardamos número de cartão.</p>
      <h2>Quem mais recebe</h2>
      <p>Uma IA só recebe dados da sua conta se você autorizar. A partir daí, valem também as regras da empresa dona dessa IA. As empresas que hospedam o site e o banco de dados guardam os dados em nosso nome.</p>
      <h2>Por quanto tempo</h2>
      <p>Enquanto sua conta existir. Ao excluir a conta no painel, esses dados saem do banco na hora. Cópias de segurança podem levar alguns dias para sumir.</p>
      <h2>Seus direitos</h2>
      <p>Pela LGPD, você pode ver, corrigir, levar e apagar seus dados. Hoje dá para apagar sozinho pelo painel. Os outros pedidos dependem do canal de atendimento, que ainda vamos publicar aqui.</p>
    </main>
  );
}
