import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import PaginaDoProduto, { generateMetadata as previaDoProduto } from "@/app/[loja]/[produto]/page";
import { metadata as doLayout } from "@/app/[loja]/layout";
import PaginaDaLoja, { generateMetadata as previaDaLoja } from "@/app/[loja]/page";
import { banco, pool } from "@/banco";
import { lojas, produtos, user, variacoes } from "@/banco/tabelas";
import { caminhoDoProduto } from "@/lojas/enderecos";
import { guardarFoto } from "@/lojas/fotos";
import { lojaNaVitrine, medidasDaFoto, precoNaVitrine, produtoNaVitrine } from "@/lojas/vitrine";

const RAIZ = "http://localhost:3000";
const MALDADE = `</script><script>alert(1)</script>`;

async function novaLoja(apelido: string, dados: Partial<typeof lojas.$inferInsert> = {}) {
  const donoId = randomUUID();
  await banco.insert(user).values({ id: donoId, name: "Dona Secreta", email: `${donoId}@segredo.com`, termosVersao: "teste" });
  const [l] = await banco.insert(lojas).values({ donoId, apelido, nome: "Doces da Ana", cidade: "São Paulo", uf: "SP", situacao: "publicada", aberta: true, ...dados }).returning();
  return l;
}
const novoProduto = async (lojaId: string, dados: Partial<typeof produtos.$inferInsert> = {}) =>
  (await banco.insert(produtos).values({ lojaId, nome: "Bolo", precoCentavos: 1000, ...dados }).returning())[0];

const abrirLoja = async (loja: string) => renderToStaticMarkup(await PaginaDaLoja({ params: Promise.resolve({ loja }) }));
const doProduto = (caminho: string) => {
  const [, loja, produto] = caminho.split("/");
  return { params: Promise.resolve({ loja, produto }) };
};
const abrirProduto = async (caminho: string) => renderToStaticMarkup(await PaginaDoProduto(doProduto(caminho)));
const paraMaquinas = (html: string) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1]);
const NAO_ACHOU = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
const desvioPara = (caminho: string) => ({ digest: `NEXT_REDIRECT;replace;${caminho};307;` });

let ana: typeof lojas.$inferSelect;
let bolo: typeof produtos.$inferSelect;
let arquivado: typeof produtos.$inferSelect;

beforeAll(async () => {
  ana = await novaLoja("doces-da-ana", { fazEntrega: true, taxaEntregaCentavos: 500, bairro: "Mooca" });
  bolo = await novoProduto(ana.id, { ordem: 1 });
  await banco.insert(variacoes).values([
    { produtoId: bolo.id, nome: "Fatia", precoCentavos: 900, disponivel: false },
    { produtoId: bolo.id, nome: "Pequeno", precoCentavos: 4000 },
    { produtoId: bolo.id, nome: "Grande", precoCentavos: 7000 },
  ]);
  await novoProduto(ana.id, { nome: "Pudim", precoCentavos: 850, disponivel: false, ordem: 2 });
  arquivado = await novoProduto(ana.id, { nome: "Antigo", arquivadoEm: new Date() });
});
afterAll(() => pool.end());

describe("preço na vitrine", () => {
  const p = (disponivel: boolean, ...opcoes: [number, boolean][]) =>
    precoNaVitrine({ precoCentavos: 1, disponivel, opcoes: opcoes.map(([precoCentavos, disponivel], i) => ({ id: `${i}`, nome: `${i}`, precoCentavos, disponivel })) });

  it("só diz 'a partir de' quando os preços mudam, e não conta opção que acabou", () => {
    expect(p(true)).toEqual({ preco: 1, aPartirDe: false, esgotado: false });
    expect(p(true, [700, true], [700, true])).toEqual({ preco: 700, aPartirDe: false, esgotado: false });
    expect(p(true, [900, true], [700, true])).toEqual({ preco: 700, aPartirDe: true, esgotado: false });
    expect(p(true, [900, true], [700, false])).toEqual({ preco: 900, aPartirDe: false, esgotado: false });
  });

  it("todas as opções acabaram: esgotado, com o preço ainda à vista", () => {
    expect(p(true, [900, false], [700, false])).toEqual({ preco: 700, aPartirDe: true, esgotado: true });
    expect(p(false, [900, true])).toEqual({ preco: 900, aPartirDe: false, esgotado: true });
  });
});

describe("botão do WhatsApp", () => {
  it("só aparece quando a loja informou o número, e já diz qual é o produto", async () => {
    const link = /href="(https:\/\/wa\.me\/[^"]+)"/;
    expect(await abrirLoja("doces-da-ana")).not.toMatch(link);
    const semNumero = await abrirProduto(caminhoDoProduto("doces-da-ana", bolo));
    expect(semNumero).not.toMatch(link);
    expect(semNumero).toContain("fale com a loja por onde você recebeu o link");

    const loja = await novaLoja("com-numero", { whatsapp: "5511999998888" });
    const produto = await novoProduto(loja.id, { nome: "Bolo & café" });
    expect(link.exec(await abrirLoja("com-numero"))![1]).toContain("https://wa.me/5511999998888?text=");
    const caminho = caminhoDoProduto("com-numero", produto);
    const mensagem = new URL(link.exec(await abrirProduto(caminho))![1]).searchParams.get("text");
    expect(mensagem).toBe(`Oi! Vi no Croki: Bolo & café\n${RAIZ}${caminho}`);
  });
});

describe("página da loja", () => {
  it("mostra o essencial e nada da conta de quem é dono", async () => {
    const html = await abrirLoja("doces-da-ana");
    for (const texto of ["Aberta agora", "Mooca, São Paulo/SP", "Retirada ou entrega (taxa de R$ 5,00)", "a partir de", "R$ 40,00", "Pudim", "Esgotado", "ainda não dá para pedir"]) {
      expect(html).toContain(texto);
    }
    expect(html).not.toContain("Antigo");
    expect(html).not.toMatch(/Dona Secreta|segredo\.com/);
    expect(html).not.toContain(ana.donoId);
  });

  it("mudou no banco, mudou na próxima visita", async () => {
    await banco.update(produtos).set({ precoCentavos: 990, disponivel: true }).where(eq(produtos.nome, "Pudim"));
    await banco.update(lojas).set({ aberta: false }).where(eq(lojas.id, ana.id));
    const html = await abrirLoja("doces-da-ana");
    expect(html).toContain("R$ 9,90");
    expect(html).toContain("Fechada agora");
    expect(html).not.toContain("Esgotado");
  });

  it("rascunho, suspensa e inexistente dão a mesma resposta", async () => {
    await novaLoja("em-rascunho", { situacao: "rascunho" });
    await novaLoja("suspensa-aqui", { situacao: "suspensa" });
    for (const loja of ["em-rascunho", "suspensa-aqui", "nunca-existiu"]) {
      await expect(abrirLoja(loja)).rejects.toMatchObject(NAO_ACHOU);
      await expect(previaDaLoja({ params: Promise.resolve({ loja }) })).rejects.toMatchObject(NAO_ACHOU);
    }
  });

  it("apelido fora do formato nem chega ao banco", async () => {
    const consulta = vi.spyOn(pool, "query");
    for (const ruim of ["ab", "a".repeat(41), "-ana", "ana--b", "ana%20b", "' or 1=1 --", "favicon.ico"]) {
      expect(await lojaNaVitrine(ruim)).toBeUndefined();
    }
    expect(consulta).not.toHaveBeenCalled();
    consulta.mockRestore();
  });

  it("letra maiúscula no link leva ao endereço certo", async () => {
    await expect(abrirLoja("Doces-da-Ana")).rejects.toMatchObject(desvioPara("/doces-da-ana"));
  });

  it("fica fora dos buscadores", () => expect(doLayout.robots).toEqual({ index: false }));
});

describe("página do produto", () => {
  it("mostra opções, o que acabou e o que a loja não informou", async () => {
    const html = await abrirProduto(caminhoDoProduto(ana.apelido, bolo));
    expect(html).toContain("Fatia<strong> Esgotada</strong>");
    expect(html).toContain("R$ 70,00");
    expect(html.match(/Não informado pela loja/g)).toHaveLength(2);
    expect(html).toContain("Ainda não dá para pedir pelo Croki");
  });

  it("nome velho no link leva ao nome novo", async () => {
    const id = bolo.id.slice(0, 8);
    for (const parte of [`bolo-de-antes-${id}`, id, `Bolo-${id}`]) {
      await expect(abrirProduto(`/doces-da-ana/${parte}`)).rejects.toMatchObject(desvioPara(`/doces-da-ana/bolo-${id}`));
    }
  });

  it("arquivado, de outra loja, de rascunho ou inexistente: não encontrado", async () => {
    const rascunho = await novaLoja("outro-rascunho", { situacao: "rascunho" });
    const oculto = await novoProduto(rascunho.id);
    await novaLoja("outra-loja");
    for (const caminho of [
      caminhoDoProduto("doces-da-ana", arquivado), caminhoDoProduto("outra-loja", bolo),
      caminhoDoProduto("outro-rascunho", oculto), "/doces-da-ana/bolo", "/doces-da-ana/bolo-zzzzzzzz",
    ]) await expect(abrirProduto(caminho)).rejects.toMatchObject(NAO_ACHOU);
  });

  it("ids com o mesmo começo: vale o nome, sem palpite", async () => {
    const { id } = await novaLoja("mesmo-comeco");
    await novoProduto(id, { id: "1a2b3c4d-0000-4000-8000-000000000001", nome: "Bolo" });
    await novoProduto(id, { id: "1a2b3c4d-0000-4000-8000-000000000002", nome: "Torta" });
    expect((await produtoNaVitrine("mesmo-comeco", "torta-1a2b3c4d"))?.produto.nome).toBe("Torta");
    expect(await produtoNaVitrine("mesmo-comeco", "nome-velho-1a2b3c4d")).toBeUndefined();
  });

  it("os links da demonstração terminam cada um de um jeito", async () => {
    const { produtos: itens } = (await lojaNaVitrine("pipoca-demonstracao"))!;
    expect(new Set(itens.map((p) => p.id.slice(0, 8))).size).toBe(4);
  });
});

describe("texto e foto da loja não são confiáveis", () => {
  it("não vira marcação na página nem nos dados para máquinas", async () => {
    const loja = await novaLoja("malvada", { nome: MALDADE, descricao: MALDADE, bairro: MALDADE });
    const produto = await novoProduto(loja.id, { nome: MALDADE, descricao: MALDADE, ingredientes: MALDADE });
    const caminho = caminhoDoProduto("malvada", produto);
    for (const html of [await abrirLoja("malvada"), await abrirProduto(caminho)]) {
      expect(html).not.toContain("<script>alert");
      expect(html.match(/<\/script>/g)).toHaveLength(1);
      expect(paraMaquinas(html).name).toBe(MALDADE);
    }
  });

  it("foto de fora ou com endereço estranho não entra na página", async () => {
    const loja = await novaLoja("foto-de-fora", { fotoCapa: "https://exemplo.com/a.jpg", fotoPerfil: "//exemplo.com/a.jpg" });
    await novoProduto(loja.id, { foto: "/fotos/../painel/foto" });
    expect(await abrirLoja("foto-de-fora")).not.toMatch(/<img|exemplo\.com/);
  });
});

describe("prévia de link", () => {
  const imagem = (m: Awaited<ReturnType<typeof previaDaLoja>>) => (m.openGraph!.images as object[])[0];

  it("usa a foto com endereço completo e tamanho", async () => {
    const laranja = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#f80" } }).jpeg().toBuffer();
    const caminho = await guardarFoto(ana.donoId, { para: "produto", produtoId: bolo.id }, laranja);
    const esperada = { url: RAIZ + caminho, width: 1200, height: 675 };
    // Loja sem capa e sem perfil: vale a foto do primeiro produto que tiver.
    expect(imagem(await previaDaLoja({ params: Promise.resolve({ loja: "doces-da-ana" }) }))).toMatchObject(esperada);
    expect(imagem(await previaDoProduto(doProduto(caminhoDoProduto("doces-da-ana", bolo))))).toMatchObject(esperada);
  });

  it("sem foto nenhuma usa a do Croki, e nunca mostra preço", async () => {
    const loja = await novaLoja("sem-foto", { descricao: "Doce\n\nfeito  em casa. ".repeat(30) });
    await novoProduto(loja.id);
    const previa = await previaDaLoja({ params: Promise.resolve({ loja: "sem-foto" }) });
    expect(imagem(previa)).toMatchObject({ url: `${RAIZ}/marca/previa.png`, width: 1200, height: 630 });
    expect(previa.description!.length).toBeLessThanOrEqual(200);
    expect(JSON.stringify(previa)).not.toContain("R$");
  });

  it("as medidas ditas para os desenhos da demonstração são as reais", async () => {
    for (const nome of ["brigadeiro", "coxinha", "pipoca-doce", "pipoca-salgada"]) {
      const { width, height } = await sharp(await readFile(`public/demonstracao/${nome}.jpg`)).metadata();
      expect(await medidasDaFoto(`/demonstracao/${nome}.jpg`)).toEqual({ width, height });
    }
  });
});

describe("dados para máquinas", () => {
  it("diz só o que é verdade", async () => {
    const dados = paraMaquinas(await abrirProduto(caminhoDoProduto("doces-da-ana", bolo)));
    expect(dados.offers.map((o: any) => [o.name, o.price, o.availability.split("/").pop()])).toEqual([
      ["Fatia", "9.00", "OutOfStock"], ["Grande", "70.00", "InStock"], ["Pequeno", "40.00", "InStock"],
    ]);
    expect(dados).not.toHaveProperty("aggregateRating");
  });

  it("a demonstração avisa que não vende e não publica oferta", async () => {
    const html = await abrirLoja("pipoca-demonstracao");
    expect(html).toContain("nada aqui está à venda");
    expect(html).not.toContain("ld+json");
  });
});
