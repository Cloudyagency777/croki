import { lookup } from "node:dns";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { banco } from "../banco";
import { fotos, lojas, produtos } from "../banco/tabelas";
import { ErroParaPessoa } from "../erros";
import type { Largura } from "./tamanhos-da-foto";

export type AlvoDaFoto = { para: "produto"; produtoId: string } | { para: "capa" } | { para: "perfil" };
export const TAMANHO_MAXIMO_FOTO = 8 * 1024 * 1024;

const LADO_MAXIMO = 1200;
/** Cabe a foto de 50 megapixels dos celulares atuais. Acima disso, um arquivo pequeno poderia ocupar a memória toda. */
const PONTOS_MAXIMOS = 50_000_000;
const ESPERA_MAXIMA = 10;
const PRAZO_BAIXAR = 15_000;
const REDIRECIONAMENTOS = 3;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FOTO_GUARDADA = /^\/fotos\/([0-9a-f-]{36})\.jpg$/;

const grandeDemais = () => new ErroParaPessoa(`A foto passa de ${TAMANHO_MAXIMO_FOTO / 1024 / 1024} MB. Mande uma versão menor.`);

/** A hospedagem é compartilhada: poucas tarefas por vez, as outras esperam numa fila curta. */
function vagas(total: number) {
  let livres = total;
  const fila: (() => void)[] = [];
  return async <T>(tarefa: () => Promise<T>): Promise<T> => {
    if (livres > 0) livres--;
    else if (fila.length < ESPERA_MAXIMA) await new Promise<void>((entrar) => fila.push(entrar));
    else throw new ErroParaPessoa("Chegaram muitas fotos ao mesmo tempo. Tente de novo em instantes.");
    try {
      return await tarefa();
    } finally {
      const proxima = fila.shift();
      if (proxima) proxima();
      else livres++;
    }
  };
}
// Uma por vez: uma imagem enorme feita de propósito chega a ocupar 600 MB enquanto é reduzida.
const aoReduzir = vagas(1);
const aoBaixar = vagas(4);

/** Olha o começo do arquivo antes de abrir: os outros formatos (SVG, GIF, TIFF) nem chegam ao leitor de imagens. */
function conferirTipo(bytes: Buffer) {
  const texto = (inicio: number, fim: number) => bytes.toString("latin1", inicio, fim);
  if (texto(0, 3) === "\xff\xd8\xff") return;
  if (texto(0, 8) === "\x89PNG\r\n\x1a\n") return;
  if (texto(0, 4) === "RIFF" && texto(8, 12) === "WEBP") return;
  if (texto(4, 8) === "ftyp" && /^(he[iv]|mif1|msf1)/.test(texto(8, 12))) {
    throw new ErroParaPessoa("Essa foto está em HEIC, o formato do iPhone, que o Croki não abre. Mande a foto em JPEG.");
  }
  throw new ErroParaPessoa("Esse arquivo não é uma foto que o Croki abre. Mande em JPEG, PNG ou WebP.");
}

async function reduzir(bytes: Uint8Array) {
  try {
    // "error": o padrão do sharp recusa fotos boas de alguns celulares por causa de um aviso sem importância.
    // Os dados do aparelho (local, data, modelo) só iriam junto se fosse pedido, com withMetadata e parecidos. Não pedir.
    const dados = await sharp(bytes, { autoOrient: true, failOn: "error", limitInputPixels: PONTOS_MAXIMOS })
      .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 80, mozjpeg: true })
      .timeout({ seconds: 20 })
      .toBuffer();
    // Os tamanhos da tela saem da foto já reduzida: a original ocuparia a memória de novo.
    const paraTela = (width: Largura) => sharp(dados).resize({ width, withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
    return { dados, largura384: await paraTela(384), largura828: await paraTela(828) };
  } catch (erro) {
    if (/pixel limit/.test(String(erro))) {
      throw new ErroParaPessoa(`A foto passa de ${PONTOS_MAXIMOS / 1_000_000} megapixels. Mande uma versão menor.`);
    }
    throw new ErroParaPessoa("Não consegui abrir essa foto. O arquivo parece incompleto ou com defeito. Mande de novo ou use outra foto.");
  }
}

/** Reduz, tira os dados do aparelho, guarda e troca a foto antiga. Devolve o caminho: /fotos/<id>.jpg */
export async function guardarFoto(donoId: string, alvo: AlvoDaFoto, bytes: Uint8Array): Promise<string> {
  if (bytes.byteLength > TAMANHO_MAXIMO_FOTO) throw grandeDemais();
  conferirTipo(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  const reduzida = await aoReduzir(() => reduzir(bytes));

  return banco.transaction(async (tx) => {
    // Quem chega depois espera aqui e já encontra a foto nova como anterior. Assim nenhuma fica guardada sem uso.
    const [loja] = await tx.select().from(lojas).where(eq(lojas.donoId, donoId)).for("no key update");
    if (!loja) throw new ErroParaPessoa("Você ainda não tem loja. Crie a loja primeiro.");

    const guardar = async () => {
      const [{ id }] = await tx.insert(fotos).values({ lojaId: loja.id, ...reduzida }).returning({ id: fotos.id });
      return `/fotos/${id}.jpg`;
    };
    let anterior: string | null;
    let caminho: string;
    if (alvo.para === "produto") {
      const [produto] = UUID.test(alvo.produtoId)
        ? await tx.select().from(produtos).where(and(eq(produtos.id, alvo.produtoId), eq(produtos.lojaId, loja.id))).for("no key update")
        : [];
      if (!produto) throw new ErroParaPessoa("Não achei esse produto na sua loja.");
      if (produto.arquivadoEm) throw new ErroParaPessoa("Esse produto está arquivado. Tire do arquivo antes de trocar a foto.");
      anterior = produto.foto;
      caminho = await guardar();
      await tx.update(produtos).set({ foto: caminho }).where(eq(produtos.id, produto.id));
    } else {
      const campo = alvo.para === "capa" ? "fotoCapa" : "fotoPerfil";
      anterior = loja[campo];
      caminho = await guardar();
      await tx.update(lojas).set({ [campo]: caminho }).where(eq(lojas.id, loja.id));
    }

    const antiga = anterior?.match(FOTO_GUARDADA)?.[1];
    if (antiga) await tx.delete(fotos).where(and(eq(fotos.id, antiga), eq(fotos.lojaId, loja.id)));
    return caminho;
  });
}

// Faixas que não são da internet pública: https://www.iana.org/assignments/iana-ipv4-special-registry (e ipv6).
const reservados = new BlockList();
for (const [rede, tamanho] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) reservados.addSubnet(rede, tamanho, "ipv4");
// 2001::/23 inclui Teredo; 2002::/16 é 6to4. Os dois escondem um IPv4 dentro.
for (const [rede, tamanho] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) {
  reservados.addSubnet(rede, tamanho, "ipv6");
}
/** NAT64, IPv4 mapeado, loopback e redes locais ficam todos fora desta faixa. */
const publicosIpv6 = new BlockList();
publicosIpv6.addSubnet("2000::", 3, "ipv6");

export function enderecoPublico(ip: string): boolean {
  if (ip.includes("%")) return false;
  const versao = isIP(ip);
  if (versao === 4) return !reservados.check(ip, "ipv4");
  return versao === 6 && publicosIpv6.check(ip, "ipv6") && !reservados.check(ip, "ipv6");
}

/** A conexão usa exatamente os endereços conferidos aqui. Conferir antes, à parte, deixaria o DNS responder outra coisa depois. */
const soPublico: LookupFunction = (nome, opcoes, responder) => {
  lookup(nome, { all: true }, (erro, enderecos) => {
    if (erro) return responder(erro, "");
    if (!enderecos.length || !enderecos.every((e) => enderecoPublico(e.address))) return responder(new Error("endereço recusado"), "");
    if (opcoes.all) responder(null, enderecos);
    else responder(null, enderecos[0].address, enderecos[0].family);
  });
};

function conferirEndereco(endereco: string, base?: URL): URL {
  const url = URL.parse(endereco, base);
  if (url?.protocol !== "https:") throw new ErroParaPessoa("O endereço da imagem precisa começar com https://");
  if (url.port || url.username || url.password || isIP(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new ErroParaPessoa("Esse endereço de imagem não é aceito. Use o endereço comum de um site, sem número de porta, senha ou IP.");
  }
  return url;
}

const pedir = (url: URL, signal: AbortSignal) =>
  new Promise<IncomingMessage>((receber, falhar) => {
    // agent: false abre uma conexão nova. Uma reaproveitada poderia não ter passado pela conferência.
    request(url, { agent: false, lookup: soPublico, signal, headers: { accept: "image/jpeg, image/png, image/webp", "user-agent": "Croki" } })
      .on("response", receber).on("error", falhar).on("close", () => falhar(new Error("fechou sem responder"))).end();
  });

async function baixar(endereco: string, prazo: AbortSignal): Promise<Buffer> {
  let url = conferirEndereco(endereco);
  for (let desvios = 0; desvios <= REDIRECIONAMENTOS; desvios++) {
    const resposta = await pedir(url, prazo);
    try {
      const { location } = resposta.headers;
      if ([301, 302, 303, 307, 308].includes(resposta.statusCode!) && location) {
        url = conferirEndereco(location, url);
        continue;
      }
      if (resposta.statusCode !== 200) throw new ErroParaPessoa("O site não entregou a imagem. Confira se o endereço abre sem pedir login.");
      if (resposta.headers["content-type"]?.startsWith("text/html")) {
        throw new ErroParaPessoa("Esse endereço abre uma página, não uma imagem. Mande o endereço direto da foto.");
      }
      if (Number(resposta.headers["content-length"]) > TAMANHO_MAXIMO_FOTO) throw grandeDemais();
      const partes: Buffer[] = [];
      let total = 0;
      for await (const parte of resposta) {
        total += parte.length;
        if (total > TAMANHO_MAXIMO_FOTO) throw grandeDemais();
        partes.push(parte);
      }
      return Buffer.concat(partes);
    } finally {
      resposta.destroy();
    }
  }
  throw new ErroParaPessoa("Esse endereço passa por desvios demais. Mande o endereço direto da foto.");
}

/** Baixa uma imagem de fora com segurança. Só https e endereço público. */
export async function baixarImagem(endereco: string): Promise<Uint8Array> {
  return aoBaixar(async () => {
    const prazo = AbortSignal.timeout(PRAZO_BAIXAR);
    try {
      return await baixar(endereco, prazo);
    } catch (erro) {
      if (erro instanceof ErroParaPessoa) throw erro;
      if (prazo.aborted) throw new ErroParaPessoa("O site demorou demais para entregar a imagem. Tente de novo ou mande a foto de outro jeito.");
      // A mesma resposta para nome que não existe e para endereço interno: não conta nada sobre a rede.
      throw new ErroParaPessoa("Não consegui baixar a imagem desse endereço. Confira se ele abre no navegador, sem pedir login.");
    }
  });
}

/** Foto para a rota pública, inteira ou em uma das larguras prontas. */
export async function lerFoto(id: string, largura?: Largura): Promise<Buffer | undefined> {
  if (!UUID.test(id)) return undefined;
  const [foto] = await banco.select({ dados: largura ? fotos[`largura${largura}`] : fotos.dados }).from(fotos).where(eq(fotos.id, id));
  return foto?.dados;
}
