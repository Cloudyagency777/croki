import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { banco, pool } from "@/banco";
import { lojas, produtos, user, variacoes } from "@/banco/tabelas";
import { ErroParaPessoa } from "@/erros";
import { VERSAO_TERMOS } from "@/legal";
import { lojaDoDono, verCardapio } from "@/lojas/consultas";
import { entradaCriarLoja, entradaCriarProduto, entradaEditarLoja, entradaEditarProduto, MAXIMO_PRODUTOS } from "@/lojas/entradas";
import {
  abrirOuFechar, apelidoReservado, arquivarProduto, criarLoja, criarProduto, editarLoja, editarProduto, marcarEsgotado, mudarPreco,
  publicarLoja, tirarDoAr,
} from "@/lojas/mudancas";

const NAO_ACHEI = "Não achei esse produto na sua loja.";
const SEM_LOJA = "Você ainda não tem loja. Crie a loja primeiro.";
const NOME_REPETIDO = "Sua loja já tem outro produto com esse nome.";

async function novoDono(termosVersao = VERSAO_TERMOS) {
  const id = randomUUID();
  await banco.insert(user).values({ id, name: "Teste", email: `${id}@exemplo.com`, termosVersao });
  return id;
}

// Passa pelo mesmo formato que a tela e as ferramentas usam.
const loja = (dono: string, dados: object = {}) =>
  criarLoja(dono, entradaCriarLoja.parse({ nome: `Loja ${randomUUID().slice(0, 8)}`, cidade: "Belo Horizonte", uf: "mg", ...dados }));
const produto = (dono: string, dados: object = {}) =>
  criarProduto(dono, entradaCriarProduto.parse({ nome: "Pipoca", ...("opcoes" in dados ? {} : { preco_centavos: 800 }), ...dados }));
const editar = (dono: string, id: string, dados: object) => editarProduto(dono, id, entradaEditarProduto.parse(dados));

const PEQUENA = { nome: "Pequena", preco_centavos: 800 };
const GRANDE = { nome: "Grande", preco_centavos: 1200 };

/** Confere que a pessoa recebe um texto feito para ela, e qual. */
async function recusa(acao: Promise<unknown>, texto: string | RegExp) {
  const erro = await acao.then(() => null, (e) => e);
  expect(erro).toBeInstanceOf(ErroParaPessoa);
  if (typeof texto === "string") expect(erro.message).toBe(texto);
  else expect(erro.message).toMatch(texto);
}

let dono: string;
beforeEach(async () => { dono = await novoDono(); });
afterAll(() => pool.end());

describe("criar loja", () => {
  it("nasce em rascunho, fechada, com retirada e sem entrega", async () => {
    const l = await loja(dono, { nome: "Pipoca da Conceição!", descricao: " " });
    expect(l).toMatchObject({
      donoId: dono, apelido: "pipoca-da-conceicao", situacao: "rascunho", aberta: false, demonstracao: false,
      fazRetirada: true, fazEntrega: false, taxaEntregaCentavos: 0, descricao: null, uf: "MG", produtos: [],
    });
  });

  it("gera link válido para qualquer nome, com número quando já está em uso", async () => {
    const apelidoDe = async (nome: string) => (await loja(await novoDono(), { nome })).apelido;
    expect(await apelidoDe("Doces & Cia")).toBe("doces-cia");
    expect(await apelidoDe("Doces, Cia")).toBe("doces-cia-2");
    expect(await apelidoDe("Painel")).toBe("painel-2");
    expect(await apelidoDe("Zé")).toBe("loja-ze");
    expect(await apelidoDe("★★")).toBe("loja-2");
    const longo = `${"a".repeat(37)} bolos e doces`;
    expect(await apelidoDe(longo)).toBe(`${"a".repeat(37)}-bo`);
    expect(await apelidoDe(longo)).toBe(`${"a".repeat(37)}-2`);
  });

  it("respeita o link escolhido e recusa o que está em uso ou é do site", async () => {
    expect((await loja(dono, { apelido: "Bolos-Da-Rita" })).apelido).toBe("bolos-da-rita");
    const outra = await novoDono();
    await recusa(loja(outra, { apelido: "bolos-da-rita" }), "Esse final de link já está em uso. Escolha outro.");
    for (const apelido of ["painel", "criar-conta", "marca", "suporte"]) await recusa(loja(outra, { apelido }), /reservado/);
    expect(await lojaDoDono(outra)).toBeUndefined();
  });

  it("todo caminho do site na raiz está reservado", () => {
    const pastas = ["src/app", "public"].flatMap((raiz) => readdirSync(raiz, { withFileTypes: true }))
      .filter((p) => p.isDirectory() && !/^_|[[.(]/.test(p.name)).map((p) => p.name);
    expect(pastas).toContain("painel");
    expect(pastas.filter((nome) => !apelidoReservado(nome))).toEqual([]);
  });

  it("só aceita uma loja por conta, mesmo repetindo o mesmo link", async () => {
    await loja(dono, { apelido: "repetida" });
    await recusa(loja(dono), /Você já tem uma loja/);
    await recusa(loja(dono, { apelido: "repetida" }), /Você já tem uma loja/);
  });

  it("aguenta criações ao mesmo tempo", async () => {
    const mesmaPessoa = await Promise.allSettled(Array.from({ length: 4 }, () => loja(dono, { nome: "Correria" })));
    expect(mesmaPessoa.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of mesmaPessoa) if (r.status === "rejected") expect(r.reason.message).toMatch(/Você já tem uma loja/);

    const donos = await Promise.all(Array.from({ length: 4 }, () => novoDono()));
    const mesmoNome = await Promise.all(donos.map((d) => loja(d, { nome: "Mesmo Nome" })));
    expect(mesmoNome.map((l) => l.apelido).sort()).toEqual(["mesmo-nome", "mesmo-nome-2", "mesmo-nome-3", "mesmo-nome-4"]);
  });

  it("taxa só com entrega", async () => {
    await recusa(loja(dono, { taxa_entrega_centavos: 500 }), /só vale para loja que entrega/);
    expect(await loja(dono, { entrega: true, taxa_entrega_centavos: 500 })).toMatchObject({ fazEntrega: true, taxaEntregaCentavos: 500 });
  });
});

describe("editar, abrir e publicar loja", () => {
  it("pede para criar a loja primeiro", async () => {
    const acoes = [
      editarLoja(dono, { nome: "Nova" }), abrirOuFechar(dono, true), publicarLoja(dono), tirarDoAr(dono), produto(dono),
      editar(dono, randomUUID(), { nome: "X" }), mudarPreco(dono, randomUUID(), 900),
      marcarEsgotado(dono, randomUUID(), true), arquivarProduto(dono, randomUUID(), true),
    ];
    await Promise.all(acoes.map((acao) => recusa(acao, SEM_LOJA)));
  });

  it("muda só o que veio, e vazio apaga", async () => {
    const antes = await loja(dono, { descricao: "Feita na hora", bairro: "Centro", entrega: true, taxa_entrega_centavos: 500 });
    const depois = await editarLoja(dono, entradaEditarLoja.parse({ nome: "Outro Nome", bairro: "" }));
    expect(depois).toMatchObject({
      nome: "Outro Nome", bairro: null, descricao: "Feita na hora", apelido: antes.apelido, fazEntrega: true, taxaEntregaCentavos: 500,
    });
    await recusa(editarLoja(dono, {}), "Diga o que você quer mudar.");
    await recusa(editarLoja(dono, { nome: undefined }), "Diga o que você quer mudar.");
  });

  it("não aceita taxa sem entrega", async () => {
    await loja(dono);
    await recusa(editarLoja(dono, { taxa_entrega_centavos: 500 }), /só vale para loja que entrega/);
    await recusa(editarLoja(dono, { entrega: false, taxa_entrega_centavos: 500 }), /só vale para loja que entrega/);
    expect((await editarLoja(dono, { entrega: true, taxa_entrega_centavos: 500 })).taxaEntregaCentavos).toBe(500);
    expect((await editarLoja(dono, { taxa_entrega_centavos: 300 })).taxaEntregaCentavos).toBe(300);
  });

  it("lista tudo o que falta para publicar", async () => {
    const antigo = await novoDono("2020-01-01");
    await loja(antigo, { retirada: false });
    await recusa(publicarLoja(antigo), /pelo menos um produto.*retirada, entrega.*Termos atuais/);
    expect((await lojaDoDono(antigo))?.situacao).toBe("rascunho");
  });

  it("não publica sem os Termos atuais, mesmo com o resto pronto", async () => {
    const antigo = await novoDono("2020-01-01");
    await loja(antigo);
    await produto(antigo);
    await recusa(publicarLoja(antigo), /^Ainda não dá para publicar a loja\. O que falta resolver: Aceitar os Termos atuais/);
    expect((await lojaDoDono(antigo))?.situacao).toBe("rascunho");
    await banco.update(user).set({ termosVersao: VERSAO_TERMOS }).where(eq(user.id, antigo));
    expect((await publicarLoja(antigo)).situacao).toBe("publicada");
  });

  it("produto arquivado não conta para publicar", async () => {
    await loja(dono);
    await arquivarProduto(dono, (await produto(dono)).id, true);
    await recusa(publicarLoja(dono), /pelo menos um produto/);
  });

  it("publica, aceita repetir, abre, fecha e tira do ar", async () => {
    const { apelido } = await loja(dono);
    await produto(dono);
    expect((await abrirOuFechar(dono, true)).aberta).toBe(true);
    expect(await verCardapio(apelido)).toBeUndefined();
    expect((await publicarLoja(dono)).situacao).toBe("publicada");
    expect((await publicarLoja(dono)).situacao).toBe("publicada");
    expect((await verCardapio(apelido))?.produtos).toHaveLength(1);
    await recusa(editarLoja(dono, { retirada: false }), /precisa ter retirada, entrega ou as duas/);
    expect((await abrirOuFechar(dono, false)).aberta).toBe(false);
    expect((await tirarDoAr(dono)).situacao).toBe("rascunho");
    expect(await verCardapio(apelido)).toBeUndefined();
  });

  it("loja suspensa não abre, não publica e não sai da suspensão", async () => {
    await loja(dono);
    await produto(dono);
    await banco.update(lojas).set({ situacao: "suspensa", aberta: true }).where(eq(lojas.donoId, dono));
    await recusa(abrirOuFechar(dono, true), /suspensa/);
    await recusa(publicarLoja(dono), /suspensa/);
    expect((await tirarDoAr(dono)).situacao).toBe("suspensa");
    expect(await abrirOuFechar(dono, false)).toMatchObject({ aberta: false, situacao: "suspensa" });
  });
});

describe("criar produto", () => {
  beforeEach(async () => { await loja(dono); });

  it("com preço único, na ordem em que foi criado", async () => {
    const a = await produto(dono, { nome: "Doce", ingredientes: "Milho e açúcar", alergenicos: "" });
    const b = await produto(dono, { nome: "Salgada" });
    expect(a).toMatchObject({ precoCentavos: 800, disponivel: true, ingredientes: "Milho e açúcar", alergenicos: null, variacoes: [] });
    expect(b.ordem).toBe(a.ordem + 1);
    expect((await lojaDoDono(dono))?.produtos).toEqual([a, b]);
  });

  it("com opções, o preço do produto é o menor delas", async () => {
    const p = await produto(dono, { opcoes: [GRANDE, PEQUENA] });
    expect(p.precoCentavos).toBe(800);
    expect(p.variacoes.map((v) => [v.nome, v.precoCentavos, v.disponivel])).toEqual([["Grande", 1200, true], ["Pequena", 800, true]]);
  });

  it("recusa preço e opções juntos, nenhum dos dois e opção repetida", async () => {
    await recusa(produto(dono, { preco_centavos: 800, opcoes: [PEQUENA] }), /Os dois juntos não dá/);
    await recusa(produto(dono, { opcoes: [] }), /Falta o preço/);
    await recusa(produto(dono, { preco_centavos: undefined }), /Falta o preço/);
    await recusa(produto(dono, { opcoes: [PEQUENA, { ...GRANDE, nome: "PEQUENA" }] }), /"PEQUENA" está repetida/);
    expect((await lojaDoDono(dono))?.produtos).toEqual([]);
  });

  it("nome repetido é erro, mesmo em maiúscula ou ao mesmo tempo", async () => {
    await produto(dono, { nome: "Pão de mel" });
    await recusa(produto(dono, { nome: "PÃO DE MEL" }), NOME_REPETIDO);
    const juntos = await Promise.allSettled(Array.from({ length: 4 }, () => produto(dono, { nome: "Brigadeiro", opcoes: [PEQUENA, GRANDE] })));
    expect(juntos.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of juntos) if (r.status === "rejected") expect(r.reason.message).toBe(NOME_REPETIDO);
    expect((await lojaDoDono(dono))?.produtos.map((p) => p.variacoes.length)).toEqual([0, 2]);
    // Em outra loja o mesmo nome pode.
    const outra = await novoDono();
    await loja(outra);
    expect((await produto(outra, { nome: "Pão de mel" })).nome).toBe("Pão de mel");
  });

  it("produtos diferentes ao mesmo tempo ganham ordens diferentes", async () => {
    const criados = await Promise.all(["A", "B", "C", "D", "E", "F"].map((nome) => produto(dono, { nome })));
    expect(new Set(criados.map((p) => p.ordem)).size).toBe(6);
  });

  it("para no limite, sem contar arquivados e sem furar com chamadas juntas", async () => {
    const { id } = (await lojaDoDono(dono))!;
    const arquivado = await produto(dono, { nome: "Arquivado" });
    await arquivarProduto(dono, arquivado.id, true);
    await banco.insert(produtos).values(Array.from({ length: MAXIMO_PRODUTOS - 1 }, (_, i) => ({ lojaId: id, nome: `P${i}`, precoCentavos: 100 })));
    const juntos = await Promise.allSettled([produto(dono, { nome: "X" }), produto(dono, { nome: "Y" })]);
    expect(juntos.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await recusa(produto(dono, { nome: "Z" }), /já tem 200 produtos/);
    await recusa(arquivarProduto(dono, arquivado.id, false), /já tem 200 produtos/);
  });
});

describe("mudar produto", () => {
  beforeEach(async () => { await loja(dono); });

  it("edita só o que veio, e vazio apaga", async () => {
    const p = await produto(dono, { descricao: "Rosa", alergenicos: "Contém leite" });
    expect(await editar(dono, p.id, { nome: "Pipoca doce", descricao: "" }))
      .toMatchObject({ id: p.id, nome: "Pipoca doce", descricao: null, alergenicos: "Contém leite", precoCentavos: 800 });
    await recusa(editar(dono, p.id, {}), "Diga o que você quer mudar.");
    await produto(dono, { nome: "Salgada" });
    await recusa(editar(dono, p.id, { nome: "salgada" }), NOME_REPETIDO);
  });

  it("troca as opções mantendo id e esgotado das que ficaram", async () => {
    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    const [pequena, grande] = p.variacoes;
    await marcarEsgotado(dono, p.id, true, grande.id);
    const mudado = await editar(dono, p.id, {
      opcoes: [{ nome: "Balde", preco_centavos: 2000 }, { nome: "GRANDE", preco_centavos: 1500 }],
    });
    expect(mudado.precoCentavos).toBe(1500);
    expect(mudado.variacoes.map((v) => [v.nome, v.precoCentavos, v.disponivel])).toEqual([["Balde", 2000, true], ["GRANDE", 1500, false]]);
    expect(mudado.variacoes[1].id).toBe(grande.id);
    expect(await banco.select().from(variacoes).where(eq(variacoes.id, pequena.id))).toEqual([]);
    await recusa(editar(dono, p.id, { opcoes: [PEQUENA, { ...PEQUENA, nome: "pequena" }] }), /está repetida/);
  });

  it("se o nome novo não puder, as opções também não mudam", async () => {
    await produto(dono, { nome: "Salgada" });
    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    await recusa(editar(dono, p.id, { nome: "Salgada", opcoes: [] }), NOME_REPETIDO);
    expect((await lojaDoDono(dono))!.produtos[1]).toEqual(p);
  });

  it("lista vazia tira as opções e fica com o menor preço", async () => {
    const p = await produto(dono, { opcoes: [GRANDE, PEQUENA] });
    expect(await editar(dono, p.id, { opcoes: [] })).toMatchObject({ precoCentavos: 800, variacoes: [] });
    expect(await editar(dono, p.id, { opcoes: [] })).toMatchObject({ precoCentavos: 800, variacoes: [] });
  });

  it("troca de opções ao mesmo tempo não mistura as listas", async () => {
    const p = await produto(dono);
    await Promise.all([[PEQUENA, GRANDE], [GRANDE, PEQUENA], [PEQUENA, GRANDE]].map((opcoes) => editar(dono, p.id, { opcoes })));
    const [{ variacoes: opcoes }] = (await lojaDoDono(dono))!.produtos;
    expect(opcoes.map((v) => v.nome).sort()).toEqual(["Grande", "Pequena"]);
  });

  it("muda o preço do produto ou de uma opção", async () => {
    const simples = await produto(dono, { nome: "Coxinha" });
    expect((await mudarPreco(dono, simples.id, 950)).precoCentavos).toBe(950);
    await recusa(mudarPreco(dono, simples.id, 950, randomUUID()), /não tem opções/);

    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    await recusa(mudarPreco(dono, p.id, 900), /Diga qual mudar: "Pequena", "Grande"/);
    const mudado = await mudarPreco(dono, p.id, 1500, p.variacoes[0].id);
    expect(mudado.precoCentavos).toBe(1200);
    expect(mudado.variacoes.map((v) => v.precoCentavos)).toEqual([1500, 1200]);
  });

  it("preços mudados ao mesmo tempo deixam o menor preço certo", async () => {
    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    await Promise.all([mudarPreco(dono, p.id, 3000, p.variacoes[0].id), mudarPreco(dono, p.id, 2500, p.variacoes[1].id)]);
    expect((await lojaDoDono(dono))!.produtos[0].precoCentavos).toBe(2500);
  });

  it("opção de outro produto responde igual a opção que não existe", async () => {
    const p = await produto(dono, { opcoes: [PEQUENA] });
    const outro = await produto(dono, { nome: "Outro", opcoes: [GRANDE] });
    for (const opcaoId of [outro.variacoes[0].id, randomUUID(), "qualquer coisa"]) {
      const texto = 'Não achei essa opção nesse produto. As opções são: "Pequena".';
      await recusa(mudarPreco(dono, p.id, 900, opcaoId), texto);
      await recusa(marcarEsgotado(dono, p.id, true, opcaoId), texto);
    }
    expect((await lojaDoDono(dono))!.produtos).toEqual([p, outro]);
  });

  it("marca esgotado o produto todo ou uma opção", async () => {
    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    const [pequena, grande] = p.variacoes;
    const situacao = (x: typeof p) => [x.disponivel, ...x.variacoes.map((v) => v.disponivel)];
    expect(situacao(await marcarEsgotado(dono, p.id, true, grande.id))).toEqual([true, true, false]);
    expect(situacao(await marcarEsgotado(dono, p.id, true))).toEqual([false, true, false]);
    expect(situacao(await marcarEsgotado(dono, p.id, false))).toEqual([true, true, false]);
    // Produto todo esgotado: volta só a opção pedida.
    await marcarEsgotado(dono, p.id, true);
    expect(situacao(await marcarEsgotado(dono, p.id, false, grande.id))).toEqual([true, false, true]);
    // Todas as opções esgotadas: voltar o produto volta todas.
    await marcarEsgotado(dono, p.id, true, grande.id);
    expect(situacao(await marcarEsgotado(dono, p.id, false))).toEqual([true, true, true]);

    const simples = await produto(dono, { nome: "Simples" });
    expect((await marcarEsgotado(dono, simples.id, true)).disponivel).toBe(false);
    expect((await marcarEsgotado(dono, simples.id, false)).disponivel).toBe(true);
    await recusa(marcarEsgotado(dono, simples.id, true, pequena.id), /não tem opções/);
  });

  it("arquiva, bloqueia mudanças e volta", async () => {
    const p = await produto(dono, { opcoes: [PEQUENA, GRANDE] });
    const arquivado = await arquivarProduto(dono, p.id, true);
    expect(arquivado.arquivadoEm).toBeInstanceOf(Date);
    expect((await arquivarProduto(dono, p.id, true)).arquivadoEm).toEqual(arquivado.arquivadoEm);
    const bloqueadas = [
      () => editar(dono, p.id, { nome: "X" }), () => mudarPreco(dono, p.id, 900, p.variacoes[0].id), () => marcarEsgotado(dono, p.id, true),
    ];
    for (const acao of bloqueadas) await recusa(acao(), "Esse produto está arquivado. Tire do arquivo antes de mudar.");
    const novo = await produto(dono);
    await recusa(arquivarProduto(dono, p.id, false), NOME_REPETIDO);
    await editar(dono, novo.id, { nome: "Outra pipoca" });
    expect(await arquivarProduto(dono, p.id, false)).toMatchObject({ arquivadoEm: null, variacoes: p.variacoes });
    expect((await arquivarProduto(dono, p.id, false)).arquivadoEm).toBeNull();
  });
});

it("produto de outra pessoa responde igual a produto que não existe, e nada muda", async () => {
  const outra = await novoDono();
  await loja(dono);
  await loja(outra);
  const alheio = await produto(outra, { opcoes: [PEQUENA, GRANDE] });
  const antes = await lojaDoDono(outra);
  const opcaoId = alheio.variacoes[0].id;
  for (const id of [alheio.id, randomUUID(), "não é um id"]) {
    const acoes = [
      () => editar(dono, id, { nome: "Tomado" }), () => editar(dono, id, { opcoes: [] }),
      () => mudarPreco(dono, id, 100), () => mudarPreco(dono, id, 100, opcaoId),
      () => marcarEsgotado(dono, id, true), () => marcarEsgotado(dono, id, true, opcaoId),
      () => arquivarProduto(dono, id, true), () => arquivarProduto(dono, id, false),
    ];
    for (const acao of acoes) await recusa(acao(), NAO_ACHEI);
  }
  expect(await lojaDoDono(outra)).toEqual(antes);
});
