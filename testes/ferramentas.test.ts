import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as descricaoDoRecurso } from "@/app/.well-known/oauth-protected-resource/[[...caminho]]/route";
import { POST as cliente } from "@/app/mcp/route";
import { POST as loja } from "@/app/mcp/loja/route";
import { banco, pool } from "@/banco";
import { lojas, produtos } from "@/banco/tabelas";
import { ferramentasCliente } from "@/ferramentas/cliente";
import { ferramentasLoja } from "@/ferramentas/loja";
import { DESCRICAO_RECURSO_LOJA } from "@/login/acesso-ia";
import { RECURSO_LOJA } from "@/login";
import { desconectarIA } from "@/login/ias-conectadas";
import { CONTINUAR, LER } from "@/login/permissoes";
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

const semToken = (caminho: string, token?: string) =>
  loja(new Request(RAIZ + caminho, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  }));

async function novaLoja(donoId: string, dados: Partial<typeof lojas.$inferInsert> & { apelido: string }) {
  const [l] = await banco.insert(lojas).values({ donoId, nome: "Doces", cidade: "São Paulo", uf: "SP", ...dados }).returning();
  return l;
}

let donoA: Awaited<ReturnType<typeof criarConta>>;
let donoB: Awaited<ReturnType<typeof criarConta>>;

beforeAll(async () => {
  [donoA, donoB] = await Promise.all([criarConta(), criarConta()]);
  const publicada = await novaLoja(donoA.usuario.id, { apelido: "doces-da-ana", nome: "Doces da Ana", situacao: "publicada", fazEntrega: true, taxaEntregaCentavos: 500 });
  await novaLoja(donoA.usuario.id, { apelido: "ana-rascunho", nome: "Rascunho da Ana" });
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

  it("nunca mostra loja em rascunho ou suspensa, nem produto arquivado", async () => {
    const todas = (await chamar(c, "buscar_lojas")).dados.lojas.map((l: any) => l.loja);
    expect(todas).toEqual(["doces-da-ana", DEMO]);
    for (const apelido of ["ana-rascunho", "loja-suspensa", "nao-existe"]) {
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

  it("não expõe quem é o dono", async () => {
    const { texto } = await chamar(c, "ver_cardapio", { loja: "doces-da-ana" });
    expect(texto).not.toContain(donoA.usuario.id);
    expect(texto).not.toContain(donoA.usuario.email);
  });

  it("recusa entrada fora do formato", async () => {
    const r = await chamar(c, "buscar_lojas", { uf: "Minas" }).catch(() => ({ erro: true }));
    expect(r.erro).toBe(true);
  });
});

describe("conector da vendedora", () => {
  const acessoDe = async (dono: typeof donoA) => {
    const { ia, campos } = await conectar(dono.cookie, `${CONTINUAR} ${LER}`);
    return { ia, token: (await (await trocar(campos)).json()).access_token as string };
  };

  it("sem acesso, responde 401 e diz onde pedir", async () => {
    for (const token of [undefined, "inventado"]) {
      const r = await semToken("/mcp/loja", token);
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toContain(DESCRICAO_RECURSO_LOJA);
    }
    const partes = (caminho?: string[]) => ({ params: Promise.resolve({ caminho }) });
    const descricao = await (await descricaoDoRecurso(new Request(DESCRICAO_RECURSO_LOJA), partes(["mcp", "loja"]))).json();
    expect(descricao).toMatchObject({ resource: RECURSO_LOJA, authorization_servers: [`${RAIZ}/api/auth`] });
    expect(descricao).not.toHaveProperty("dpop_signing_alg_values_supported");
    expect((await descricaoDoRecurso(new Request(RAIZ), partes(["mcp"]))).status).toBe(404);
  });

  it.each(["legacy", "auto"] as const)("mostra só as lojas de quem autorizou (protocolo: %s)", async (modo) => {
    const a = await abrir("/mcp/loja", loja, modo, (await acessoDe(donoA)).token);
    expect((await a.listTools()).tools.map((t) => t.name)).toEqual(["ver_loja"]);
    const daA = (await chamar(a, "ver_loja")).dados.lojas;
    expect(daA.map((l: any) => [l.loja, l.situacao])).toEqual([["doces-da-ana", "publicada"], ["ana-rascunho", "rascunho"]]);
    const b = await abrir("/mcp/loja", loja, modo, (await acessoDe(donoB)).token);
    expect((await chamar(b, "ver_loja")).dados.lojas.map((l: any) => l.loja)).toEqual(["loja-suspensa"]);
  });

  it("tirar o acesso vale na hora, mesmo com o acesso antigo ainda no prazo", async () => {
    const { ia, token } = await acessoDe(donoA);
    expect((await semToken("/mcp/loja", token)).status).toBe(200);
    await desconectarIA(donoA.usuario.id, ia.client_id);
    expect((await semToken("/mcp/loja", token)).status).toBe(401);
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
