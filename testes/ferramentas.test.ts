import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GET as descricaoDoRecurso } from "@/app/.well-known/oauth-protected-resource/[[...caminho]]/route";
import { POST as cliente } from "@/app/mcp/route";
import { POST as loja } from "@/app/mcp/loja/route";
import { banco, pool } from "@/banco";
import { lojas, produtos } from "@/banco/tabelas";
import { ferramentasCliente } from "@/ferramentas/cliente";
import { ferramenta } from "@/ferramentas/definir";
import { ferramentasLoja } from "@/ferramentas/loja";
import { conector } from "@/ferramentas/mcp";
import { TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { DESCRICAO_RECURSO_LOJA } from "@/login/acesso-ia";
import { RECURSO_LOJA } from "@/login";
import { desconectarIA } from "@/login/ias-conectadas";
import { CONTINUAR, ESCREVER, LER } from "@/login/permissoes";
import { conectar, criarConta, trocar } from "./ajudantes";

const RAIZ = "http://localhost:3000";
const DEMO = "pipoca-demonstracao";

/** Conecta com o cliente oficial do MCP, chamando as rotas direto, sem subir o site. */
async function abrir(caminho: string, rota: (p: Request) => Promise<Response>, modo: "legacy" | "auto", token?: string) {
  const c = new Client({ name: "teste", version: "1" }, { versionNegotiation: { mode: modo } });
  await c.connect(new StreamableHTTPClientTransport(new URL(RAIZ + caminho), {
    fetch: async (url, opcoes) => {
      const pedido = new Request(url, opcoes);
      return pedido.method === "POST" ? rota(pedido) : new Response(null, { status: 405 });
    },
    requestInit: token ? { headers: { authorization: `Bearer ${token}` } } : undefined,
  }));
  return c;
}

const chamar = async (c: Client, name: string, args: object = {}) => {
  const r = await c.callTool({ name, arguments: args as Record<string, unknown> });
  return { erro: r.isError === true, dados: r.structuredContent as any, texto: (r.content as any)[0]?.text as string };
};

const pedido = (caminho: string, token?: string, params?: object) =>
  new Request(RAIZ + caminho, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: params ? "tools/call" : "tools/list", params }),
  });

const TODAS = `${CONTINUAR} ${LER} ${ESCREVER}`;
// offline_access quem oferece é o servidor de login (SEP-2207).
const ANUNCIADAS = "loja:ler loja:escrever";
const acessoDe = async (dono: { cookie: string }, permissoes = TODAS) => {
  const { ia, campos } = await conectar(dono.cookie, permissoes);
  return { ia, token: (await (await trocar(campos)).json()).access_token as string };
};
/** O conector da vendedora, já com o acesso da pessoa. */
const abrirLoja = async (dono: { cookie: string }, modo: "legacy" | "auto" = "auto") =>
  abrir("/mcp/loja", loja, modo, (await acessoDe(dono)).token);

const foto = async () => (await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c33" } }).jpeg().toBuffer()).toString("base64");

async function novaLoja(donoId: string, dados: Partial<typeof lojas.$inferInsert> & { apelido: string }) {
  const [l] = await banco.insert(lojas).values({ donoId, nome: "Doces", cidade: "São Paulo", uf: "SP", ...dados }).returning();
  return l;
}

let donoA: Awaited<ReturnType<typeof criarConta>>;
let donoB: Awaited<ReturnType<typeof criarConta>>;

beforeAll(async () => {
  // Sobras de outros arquivos de teste mudariam o resultado das buscas.
  await banco.delete(lojas).where(eq(lojas.demonstracao, false));
  const [a, b, c] = await Promise.all([criarConta(), criarConta(), criarConta()]);
  [donoA, donoB] = [a, b];
  const publicada = await novaLoja(donoA.usuario.id, { apelido: "doces-da-ana", nome: "Doces da Ana", situacao: "publicada", fazEntrega: true, taxaEntregaCentavos: 500 });
  await novaLoja(c.usuario.id, { apelido: "rascunho-da-bia", nome: "Rascunho da Bia" });
  await novaLoja(donoB.usuario.id, { apelido: "loja-suspensa", nome: "Suspensa", situacao: "suspensa" });
  await banco.insert(produtos).values([
    { lojaId: publicada.id, nome: "Pão de mel", precoCentavos: 123456 },
    { lojaId: publicada.id, nome: "Produto arquivado", precoCentavos: 100, arquivadoEm: new Date() },
  ]);
});
afterAll(() => pool.end());

describe.each(["legacy", "auto"] as const)("conector do cliente (protocolo: %s)", (modo) => {
  it("mostra só as ferramentas de leitura, sem pedir login", async () => {
    const c = await abrir("/mcp", cliente, modo);
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["buscar_lojas", "ver_cardapio"]);
    for (const t of tools) expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("acha a loja e lê o cardápio", async () => {
    const c = await abrir("/mcp", cliente, modo);
    const { dados } = await chamar(c, "buscar_lojas", { texto: "PIPOCA", cidade: "belo horizonte", uf: "mg" });
    expect(dados.lojas.map((l: any) => l.loja)).toEqual([DEMO]);
    const cardapio = (await chamar(c, "ver_cardapio", { loja: DEMO })).dados;
    expect(cardapio.loja.demonstracao).toBe(true);
    expect(cardapio.produtos).toHaveLength(4);
  });
});

describe("busca e cardápio", () => {
  let c: Client;
  beforeAll(async () => { c = await abrir("/mcp", cliente, "auto"); });

  it("busca por produto sem ligar para acento", async () => {
    const { dados } = await chamar(c, "buscar_lojas", { texto: "pao", cidade: "SAO PAULO" });
    expect(dados.lojas.map((l: any) => l.loja)).toEqual(["doces-da-ana"]);
  });

  it("não trata % e _ como curinga", async () => {
    expect((await chamar(c, "buscar_lojas", { texto: "%" })).dados.lojas).toEqual([]);
    expect((await chamar(c, "buscar_lojas", { texto: "_" })).dados.lojas).toEqual([]);
  });

  it("caractere nulo no texto não vira erro", async () => {
    expect((await chamar(c, "buscar_lojas", { texto: "xyz\0" })).dados.lojas).toEqual([]);
    expect((await chamar(c, "ver_cardapio", { loja: "abc\0def" })).texto).toContain("Não achei");
  });

  it("nunca mostra loja em rascunho ou suspensa, nem produto arquivado", async () => {
    const todas = (await chamar(c, "buscar_lojas")).dados.lojas.map((l: any) => l.loja);
    expect(todas).toEqual(["doces-da-ana", DEMO]);
    for (const apelido of ["rascunho-da-bia", "loja-suspensa", "nao-existe"]) {
      const r = await chamar(c, "ver_cardapio", { loja: apelido });
      expect(r).toMatchObject({ erro: true, texto: "Não achei uma loja publicada com esse apelido." });
    }
    const { produtos: itens } = (await chamar(c, "ver_cardapio", { loja: "doces-da-ana" })).dados;
    expect(itens.map((p: any) => p.escrito_pela_loja.nome)).toEqual(["Pão de mel"]);
  });

  it("mostra preço em reais, taxa de entrega e o que a loja não informou", async () => {
    const { loja: l, produtos: [p] } = (await chamar(c, "ver_cardapio", { loja: "doces-da-ana" })).dados;
    expect(p.preco).toEqual({ centavos: 123456, moeda: "BRL", texto: "R$ 1.234,56" });
    expect(l.entrega.taxa.texto).toBe("R$ 5,00");
    expect(p.escrito_pela_loja).toMatchObject({ ingredientes: "não informado", alergenicos: "não informado" });
  });

  it("quando há opções, o preço vem em cada uma; esgotado aparece; foto tem endereço completo", async () => {
    const itens = (await chamar(c, "ver_cardapio", { loja: DEMO })).dados.produtos;
    expect(itens[0].preco).toBeNull();
    expect(itens[0].opcoes.map((o: any) => o.preco.texto)).toEqual(["R$ 8,00", "R$ 12,00"]);
    expect(itens[3].disponivel).toBe(false);
    expect(itens[0].foto).toBe(`${RAIZ}/demonstracao/pipoca-doce.jpg`);
  });

  it("traz o endereço da página da loja e de cada produto", async () => {
    const [achada] = (await chamar(c, "buscar_lojas", { texto: "pipoca" })).dados.lojas;
    expect(achada.pagina).toBe(`${RAIZ}/${DEMO}`);
    const cardapio = (await chamar(c, "ver_cardapio", { loja: DEMO })).dados;
    expect(cardapio.loja.pagina).toBe(achada.pagina);
    for (const p of cardapio.produtos) expect(p.pagina).toMatch(new RegExp(`^${RAIZ}/${DEMO}/[a-z0-9-]+-${p.produto_id.slice(0, 8)}$`));
  });

  it("não expõe quem é o dono", async () => {
    const { texto } = await chamar(c, "ver_cardapio", { loja: "doces-da-ana" });
    expect(texto).not.toContain(donoA.usuario.id);
    expect(texto).not.toContain(donoA.usuario.email);
  });

  it("recusa entrada fora do formato", async () => {
    expect(await chamar(c, "buscar_lojas", { uf: "Minas" })).toMatchObject({ erro: true, texto: expect.stringContaining("uf: o máximo é 2 letras") });
  });
});

describe("acesso ao conector da vendedora", () => {
  it("sem acesso, responde 401, diz onde pedir e anuncia as permissões da loja", async () => {
    for (const token of [undefined, "inventado"]) {
      const r = await loja(pedido("/mcp/loja", token));
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toContain(DESCRICAO_RECURSO_LOJA);
      expect(r.headers.get("www-authenticate")).toContain(`scope="${ANUNCIADAS}"`);
    }
    const partes = (caminho?: string[]) => ({ params: Promise.resolve({ caminho }) });
    const descricao = await (await descricaoDoRecurso(new Request(DESCRICAO_RECURSO_LOJA), partes(["mcp", "loja"]))).json();
    expect(descricao).toMatchObject({ resource: RECURSO_LOJA, authorization_servers: [`${RAIZ}/api/auth`], scopes_supported: ANUNCIADAS.split(" ") });
    expect(descricao).not.toHaveProperty("dpop_signing_alg_values_supported");
    expect((await descricaoDoRecurso(new Request(RAIZ), partes(["mcp"]))).status).toBe(404);
  });

  it("tirar o acesso vale na hora, mesmo com o acesso antigo ainda no prazo", async () => {
    const { ia, token } = await acessoDe(donoA);
    expect((await loja(pedido("/mcp/loja", token))).status).toBe(200);
    await desconectarIA(donoA.usuario.id, ia.client_id);
    expect((await loja(pedido("/mcp/loja", token))).status).toBe(401);
    // Conectar a mesma IA de novo não ressuscita o acesso retirado.
    await new Promise((pronto) => setTimeout(pronto, 1100));
    const { campos } = await conectar(donoA.cookie, TODAS, true, ia);
    const novo = (await (await trocar(campos)).json()).access_token as string;
    expect((await loja(pedido("/mcp/loja", token))).status).toBe(401);
    expect((await loja(pedido("/mcp/loja", novo))).status).toBe(200);
  });

  it("falha do banco não vira 401, para a IA não perder a conexão", async () => {
    const { token } = await acessoDe(donoA);
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const select = vi.spyOn(banco, "select").mockImplementation(() => { throw new Error("banco fora do ar"); });
    const r = await loja(pedido("/mcp/loja", token));
    select.mockRestore();
    expect(r.status).toBe(500);
    expect(JSON.stringify(registro.mock.calls)).not.toContain("banco fora do ar");
    registro.mockRestore();
  });

  it.each(["legacy", "auto"] as const)("quem só pode ver enxerga todas as ferramentas e é barrado em toda escrita (protocolo: %s)", async (modo) => {
    const respostas: Response[] = [];
    const guardar = async (p: Request) => {
      const r = await loja(p);
      respostas.push(r);
      return r;
    };
    const c = await abrir("/mcp/loja", guardar, modo, (await acessoDe(donoA, `${CONTINUAR} ${LER}`)).token);
    expect((await c.listTools()).tools.map((t) => t.name)).toEqual(ferramentasLoja.map((f) => f.nome));
    const antes = (await chamar(c, "ver_loja")).dados;
    const produto_id = antes.loja.produtos[0].produto_id;
    const escrita = ferramentasLoja.filter((f) => f.tipo !== "leitura");
    expect(escrita).toHaveLength(11);
    for (const f of escrita) {
      await expect(chamar(c, f.nome, { produto_id, preco_centavos: 100, arquivado: true, esgotado: true, aberta: true }), f.nome).rejects.toThrow();
      const r = respostas.at(-1)!;
      expect(r.status, f.nome).toBe(403);
      expect(r.headers.get("www-authenticate")).toContain('error="insufficient_scope"');
      expect(r.headers.get("www-authenticate")).toContain(`scope="${ANUNCIADAS}"`);
      expect(r.headers.get("www-authenticate")).toContain(DESCRICAO_RECURSO_LOJA);
    }
    expect((await chamar(c, "ver_loja")).dados).toEqual(antes);
  });

  it("recusa pedido grande demais, mas aceita o tamanho de uma foto no conector da vendedora", async () => {
    const { token } = await acessoDe(donoA);
    const mandar = (tamanho: number) => ({ name: "enviar_foto", arguments: { para: "perfil", imagem_base64: "A".repeat(tamanho) } });
    expect((await cliente(pedido("/mcp", undefined, mandar(64 * 1024)))).status).toBe(413);
    expect((await loja(pedido("/mcp/loja", token, mandar(TAMANHO_MAXIMO_FOTO * 1.5)))).status).toBe(413);
    const aceito = await loja(pedido("/mcp/loja", token, mandar(Math.floor(TAMANHO_MAXIMO_FOTO / 3) * 4)));
    expect(aceito.status).toBe(200);
    expect(await aceito.text()).toContain("não é uma foto");
  });
});

describe.each(["legacy", "auto"] as const)("a IA cuida da loja (protocolo: %s)", (modo) => {
  it("cria, publica, muda e tira do ar", async () => {
    const dona = await criarConta();
    const ia = await abrirLoja(dona, modo);
    const compra = await abrir("/mcp", cliente, modo);
    const achar = async () => (await chamar(compra, "buscar_lojas", { cidade: "Contagem" })).dados.lojas.map((l: any) => l.loja);
    const fazer = async (nome: string, args?: object) => {
      const r = await chamar(ia, nome, args);
      expect(r.erro, r.texto).toBe(false);
      return r.dados;
    };
    expect(await fazer("ver_loja")).toEqual({ loja: null });

    const { loja: nova } = await fazer("criar_loja", { nome: "Pipoca da Bia", cidade: "Contagem", uf: "mg", entrega: true, taxa_entrega_centavos: 300 });
    expect(nova).toMatchObject({ loja: "pipoca-da-bia", situacao: "rascunho", pagina: null, foto: null, foto_capa: null, produtos: [], uf: "MG" });
    expect(nova.entrega.taxa.texto).toBe("R$ 3,00");
    expect(nova.falta_para_publicar).toEqual(["Cadastrar pelo menos um produto."]);
    expect(await chamar(ia, "publicar_loja")).toMatchObject({ erro: true, texto: expect.stringContaining("Cadastrar pelo menos um produto.") });
    expect(await chamar(ia, "criar_loja", { nome: "Outra", cidade: "Contagem", uf: "MG" })).toMatchObject({ erro: true });

    const { produto } = await fazer("criar_produto", { nome: "Pipoca doce", preco_centavos: 800 });
    expect(produto).toMatchObject({ disponivel: true, arquivado: false, pagina: null, preco: { centavos: 800, texto: "R$ 8,00" } });
    const { produto_id } = produto;
    expect((await fazer("mudar_preco", { produto_id, preco_centavos: 950 })).produto.preco.texto).toBe("R$ 9,50");
    expect((await fazer("marcar_esgotado", { produto_id: produto_id.toUpperCase(), esgotado: true })).produto.disponivel).toBe(false);
    const comFoto = await fazer("enviar_foto", { para: "produto", produto_id, imagem_base64: await foto() });
    expect(comFoto.loja).toBeNull();
    expect(comFoto.produto.foto).toMatch(new RegExp(`^${RAIZ}/fotos/[0-9a-f-]{36}\\.jpg$`));
    const comCapa = await fazer("enviar_foto", { para: "capa", imagem_base64: `data:image/jpeg;base64,${await foto()}` });
    expect(comCapa).toMatchObject({ produto: null, loja: { foto: null, foto_capa: expect.stringContaining("/fotos/") } });

    expect(await achar()).toEqual([]);
    const publicada = (await fazer("publicar_loja")).loja;
    expect(publicada).toMatchObject({ situacao: "publicada", aberta: false, pagina: `${RAIZ}/pipoca-da-bia`, falta_para_publicar: [] });
    expect((await fazer("publicar_loja")).loja).toEqual(publicada);
    expect((await fazer("abrir_fechar_loja", { aberta: true })).loja.aberta).toBe(true);
    expect((await chamar(ia, "editar_loja", { retirada: false, entrega: false })).texto).toContain("precisa ter retirada, entrega ou as duas");
    expect((await fazer("editar_loja", { bairro: "Eldorado" })).loja.bairro).toBe("Eldorado");
    expect(await achar()).toEqual(["pipoca-da-bia"]);

    // O número que a loja deixou público aparece no cardápio, e nunca na busca.
    const link = "https://wa.me/5531999998888";
    const noCardapio = async () => (await chamar(compra, "ver_cardapio", { loja: "pipoca-da-bia" })).dados.loja.whatsapp;
    expect(await noCardapio()).toBeNull();
    expect((await fazer("editar_loja", { whatsapp: "(31) 99999-8888" })).loja.whatsapp).toBe(link);
    expect(await noCardapio()).toBe(link);
    expect(JSON.stringify((await chamar(compra, "buscar_lojas")).dados)).not.toContain("99999");
    expect((await fazer("editar_loja", { whatsapp: "" })).loja.whatsapp).toBeNull();
    expect(await noCardapio()).toBeNull();
    const cardapio = (await chamar(compra, "ver_cardapio", { loja: "pipoca-da-bia" })).dados;
    expect(cardapio.loja).toMatchObject({ aberta: true, bairro: "Eldorado" });
    expect(cardapio.produtos).toEqual([expect.objectContaining({
      produto_id, disponivel: false, foto: comFoto.produto.foto, pagina: publicada.produtos[0].pagina,
    })]);
    expect(cardapio.produtos[0].pagina).toBe(`${RAIZ}/pipoca-da-bia/pipoca-doce-${produto_id.slice(0, 8)}`);

    const comOpcoes = await fazer("editar_produto", { produto_id, opcoes: [{ nome: "Pequena", preco_centavos: 700 }, { nome: "Grande", preco_centavos: 1200 }] });
    expect(comOpcoes.produto).toMatchObject({ preco: null, opcoes: [{ preco: { texto: "R$ 7,00" } }, { preco: { texto: "R$ 12,00" } }] });
    const { opcao_id } = comOpcoes.produto.opcoes[1];
    expect((await fazer("mudar_preco", { produto_id, opcao_id, preco_centavos: 1300 })).produto.opcoes[1].preco.texto).toBe("R$ 13,00");

    const venda = (p: any) => [p.disponivel, ...p.opcoes.map((o: any) => o.disponivel)];
    await fazer("marcar_esgotado", { produto_id, esgotado: true });
    expect(venda((await fazer("marcar_esgotado", { produto_id, opcao_id, esgotado: false })).produto)).toEqual([true, false, true]);

    expect((await fazer("arquivar_produto", { produto_id, arquivado: true })).produto).toMatchObject({ arquivado: true, pagina: null });
    const vista = (await fazer("ver_loja")).loja;
    expect(vista.produtos).toEqual([]);
    expect(vista.arquivados).toEqual([expect.objectContaining({ produto_id, pagina: null })]);
    expect((await fazer("arquivar_produto", { produto_id, arquivado: false })).produto).toMatchObject({ arquivado: false, pagina: cardapio.produtos[0].pagina });

    expect((await fazer("tirar_loja_do_ar")).loja).toMatchObject({ situacao: "rascunho", pagina: null, produtos: [{ pagina: null }] });
    expect(await achar()).toEqual([]);
    expect((await chamar(compra, "ver_cardapio", { loja: "pipoca-da-bia" })).erro).toBe(true);
    await banco.delete(lojas).where(eq(lojas.donoId, dona.usuario.id));
  });
});

describe("cuidados do conector da vendedora", () => {
  let a: Client;
  let b: Client;
  beforeAll(async () => { [a, b] = [await abrirLoja(donoA), await abrirLoja(donoB)]; });

  it("mostra só a loja de quem autorizou", async () => {
    expect((await chamar(a, "ver_loja")).dados.loja).toMatchObject({
      loja: "doces-da-ana", situacao: "publicada", produtos: [{ arquivado: false }], arquivados: [{ arquivado: true }],
    });
    expect((await chamar(b, "ver_loja")).dados.loja).toMatchObject({ loja: "loja-suspensa", situacao: "suspensa", pagina: null });
  });

  it("uma pessoa não mexe no produto da outra", async () => {
    const antes = (await chamar(a, "ver_loja")).dados;
    const { produto_id } = antes.loja.produtos[0];
    for (const [nome, args] of Object.entries({
      editar_produto: { nome: "Trocado" }, mudar_preco: { preco_centavos: 100 }, marcar_esgotado: { esgotado: true },
      arquivar_produto: { arquivado: true }, enviar_foto: { para: "produto", imagem_base64: await foto() },
    })) {
      expect(await chamar(b, nome, { produto_id, ...args }), nome).toMatchObject({ erro: true, texto: "Não achei esse produto na sua loja." });
    }
    // Se tentasse baixar antes de conferir o dono, reclamaria do endereço.
    expect((await chamar(b, "enviar_foto", { para: "produto", produto_id, imagem_url: "https://127.0.0.1/a.jpg" })).texto)
      .toBe("Não achei esse produto na sua loja.");
    expect((await chamar(a, "ver_loja")).dados).toEqual(antes);
  });

  it("explica em português o que está errado na entrada", async () => {
    const { produto_id } = (await chamar(a, "ver_loja")).dados.loja.produtos[0];
    for (const [nome, args, esperado] of [
      ["criar_loja", {}, "- nome: falta preencher\n- cidade: falta preencher"],
      ["mudar_preco", { produto_id, preco_centavos: 8 }, "preco_centavos: O preço mínimo é R$ 0,50."],
      ["mudar_preco", { produto_id, preco_centavos: 8.5 }, "preco_centavos: precisa ser um número inteiro"],
      ["mudar_preco", { produto_id: "1", preco_centavos: 800 }, "produto_id: não é um código de produto"],
      ["editar_produto", { produto_id, preco_centavos: 800 }, "esta ferramenta não tem o campo preco_centavos"],
      ["editar_produto", { produto_id, opcoes: [{ nome: "", preco_centavos: 800 }] }, "opcoes, item 1, nome: o mínimo é 1 letra"],
      ["editar_loja", { uf: "XX" }, "uf: precisa ser um destes: AC, AL"],
      ["editar_loja", { retirada: "sim" }, "retirada: precisa ser true ou false"],
      ["enviar_foto", { para: "capa" }, "mande imagem_url ou imagem_base64"],
      ["enviar_foto", { para: "capa", imagem_url: "https://exemplo.com/a.jpg", imagem_base64: "AAAA" }, "só um dos dois"],
      ["enviar_foto", { para: "produto", imagem_base64: "AAAA" }, "mande produto_id quando para for produto"],
      ["enviar_foto", { para: "capa", imagem_url: "http://exemplo.com/a.jpg" }, "imagem_url: precisa começar com https://"],
      ["enviar_foto", { para: "capa", imagem_url: "https://127.0.0.1/a.jpg" }, "endereço de imagem não é aceito"],
      ["enviar_foto", { para: "capa", imagem_base64: "isto não é foto!" }, "não é base64"],
    ] as const) {
      const r = await chamar(a, nome, args);
      expect(r, nome).toMatchObject({ erro: true, texto: expect.stringContaining(esperado) });
      expect(r.texto).not.toMatch(/invalid|expected|input/i);
    }
  });

  it("recusa número de cartão e a palavra Croki, sem gravar nem repetir o número", async () => {
    const antes = (await chamar(a, "ver_loja")).dados;
    const { produto_id } = antes.loja.produtos[0];
    const cartao = "4111 1111 1111 1111";
    for (const [nome, args] of [
      ["editar_loja", { descricao: `Pague no ${cartao}` }], ["editar_loja", { bairro: cartao }], ["criar_produto", { nome: cartao, preco_centavos: 800 }],
      ["editar_produto", { produto_id, ingredientes: cartao }], ["editar_produto", { produto_id, opcoes: [{ nome: cartao, preco_centavos: 800 }] }],
    ] as const) {
      const r = await chamar(a, nome, args);
      expect(r, nome).toMatchObject({ erro: true, texto: expect.stringContaining("parece um número de cartão") });
      expect(r.texto).not.toContain("4111");
    }
    expect(await chamar(a, "editar_loja", { nome: "Croki Oficial" })).toMatchObject({ erro: true, texto: expect.stringContaining("A palavra Croki não pode ser usada") });
    expect((await chamar(a, "ver_loja")).dados).toEqual(antes);
  });

  it("erro inesperado vira mensagem genérica, sem detalhe na resposta nem no registro", async () => {
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    const quebrada = ferramenta<undefined>()({
      nome: "quebrada", titulo: "Quebrada", descricao: "Falha sempre.", tipo: "leitura", entrada: z.object({}), saida: z.object({}),
      executar: async () => { throw new Error("chave de fulana@exemplo.com"); },
    });
    const atender = conector("teste", "Teste", [quebrada]);
    const r = await chamar(await abrir("/mcp", (p) => atender(p, undefined), "auto"), "quebrada");
    expect(r).toMatchObject({ erro: true, texto: expect.stringContaining("O Croki teve um problema") });
    expect(JSON.stringify(registro.mock.calls)).toBe('[["[quebrada]","Error"]]');
    registro.mockRestore();
  });

  it("confere a permissão de novo ao executar, mesmo se a primeira barreira deixou passar", async () => {
    const executar = vi.fn(async () => ({}));
    const grava = ferramenta<undefined>()({
      nome: "grava", titulo: "Grava", descricao: "Grava.", tipo: "escrita", entrada: z.object({}), saida: z.object({}), executar,
    });
    const atender = conector("teste", "Teste", [grava], { permissoes: { leitura: LER, escrita: ESCREVER, sensivel: ESCREVER } });
    let conferidas = 0;
    const acesso = { token: "t", clientId: "c", get scopes() { return conferidas++ ? [LER] : [LER, ESCREVER]; } };
    const r = await atender(pedido("/mcp/loja", undefined, { name: "grava", arguments: {} }), undefined, acesso);
    expect(await r.text()).toContain("Este acesso serve só para ver a loja");
    expect(executar).not.toHaveBeenCalled();
  });

  it("marca leitura, escrita e escrita sensível", async () => {
    const { tools } = await a.listTools();
    expect(tools.find((t) => t.name === "mudar_preco")!.inputSchema).toMatchObject({
      properties: { preco_centavos: { type: "integer", minimum: 50 } }, required: ["produto_id", "preco_centavos"], additionalProperties: false,
    });
    for (const t of tools) {
      const { tipo } = ferramentasLoja.find((f) => f.nome === t.name)!;
      expect(t.annotations, t.name).toMatchObject({ readOnlyHint: tipo === "leitura", destructiveHint: tipo === "sensivel" });
    }
    const nomes = (marca: "destructiveHint" | "idempotentHint") => tools.filter((t) => t.annotations?.[marca]).map((t) => t.name);
    expect(nomes("destructiveHint")).toEqual(["publicar_loja"]);
    expect(tools.map((t) => t.name).filter((n) => !nomes("idempotentHint").includes(n))).toEqual(["criar_loja", "criar_produto", "enviar_foto"]);
  });
});

describe("documentação", () => {
  it("toda ferramenta está documentada, com o tipo certo", async () => {
    const { readFile } = await import("node:fs/promises");
    const texto = await readFile("docs/FERRAMENTAS.md", "utf8");
    for (const f of [...ferramentasCliente, ...ferramentasLoja]) {
      const parte = texto.split(`### \`${f.nome}\``)[1]?.split("\n### ")[0];
      expect(parte, f.nome).toBeDefined();
      expect(parte).toContain(`**Tipo:** ${f.tipo}`);
      for (const campo of Object.keys(f.entrada.shape)) expect(parte).toContain(`\`${campo}\``);
    }
  });

  it("a conta da demonstração não tem como entrar", async () => {
    const { account } = await import("@/banco/tabelas");
    expect(await banco.select().from(account).where(eq(account.userId, "demonstracao"))).toEqual([]);
  });
});
