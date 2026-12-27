import { randomUUID } from "node:crypto";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import sharp, { type Sharp } from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/fotos/[arquivo]/route";
import { banco, pool } from "@/banco";
import { fotos, lojas, produtos, user } from "@/banco/tabelas";
import { ErroParaPessoa } from "@/erros";
import { baixarImagem, enderecoPublico, guardarFoto, lerFoto, TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import enderecoDaFoto from "@/lojas/tamanhos-da-foto";

// Internet de mentira: o DNS responde por esta tabela e a conexão, depois de conferida pelo código real, cai num servidor local.
const rede = vi.hoisted(() => ({ dns: {} as Record<string, string[]>, porta: 0, conectados: [] as string[] }));

vi.mock("node:dns", async (original) => {
  const real = await original<typeof import("node:dns")>();
  const lookup = (nome: string, opcoes: any, responder: any) =>
    nome in rede.dns
      ? process.nextTick(responder, null, rede.dns[nome].map((address) => ({ address, family: address.includes(":") ? 6 : 4 })))
      : real.lookup(nome, opcoes, responder);
  return { ...real, lookup };
});

vi.mock("node:https", async (original) => {
  const real = await original<typeof import("node:https")>();
  const http = await import("node:http");
  const request = (url: URL, opcoes: any) =>
    http.request(`http://${url.hostname}:${rede.porta}${url.pathname}${url.search}`, {
      ...opcoes,
      lookup: (nome: string, o: any, responder: any) =>
        opcoes.lookup(nome, o, (erro: Error | null, achados: any) => {
          if (erro) return responder(erro, "");
          rede.conectados.push(...[achados].flat().map((a) => a.address ?? a));
          if (o.all) responder(null, [{ address: "127.0.0.1", family: 4 }]);
          else responder(null, "127.0.0.1", 4);
        }),
    });
  return { ...real, request };
});

const lisa = (width = 40, height = 30, background = "#cc3300") => sharp({ create: { width, height, channels: 3, background } });
const jpeg = (imagem: Sharp = lisa()) => imagem.jpeg().toBuffer();
const COM_LOCAL = { IFD0: { Model: "Celular Secreto" }, IFD3: { GPSLatitudeRef: "S", GPSLatitude: "19/1 55/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "43/1 56/1 0/1" } };
const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><exif:GPSLatitude>19,55S</exif:GPSLatitude></x:xmpmeta>';

async function novoDono(comLoja = true) {
  const id = randomUUID();
  await banco.insert(user).values({ id, name: "Teste", email: `${id}@exemplo.com`, termosVersao: "teste" });
  if (!comLoja) return { id, loja: "", produto: "" };
  const [loja] = await banco.insert(lojas)
    .values({ donoId: id, apelido: `loja-${id.slice(0, 8)}`, nome: "Doces", cidade: "São Paulo", uf: "SP" }).returning();
  const [produto] = await banco.insert(produtos).values({ lojaId: loja.id, nome: "Bolo", precoCentavos: 500 }).returning();
  return { id, loja: loja.id, produto: produto.id };
}
const lerLoja = async (id: string) => (await banco.select().from(lojas).where(eq(lojas.id, id)))[0];
const lerProduto = async (id: string) => (await banco.select().from(produtos).where(eq(produtos.id, id)))[0];
const guardadas = async (loja: string) => (await banco.select({ id: fotos.id }).from(fotos).where(eq(fotos.lojaId, loja))).map((f) => `/fotos/${f.id}.jpg`);
const idDe = (caminho: string) => caminho.slice("/fotos/".length, -".jpg".length);
const abrir = async (caminho: string) => (await lerFoto(idDe(caminho)))!;

let ana: Awaited<ReturnType<typeof novoDono>>;
let bia: Awaited<ReturnType<typeof novoDono>>;
beforeEach(async () => { [ana, bia] = await Promise.all([novoDono(), novoDono()]); });
afterAll(() => pool.end());

describe("guardar foto", () => {
  it("reduz para caber em 1200 e guarda em JPEG", async () => {
    const caminho = await guardarFoto(ana.id, { para: "produto", produtoId: ana.produto }, await jpeg(lisa(3000, 1500)));
    expect(caminho).toMatch(/^\/fotos\/[0-9a-f-]{36}\.jpg$/);
    expect((await lerProduto(ana.produto)).foto).toBe(caminho);
    expect(await sharp(await abrir(caminho)).metadata()).toMatchObject({ format: "jpeg", width: 1200, height: 600 });
  });

  it("não aumenta foto pequena e aceita PNG e WebP", async () => {
    for (const bytes of [await lisa().png().toBuffer(), await lisa().webp().toBuffer()]) {
      const caminho = await guardarFoto(ana.id, { para: "capa" }, new Uint8Array(bytes));
      expect(await sharp(await abrir(caminho)).metadata()).toMatchObject({ format: "jpeg", width: 40, height: 30 });
    }
  });

  it("troca transparência por fundo branco", async () => {
    const vazia = await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const { channels } = await sharp(await abrir(await guardarFoto(ana.id, { para: "perfil" }, vazia))).stats();
    expect(channels.map((c) => c.min)).toEqual([255, 255, 255]);
  });

  it("gira conforme o celular e não guarda local, aparelho nem outros dados", async () => {
    // Metade de cima vermelha, metade de baixo azul, com a marca "girar 90 graus".
    const deitada = lisa(60, 40, "#ff0000").composite([{ input: await lisa(60, 20, "#0000ff").png().toBuffer(), top: 20, left: 0 }]);
    for (const formato of ["jpeg", "png", "webp"] as const) {
      const original = await deitada.clone().withMetadata({ orientation: 6 }).withExifMerge(COM_LOCAL).withXmp(XMP).toFormat(formato).toBuffer();
      const antes = await sharp(original).metadata();
      expect(antes.orientation).toBe(6);
      expect(antes.exif!.includes("Celular Secreto")).toBe(true);
      expect(antes.xmp!.includes("GPSLatitude")).toBe(true);

      const guardada = await abrir(await guardarFoto(ana.id, { para: "capa" }, original));
      const depois = await sharp(guardada).metadata();
      expect(depois).toMatchObject({ width: 40, height: 60 });
      for (const dado of ["exif", "xmp", "iptc", "icc", "orientation", "comments"] as const) expect(depois[dado], dado).toBeUndefined();
      for (const marca of ["Exif", "GPS", "Secreto", "http://ns.adobe.com"]) expect(guardada.includes(marca), marca).toBe(false);
      const { data, info } = await sharp(guardada).raw().toBuffer({ resolveWithObject: true });
      const ponto = (x: number) => [...data.subarray((30 * info.width + x) * info.channels).subarray(0, 3)];
      expect(ponto(35)[0], "vermelho à direita").toBeGreaterThan(200);
      expect(ponto(5)[2], "azul à esquerda").toBeGreaterThan(200);
    }
  });

  it("recusa outros formatos pelo conteúdo", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic0000mif1heic")]);
    const recusados = [
      svg, await lisa().gif().toBuffer(), await lisa().tiff().toBuffer(), await lisa().avif().toBuffer(),
      Buffer.from("<html>oi</html>"), Buffer.from("%PDF-1.7"), Buffer.alloc(0), Buffer.alloc(100),
    ];
    for (const bytes of recusados) {
      await expect(guardarFoto(ana.id, { para: "capa" }, bytes)).rejects.toThrow(/JPEG, PNG ou WebP/);
    }
    await expect(guardarFoto(ana.id, { para: "capa" }, heic)).rejects.toThrow(/HEIC.*JPEG/);
    expect(await guardadas(ana.loja)).toEqual([]);
  });

  it("recusa foto com defeito, pesada demais ou com pontos demais", async () => {
    const boa = await lisa(400, 400).composite([{ input: await lisa(100, 100, "#00ff00").png().toBuffer() }]).jpeg().toBuffer();
    for (const ruim of [boa.subarray(0, boa.length / 2), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.from("<svg/>")])]) {
      const erro = await guardarFoto(ana.id, { para: "capa" }, ruim).catch((e) => e);
      expect(erro).toBeInstanceOf(ErroParaPessoa);
      expect(erro.message).toMatch(/incompleto ou com defeito/);
    }
    await expect(guardarFoto(ana.id, { para: "capa" }, Buffer.alloc(TAMANHO_MAXIMO_FOTO + 1))).rejects.toThrow(/passa de 8 MB/);
    const bomba = await lisa(10_000, 5_001).png().toBuffer();
    expect(bomba.length).toBeLessThan(TAMANHO_MAXIMO_FOTO);
    await expect(guardarFoto(ana.id, { para: "capa" }, bomba)).rejects.toThrow(/megapixels/);
    expect(await guardadas(ana.loja)).toEqual([]);
  });

  it("apaga a foto anterior de cada lugar sem mexer nas outras", async () => {
    const foto = await jpeg();
    const produto = { para: "produto", produtoId: ana.produto } as const;
    const [capa, perfil, primeira, daBia] = [
      await guardarFoto(ana.id, { para: "capa" }, foto), await guardarFoto(ana.id, { para: "perfil" }, foto),
      await guardarFoto(ana.id, produto, foto), await guardarFoto(bia.id, { para: "capa" }, foto),
    ];
    const segunda = await guardarFoto(ana.id, produto, foto);
    expect(await lerFoto(idDe(primeira))).toBeUndefined();
    expect((await guardadas(ana.loja)).sort()).toEqual([capa, perfil, segunda].sort());
    expect(await lerLoja(ana.loja)).toMatchObject({ fotoCapa: capa, fotoPerfil: perfil });

    const capaNova = await guardarFoto(ana.id, { para: "capa" }, foto);
    expect((await guardadas(ana.loja)).sort()).toEqual([capaNova, perfil, segunda].sort());
    expect(await guardadas(bia.loja)).toEqual([daBia]);
  });

  it("só apaga foto guardada por esta loja", async () => {
    const foto = await jpeg();
    const daBia = await guardarFoto(bia.id, { para: "capa" }, foto);
    for (const anterior of ["/demonstracao/pipoca-doce.jpg", daBia]) {
      await banco.update(produtos).set({ foto: anterior }).where(eq(produtos.id, ana.produto));
      const nova = await guardarFoto(ana.id, { para: "produto", produtoId: ana.produto }, foto);
      expect((await lerProduto(ana.produto)).foto).toBe(nova);
      expect(await guardadas(bia.loja)).toEqual([daBia]);
    }
  });

  it("produto de outra pessoa responde igual a produto que não existe", async () => {
    const foto = await jpeg();
    for (const produtoId of [bia.produto, randomUUID(), "bolo", "' or 1=1 --"]) {
      await expect(guardarFoto(ana.id, { para: "produto", produtoId }, foto)).rejects.toThrow(new ErroParaPessoa("Não achei esse produto na sua loja."));
    }
    expect((await lerProduto(bia.produto)).foto).toBeNull();
    expect([...await guardadas(ana.loja), ...await guardadas(bia.loja)]).toEqual([]);
  });

  it("explica quando falta a loja ou o produto está arquivado", async () => {
    const foto = await jpeg();
    const semLoja = await novoDono(false);
    for (const alvo of [{ para: "capa" }, { para: "perfil" }, { para: "produto", produtoId: ana.produto }] as const) {
      await expect(guardarFoto(semLoja.id, alvo, foto)).rejects.toThrow(new ErroParaPessoa("Você ainda não tem loja. Crie a loja primeiro."));
    }
    await banco.update(produtos).set({ arquivadoEm: new Date() }).where(eq(produtos.id, ana.produto));
    await expect(guardarFoto(ana.id, { para: "produto", produtoId: ana.produto }, foto)).rejects.toThrow(/arquivado/);
    expect(await guardadas(ana.loja)).toEqual([]);
  });

  it("trocas simultâneas não deixam foto sobrando", async () => {
    const foto = await jpeg();
    for (const alvo of [{ para: "produto", produtoId: ana.produto }, { para: "capa" }] as const) {
      await banco.delete(fotos).where(eq(fotos.lojaId, ana.loja));
      await Promise.all(Array.from({ length: 8 }, () => guardarFoto(ana.id, alvo, foto)));
      const atual = alvo.para === "capa" ? (await lerLoja(ana.loja)).fotoCapa : (await lerProduto(ana.produto)).foto;
      expect(await guardadas(ana.loja)).toEqual([atual]);
    }
  });

  it("limita a fila e volta a aceitar depois", async () => {
    const foto = await jpeg();
    const respostas = await Promise.allSettled(Array.from({ length: 14 }, () => guardarFoto(ana.id, { para: "capa" }, foto)));
    const recusadas = respostas.filter((r) => r.status === "rejected");
    expect(recusadas).toHaveLength(3);
    expect(recusadas[0].reason.message).toMatch(/muitas fotos/);
    await guardarFoto(ana.id, { para: "capa" }, foto);
    expect(await guardadas(ana.loja)).toHaveLength(1);
  });
});

describe("rota da foto", () => {
  const pedir = (arquivo: string, headers?: HeadersInit) =>
    GET(new Request(`http://localhost:3000/fotos/${arquivo}`, { headers }), { params: Promise.resolve({ arquivo }) });

  it("entrega a foto, responde 304 e some quando a conta é apagada", async () => {
    const caminho = await guardarFoto(ana.id, { para: "capa" }, await jpeg());
    const arquivo = caminho.slice("/fotos/".length);
    const resposta = await pedir(arquivo);
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("content-type")).toBe("image/jpeg");
    expect(resposta.headers.get("cache-control")).toBe("public, max-age=604800");
    expect(Buffer.from(await resposta.arrayBuffer()).equals(await abrir(caminho))).toBe(true);

    const mesma = { "if-none-match": resposta.headers.get("etag")! };
    const repetida = await pedir(arquivo, mesma);
    expect([repetida.status, await repetida.text()]).toEqual([304, ""]);

    await banco.delete(user).where(eq(user.id, ana.id));
    expect((await pedir(arquivo, mesma)).status).toBe(404);
  });

  it("entrega os tamanhos que a tela pede, e eles somem junto com a foto", async () => {
    const src = await guardarFoto(ana.id, { para: "capa" }, await jpeg(lisa(2000, 1000)));
    const caminhos = [256, 384, 828, 1200].map((width) => enderecoDaFoto({ src, width }));
    const largura = async (caminho: string) => {
      const resposta = await pedir(caminho.slice("/fotos/".length));
      const { format, width } = await sharp(await resposta.arrayBuffer()).metadata();
      return [resposta.headers.get("content-type"), format, width];
    };
    expect(await Promise.all(caminhos.map(largura))).toEqual([
      ["image/webp", "webp", 384], ["image/webp", "webp", 384], ["image/webp", "webp", 828], ["image/jpeg", "jpeg", 1200],
    ]);
    await guardarFoto(ana.id, { para: "capa" }, await jpeg());
    for (const caminho of caminhos) expect((await pedir(caminho.slice("/fotos/".length))).status, caminho).toBe(404);
  });

  it("responde 404 para qualquer outro nome", async () => {
    const id = idDe(await guardarFoto(ana.id, { para: "capa" }, await jpeg()));
    for (const nome of [`${randomUUID()}.jpg`, id, `${id}.png`, `${id}.jpg.jpg`, `${id}.webp`, `${id}-640.webp`, `${id}-384.jpg`, ` ${id}.jpg`, `${id.toUpperCase()}.jpg`, `${"-".repeat(36)}.jpg`, "../segredo.jpg", ".jpg", ""]) {
      const resposta = await pedir(nome);
      expect(resposta.status, nome).toBe(404);
      expect(resposta.headers.get("cache-control")).toBe("no-store");
    }
  });
});

describe("endereços públicos", () => {
  it.each([
    "0.0.0.0", "0.1.2.3", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.127.255.255", "127.0.0.1", "127.8.8.8", "169.254.169.254",
    "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.0.2.1", "192.88.99.1", "192.168.1.1", "198.18.0.1", "198.19.255.255",
    "198.51.100.1", "203.0.113.1", "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255",
    "::", "::1", "::127.0.0.1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "::ffff:808:808", "64:ff9b::a00:1", "64:ff9b::808:808", "64:ff9b:1::1", "100::1",
    "2001::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001:10::1", "2001:20::1", "2001:db8::1", "2002:7f00:1::", "2002:808:808::1",
    "3fff::1", "3fff:fff::1", "4000::1", "5f00::1", "fc00::1", "fd12:3456::1", "fe80::1", "fe80::1%eth0", "2606:4700::1%eth0", "fec0::1", "ff02::1",
    "", "localhost", "8.8.8", "8.8.8.8.8", "0x7f000001", "2130706433",
  ])("recusa %s", (ip) => expect(enderecoPublico(ip)).toBe(false));

  it.each([
    "1.1.1.1", "8.8.8.8", "9.255.255.255", "11.0.0.1", "100.63.255.255", "100.128.0.1", "126.0.0.1", "128.0.0.1", "169.253.0.1", "172.15.0.1", "172.32.0.1",
    "192.167.0.1", "192.169.0.1", "198.17.0.1", "198.20.0.1", "223.255.255.255",
    "2001:200::1", "2001:4860:4860::8888", "2003::1", "2606:4700:4700::1111", "2804:14c::1", "2a00:1450:4001::1", "3ffe::1",
  ])("aceita %s", (ip) => expect(enderecoPublico(ip)).toBe(true));
});

describe("baixar imagem", () => {
  const PUBLICO = "93.184.215.14";
  let servidor: Server;
  let atender: RequestListener;
  let pedidos: { host?: string; url?: string; headers: Record<string, unknown> }[];

  beforeAll(async () => {
    servidor = createServer((pedido, resposta) => {
      pedidos.push({ host: pedido.headers.host?.split(":")[0], url: pedido.url, headers: pedido.headers });
      atender(pedido, resposta);
    });
    await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", pronto));
    rede.porta = (servidor.address() as AddressInfo).port;
  });
  beforeEach(() => {
    pedidos = [];
    rede.conectados = [];
    rede.dns = {
      "fotos.exemplo": [PUBLICO], "outro.exemplo": ["2606:4700::1", "1.1.1.1"], "interno.exemplo": ["10.0.0.5"],
      "misturado.exemplo": [PUBLICO, "127.0.0.1"], "seis.exemplo": ["::1"], "nat64.exemplo": ["64:ff9b::7f00:1"], "vazio.exemplo": [],
    };
    atender = (_, r) => r.end("foto");
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => { servidor.closeAllConnections(); servidor.close(); });

  it("baixa de endereço público, sem mandar nada da pessoa", async () => {
    const foto = await jpeg();
    atender = (_, r) => r.end(foto);
    expect(Buffer.from(await baixarImagem("https://fotos.exemplo:443/bolo.jpg?tamanho=1#topo")).equals(foto)).toBe(true);
    expect(rede.conectados).toEqual([PUBLICO]);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ host: "fotos.exemplo", url: "/bolo.jpg?tamanho=1" });
    expect(Object.keys(pedidos[0].headers).sort()).toEqual(["accept", "connection", "host", "user-agent"]);
  });

  it.each([
    "", "bolo.jpg", "http://fotos.exemplo/a.jpg", "ftp://fotos.exemplo/a.jpg", "file:///etc/passwd", "data:image/png;base64,AAAA", "//fotos.exemplo/a.jpg",
    "https://fotos.exemplo:8443/a.jpg", "https://fotos.exemplo:80/a.jpg", "https://ana:senha@fotos.exemplo/a.jpg", "https://ana@fotos.exemplo/a.jpg",
    "https://127.0.0.1/a.jpg", "https://8.8.8.8/a.jpg", "https://[::1]/a.jpg", "https://[2606:4700::1]/a.jpg", "https://2130706433/", "https://0x7f.1/", "https://127.1/", "https://127.0.0.1./",
    "https://localhost/a.jpg", "https://localhost./a.jpg", "https://interno.exemplo/a.jpg", "https://misturado.exemplo/a.jpg",
    "https://seis.exemplo/a.jpg", "https://nat64.exemplo/a.jpg", "https://vazio.exemplo/a.jpg",
  ])("recusa %s sem conectar", async (endereco) => {
    await expect(baixarImagem(endereco)).rejects.toBeInstanceOf(ErroParaPessoa);
    expect(rede.conectados).toEqual([]);
    expect(pedidos).toEqual([]);
  });

  it("nome interno e nome que não existe dão a mesma resposta", async () => {
    const mensagem = (endereco: string) => baixarImagem(endereco).catch((e) => e.message);
    const interno = await mensagem("https://interno.exemplo/");
    expect(interno).toBe(await mensagem("https://nao-existe.invalid/"));
    expect(interno).not.toMatch(/10\.0\.0\.5|ENOTFOUND|interno/);
  });

  it("segue até 3 redirecionamentos e confere cada um", async () => {
    const passos = (n: number): RequestListener => (p, r) => {
      const atual = Number(p.url!.slice(1)) || 0;
      if (atual < n) r.writeHead(302, { location: atual % 2 ? `/${atual + 1}` : `https://outro.exemplo/${atual + 1}` }).end();
      else r.end("chegou");
    };
    atender = passos(3);
    expect(Buffer.from(await baixarImagem("https://fotos.exemplo/0")).toString()).toBe("chegou");
    expect(pedidos.map((p) => p.host)).toEqual(["fotos.exemplo", "outro.exemplo", "outro.exemplo", "outro.exemplo"]);

    pedidos = [];
    atender = passos(4);
    await expect(baixarImagem("https://fotos.exemplo/0")).rejects.toThrow(/desvios demais/);
    expect(pedidos).toHaveLength(4);
  });

  it.each(["http://fotos.exemplo/b", "https://127.0.0.1/", "https://interno.exemplo/", "https://localhost/", "https://fotos.exemplo:22/", "https://a:b@fotos.exemplo/", "file:///etc/passwd"])(
    "não segue redirecionamento para %s",
    async (location) => {
      atender = (_, r) => r.writeHead(301, { location }).end();
      await expect(baixarImagem("https://fotos.exemplo/a")).rejects.toBeInstanceOf(ErroParaPessoa);
      expect(pedidos).toHaveLength(1);
    },
  );

  it("se o DNS mudar no meio do caminho, a conexão nova é conferida de novo", async () => {
    atender = (_, r) => {
      rede.dns["fotos.exemplo"] = ["127.0.0.1"];
      r.writeHead(302, { location: "/b" }).end();
    };
    await expect(baixarImagem("https://fotos.exemplo/a")).rejects.toThrow(/Não consegui baixar/);
    expect(rede.conectados).toEqual([PUBLICO]);
    expect(pedidos).toHaveLength(1);
  });

  it("corta imagem grande demais, avisando o tamanho ou não", async () => {
    atender = (_, r) => r.writeHead(200, { "content-length": TAMANHO_MAXIMO_FOTO + 1 }).write("a");
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/passa de 8 MB/);

    let enviados = 0;
    atender = (_, r) => {
      const pedaco = Buffer.alloc(256 * 1024);
      const mandar = () => { while (!r.destroyed && enviados < 100 * 1024 * 1024) { enviados += pedaco.length; if (!r.write(pedaco)) return r.once("drain", mandar); } };
      mandar();
    };
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/passa de 8 MB/);
    expect(enviados).toBeLessThan(40 * 1024 * 1024);
  });

  it("explica página, erro do site e conexão que cai", async () => {
    atender = (_, r) => r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<html>");
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/abre uma página/);
    atender = (_, r) => r.writeHead(403).end();
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/não entregou a imagem/);
    atender = (p) => p.socket.destroy();
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/Não consegui baixar/);
    atender = (p, r) => { r.writeHead(200, { "content-length": 100 }).write("a"); setTimeout(() => p.socket.destroy(), 20); };
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/Não consegui baixar/);
  });

  it("desiste no prazo, mesmo com o site mandando aos poucos", async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const prazo = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => real(150));
    atender = (_, r) => { const pinga = setInterval(() => r.write("a"), 20); r.on("close", () => clearInterval(pinga)); };
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/demorou demais/);
    atender = () => {};
    await expect(baixarImagem("https://fotos.exemplo/")).rejects.toThrow(/demorou demais/);
    expect(prazo).toHaveBeenCalledWith(15_000);
  });
});
