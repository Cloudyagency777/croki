import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { lojaDoDono } from "@/lojas/consultas";
import { TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { pessoaLogada } from "../../sessao";
import { Voltar } from "../../voltar";
import { NovoProduto } from "../formulario";

export const metadata: Metadata = { title: "Adicionar produto" };

export default async function PaginaNovoProduto() {
  const pessoa = await pessoaLogada();
  if (!(await lojaDoDono(pessoa.id))) redirect("/painel");
  return (
    <main>
      <Voltar />
      <h1>Adicionar produto</h1>
      <NovoProduto maximoFoto={TAMANHO_MAXIMO_FOTO} />
    </main>
  );
}
