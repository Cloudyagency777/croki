import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { lojaDoDono } from "@/lojas/consultas";
import { UFS } from "@/lojas/entradas";
import { TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { whatsappPorExtenso } from "@/lojas/whatsapp";
import { TrocarFoto } from "../foto";
import { valorDigitavel } from "../precos";
import { pessoaLogada } from "../sessao";
import { Voltar } from "../voltar";
import { EditarLoja } from "./formulario";

export const metadata: Metadata = { title: "Editar loja" };

export default async function PaginaEditarLoja() {
  const pessoa = await pessoaLogada();
  const loja = await lojaDoDono(pessoa.id);
  if (!loja) redirect("/painel");
  return (
    <main>
      <Voltar />
      <h1>Editar loja</h1>
      <TrocarFoto atual={loja.fotoCapa} formato="capa" nome="foto de capa" destino="para=capa" maximo={TAMANHO_MAXIMO_FOTO} />
      <TrocarFoto atual={loja.fotoPerfil} formato="perfil" nome="foto de perfil" destino="para=perfil" maximo={TAMANHO_MAXIMO_FOTO} />
      <EditarLoja
        ufs={UFS}
        loja={{
          nome: loja.nome, descricao: loja.descricao, cidade: loja.cidade, uf: loja.uf, bairro: loja.bairro,
          whatsapp: loja.whatsapp && whatsappPorExtenso(loja.whatsapp),
          retirada: loja.fazRetirada, entrega: loja.fazEntrega,
          taxa: loja.taxaEntregaCentavos ? valorDigitavel(loja.taxaEntregaCentavos) : "",
        }}
      />
    </main>
  );
}
