import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lerProcura } from "@/app/buscar/procura";
import { banco, pool } from "@/banco";
import { lojas, produtos, user, variacoes } from "@/banco/tabelas";
import { buscarLojas, LIMITE_BUSCA } from "@/lojas/consultas";
import { atalhosDeComida, cidadesComLoja, lojasParaMostrar } from "@/lojas/inicio";

type Item = Partial<typeof produtos.$inferInsert> & { nome: string; opcoes?: [preco: number, disponivel?: boolean][] };

async function loja(dados: Partial<typeof lojas.$inferInsert> = {}, itens: Item[] = []) {
  const donoId = randomUUID();
  await banco.insert(user).values({ id: donoId, name: "Nome Secreto", email: `${donoId}@exemplo.com`, termosVersao: "x" });
  const [criada] = await banco.insert(lojas).values({
    donoId, apelido: `loja-${donoId.slice(0, 8)}`, nome: "Doces da Cida", cidade: "Contagem", uf: "MG", situacao: "publicada", ...dados,
  }).returning();
  for (const [ordem, { opcoes = [], ...item }] of itens.entries()) {
    const [produto] = await banco.insert(produtos).values({ lojaId: criada.id, precoCentavos: 800, ordem, ...item }).returning();
    for (const [precoCentavos, disponivel = true] of opcoes) await banco.insert(variacoes).values({ produtoId: produto.id, nome: "Opção", precoCentavos, disponivel });
  }
  return criada;
}

const demonstracao = (situacao: "publicada" | "rascunho") => banco.update(lojas).set({ situacao }).where(eq(lojas.demonstracao, true));

/** Só a demonstração no ar, para este arquivo e para o que vier depois dele. */
async function limpar() {
  await banco.delete(lojas).where(eq(lojas.demonstracao, false));
  await demonstracao("publicada");
}
beforeEach(limpar);
afterAll(async () => { await limpar(); await pool.end(); });

describe("lojas na lista", () => {
  it("fica vazia, sem erro, quando nenhuma loja está no ar", async () => {
    await demonstracao("rascunho");
    await loja({ situacao: "rascunho" }, [{ nome: "Bolo" }]);
    await loja({ situacao: "suspensa" }, [{ nome: "Bolo" }]);
    expect(await lojasParaMostrar()).toEqual({ lojas: [], haMais: false });
    expect(await atalhosDeComida()).toEqual([]);
    expect(await cidadesComLoja()).toEqual([]);
  });

  it("não leva para a tela nada além do que é público", async () => {
    const { donoId, id } = await loja({ whatsapp: "5531999998888" }, [{ nome: "Bolo" }]);
    const { lojas: [achada] } = await lojasParaMostrar({ texto: "cida" });
    expect(Object.keys(achada).sort()).toEqual([
      "aberta", "apelido", "bairro", "cidade", "demonstracao", "fazEntrega", "fazRetirada", "foto", "nome", "produtos", "taxaEntregaCentavos", "uf",
    ]);
    const texto = JSON.stringify(achada);
    for (const segredo of [donoId, id, "Nome Secreto", "@exemplo.com", "999998888"]) expect(texto).not.toContain(segredo);
  });

  it("ignora foto de fora do site", async () => {
    await loja({ fotoCapa: "https://exemplo.com/a.jpg", fotoPerfil: "/demonstracao/coxinha.jpg" }, [{ nome: "Bolo", foto: "javascript:alert(1)" }]);
    const { lojas: [achada] } = await lojasParaMostrar({ texto: "cida" });
    expect(achada.foto).toBe("/demonstracao/coxinha.jpg");
    expect(achada.produtos[0].foto).toBeNull();
  });

  it("mostra primeiro o que a pessoa procurou, mesmo esgotado e sem acento", async () => {
    await loja({}, [{ nome: "Bolo" }, { nome: "Torta" }, { nome: "Suco" }, { nome: "Pão de queijo", disponivel: false }]);
    const { lojas: [achada] } = await lojasParaMostrar({ texto: "pao" });
    expect(achada.produtos.map((p) => p.nome)).toEqual(["Pão de queijo", "Bolo", "Torta"]);
    expect(achada.produtos[0].esgotado).toBe(true);
  });

  it("usa o mesmo preço da página da loja e esconde produto arquivado", async () => {
    await loja({}, [{ nome: "Velho", arquivadoEm: new Date() }, { nome: "Bolo", precoCentavos: 500, opcoes: [[500, false], [900], [1200]] }]);
    const { lojas: [achada] } = await lojasParaMostrar({ texto: "cida" });
    expect(achada.produtos).toMatchObject([{ nome: "Bolo", preco: 900, aPartirDe: true, esgotado: false }]);
  });

  it("avisa quando há mais lojas do que cabem", async () => {
    for (let i = 0; i <= LIMITE_BUSCA; i++) await loja();
    const resposta = await lojasParaMostrar({ cidade: "contagem", uf: "MG" });
    expect(resposta.lojas).toHaveLength(LIMITE_BUSCA);
    expect(resposta.haMais).toBe(true);
  });
});

describe("atalhos de comida", () => {
  it("todo atalho mostrado acha pelo menos uma loja na busca", async () => {
    await loja({}, [{ nome: "AÇAÍ na tigela" }, { nome: "Pao de queijo" }, { nome: "Bolo de cenoura", foto: "/demonstracao/brigadeiro.jpg" }, { nome: "Sushi" }]);
    const atalhos = await atalhosDeComida();
    expect(atalhos).toEqual([
      { nome: "Bolo", foto: "/demonstracao/brigadeiro.jpg" }, { nome: "Pão de queijo", foto: null }, { nome: "Açaí", foto: null },
    ]);
    for (const { nome } of atalhos) expect((await buscarLojas({ texto: nome })).lojas.length).toBeGreaterThan(0);
  });

  it("a demonstração só conta enquanto não há loja de verdade, e o que acabou não vira atalho", async () => {
    expect((await atalhosDeComida()).map((a) => a.nome)).toEqual(["Pipoca", "Brigadeiro"]);
    await loja({}, [{ nome: "Bolo" }, { nome: "Churros", disponivel: false }]);
    expect((await atalhosDeComida()).map((a) => a.nome)).toEqual(["Bolo"]);
  });
});

it("junta a mesma cidade escrita de jeitos diferentes, sem misturar estados", async () => {
  await demonstracao("rascunho");
  for (const [cidade, uf] of [["São João", "MG"], ["Sao Joao", "MG"], ["São João", "PR"], ["Betim", "MG"]]) await loja({ cidade, uf });
  const cidades = await cidadesComLoja();
  expect(cidades).toHaveLength(3);
  expect(cidades[0]).toBe("Betim/MG");
});

describe("o que chega no endereço da busca", () => {
  const cidades = ["São Paulo/SP", "Contagem/MG"];

  it("lê a cidade junto ou separada do estado e mostra como a loja escreveu", () => {
    expect(lerProcura({ texto: " bolo ", cidade: "Contagem/MG" }, cidades)).toEqual({ texto: "bolo", cidade: "Contagem", uf: "MG", onde: "Contagem/MG" });
    expect(lerProcura({ cidade: "sao paulo", uf: "sp" }, cidades)).toMatchObject({ cidade: "sao paulo", uf: "SP", onde: "São Paulo/SP" });
  });

  it("entende a busca só por estado, pelo endereço ou pela lista", () => {
    const soMinas = { texto: undefined, cidade: undefined, uf: "MG", onde: "MG" };
    expect(lerProcura({ uf: "mg" }, cidades)).toEqual(soMinas);
    expect(lerProcura({ cidade: "MG" }, cidades)).toEqual(soMinas);
  });

  it("aguenta campo vazio, repetido, enorme e com caractere proibido", async () => {
    const vazio = { texto: undefined, cidade: undefined, uf: undefined, onde: undefined };
    expect(lerProcura({}, cidades)).toEqual(vazio);
    expect(lerProcura({ texto: ["a", "b"], cidade: "", uf: "XX" }, cidades)).toEqual(vazio);
    expect(lerProcura({ texto: "a".repeat(5000) }, cidades).texto).toHaveLength(80);
    const { texto, cidade, uf } = lerProcura({ texto: "bo\u0000lo", cidade: "' or 1=1 --\u0000/MG" }, cidades);
    expect(texto).toBe("bo lo");
    expect((await buscarLojas({ texto, cidade, uf })).lojas).toEqual([]);
  });
});
