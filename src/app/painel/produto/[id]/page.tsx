import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { lojaDoDono } from "@/lojas/consultas";
import { emReais } from "@/lojas/dinheiro";
import { TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { arquivarProduto, marcarEsgotado } from "../../acoes";
import { BotaoAcao } from "../../formulario";
import { TrocarFoto } from "../../foto";
import { valorDigitavel } from "../../precos";
import { pessoaLogada } from "../../sessao";
import { Voltar } from "../../voltar";
import { EditarProduto } from "../formulario";

export const metadata: Metadata = { title: "Editar produto" };

export default async function PaginaProduto({ params, searchParams }: PageProps<"/painel/produto/[id]">) {
  const pessoa = await pessoaLogada();
  const { id } = await params;
  // Procura só dentro da loja da pessoa: produto de outra loja é igual a produto que não existe.
  const produto = (await lojaDoDono(pessoa.id))?.produtos.find((p) => p.id === id);
  if (!produto) notFound();

  if (produto.arquivadoEm) {
    return (
      <main>
        <Voltar />
        <h1>{produto.nome}</h1>
        {produto.foto && <div className="foto-parada"><Image src={produto.foto} alt="" fill loading="eager" sizes="10rem" /></div>}
        <p>Esse produto está arquivado e os clientes não veem. Para mudar alguma coisa nele, ponha ele de volta no cardápio primeiro.</p>
        <BotaoAcao acao={arquivarProduto} campos={{ produto: id, arquivado: "nao" }}>Pôr de volta no cardápio</BotaoAcao>
      </main>
    );
  }

  const linhas = produto.variacoes.length
    ? [{ id: "", nome: "Todas as opções", preco: "", tem: produto.disponivel && produto.variacoes.some((v) => v.disponivel) },
       ...produto.variacoes.map((v) => ({ id: v.id, nome: v.nome, preco: emReais(v.precoCentavos), tem: produto.disponivel && v.disponivel }))]
    : [{ id: "", nome: produto.nome, preco: emReais(produto.precoCentavos), tem: produto.disponivel }];

  return (
    <main>
      <Voltar />
      <h1>{produto.nome}</h1>
      {(await searchParams).foto === "falhou" && !produto.foto && (
        <p className="aviso" role="alert">O produto foi salvo, mas a foto não chegou. Escolha a foto de novo.</p>
      )}
      <TrocarFoto atual={produto.foto} formato="produto" nome="foto" destino={`para=produto&produto=${id}`} maximo={TAMANHO_MAXIMO_FOTO} />
      <EditarProduto
        produto={{
          id, nome: produto.nome, preco: valorDigitavel(produto.precoCentavos),
          opcoes: produto.variacoes.map((v) => ({ nome: v.nome, preco: valorDigitavel(v.precoCentavos) })),
          descricao: produto.descricao, ingredientes: produto.ingredientes, alergenicos: produto.alergenicos,
        }}
      />

      <h2>Acabou?</h2>
      <p className="apagado">O produto continua no cardápio, marcado como esgotado, até você dizer que voltou.</p>
      <ul className="linhas">
        {linhas.map((l) => (
          <li key={l.id}>
            <span>
              <strong>{l.nome}</strong><br />
              <span className="menor apagado">{[l.preco, l.tem ? "Disponível" : "Esgotado"].filter(Boolean).join(", ")}</span>
            </span>
            <BotaoAcao
              acao={marcarEsgotado} className="curto" descricao={`${l.tem ? "Acabou" : "Voltou"}: ${l.nome}`}
              campos={{ produto: id, opcao: l.id, esgotado: l.tem ? "sim" : "nao" }}
            >
              {l.tem ? "Acabou" : "Voltou"}
            </BotaoAcao>
          </li>
        ))}
      </ul>

      <h2>Arquivar</h2>
      <p className="apagado">O produto sai do cardápio e fica guardado no fim do painel. Dá para voltar quando quiser.</p>
      <BotaoAcao acao={arquivarProduto} campos={{ produto: id, arquivado: "sim" }} className="leve">Arquivar produto</BotaoAcao>
    </main>
  );
}
