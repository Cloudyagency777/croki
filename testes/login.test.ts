import { decodeJwt } from "jose";
import { afterAll, describe, expect, it } from "vitest";
import { pool } from "@/banco";
import { VERSAO_TERMOS } from "@/legal";
import { auth, RECURSO_LOJA } from "@/login";
import { desconectarIA, listarIAs, permissoesAtuais } from "@/login/ias-conectadas";
import { CONTINUAR, ESCREVER, LER, permissoesConcedidas } from "@/login/permissoes";
import { chamar, conectar, criarConta, registrarIA, RETORNO, trocar } from "./ajudantes";

afterAll(() => pool.end());

describe("conta", () => {
  it("recusa conta sem aceite da versão atual dos termos", async () => {
    expect((await criarConta({})).resposta.status).toBe(400);
    expect((await criarConta({ termosVersao: "2000-01-01" })).resposta.status).toBe(400);
  });

  it("registra versão e data do aceite, sem deixar a pessoa escolher a data", async () => {
    const { resposta, usuario } = await criarConta();
    expect(resposta.status).toBe(200);
    const { rows } = await pool.query(
      `select termos_versao, termos_aceitos_em from "user" where id = $1`, [usuario.id]);
    expect(rows[0].termos_versao).toBe(VERSAO_TERMOS);
    expect(rows[0].termos_aceitos_em).toBeInstanceOf(Date);
  });
});

describe("conexão de uma IA", () => {
  it("nunca concede permissão que não foi pedida", () => {
    expect(permissoesConcedidas([LER], "completo")).toEqual([LER]);
    expect(permissoesConcedidas([CONTINUAR, LER, ESCREVER], "leitura")).toEqual([CONTINUAR, LER]);
  });

  it("publica os endereços que a IA precisa e exige PKCE", async () => {
    const dados = await auth.api.getOAuthServerConfig();
    expect(dados.code_challenge_methods_supported).toEqual(["S256"]);
    expect(dados.registration_endpoint).toBeTruthy();
    expect(dados.client_id_metadata_document_supported).toBe(true);
    expect(dados.scopes_supported).toEqual(expect.arrayContaining([LER, ESCREVER]));
  });

  it("quem não entrou vai para a página de entrar", async () => {
    const { dados: ia } = await registrarIA();
    const pedido = new URLSearchParams({
      response_type: "code", client_id: ia.client_id, redirect_uri: RETORNO, scope: LER,
      code_challenge: "x".repeat(43), code_challenge_method: "S256",
    });
    const ida = await chamar(`/oauth2/authorize?${pedido}`);
    expect(ida.headers.get("location")).toContain("/entrar?");
  });

  it("acesso só de leitura não dá escrita e só vale para o conector da loja", async () => {
    const { cookie, usuario } = await criarConta();
    const { ia, volta, campos } = await conectar(cookie, `${CONTINUAR} ${LER}`);
    expect(volta.searchParams.get("state")).toBe("abc");

    const resposta = await trocar(campos);
    const acesso = await resposta.json();
    expect(resposta.status, JSON.stringify(acesso)).toBe(200);
    const conteudo = decodeJwt(acesso.access_token);
    expect(String(conteudo.scope).split(" ")).not.toContain(ESCREVER);
    expect(String(conteudo.scope).split(" ")).toContain(LER);
    expect([conteudo.aud].flat()).toEqual([RECURSO_LOJA]);
    expect(conteudo.sub).toBe(usuario.id);

    // Nem pedindo de novo na renovação.
    const ampliar = await trocar({
      grant_type: "refresh_token", refresh_token: acesso.refresh_token, client_id: ia.client_id,
      scope: `${LER} ${ESCREVER}`, resource: RECURSO_LOJA,
    });
    expect(ampliar.status).toBe(400);
  });

  it("código só pode ser usado uma vez", async () => {
    const { cookie } = await criarConta();
    const { campos } = await conectar(cookie, LER);
    expect((await trocar(campos)).status).toBe(200);
    expect((await trocar(campos)).status).toBeGreaterThanOrEqual(400);
  });

  it("negar não dá acesso nenhum", async () => {
    const { cookie, usuario } = await criarConta();
    const { volta } = await conectar(cookie, LER, false);
    expect(volta.searchParams.get("error")).toBe("access_denied");
    expect(volta.searchParams.has("code")).toBe(false);
    expect(await listarIAs(usuario.id)).toEqual([]);
  });

  it("tirar o acesso impede a IA de continuar, sem afetar outra pessoa", async () => {
    const a = await criarConta();
    const b = await criarConta();
    const { ia, campos } = await conectar(a.cookie, `${CONTINUAR} ${LER} ${ESCREVER}`);
    const acesso = await (await trocar(campos)).json();
    expect(await permissoesAtuais(a.usuario.id, ia.client_id)).toContain(ESCREVER);

    await desconectarIA(b.usuario.id, ia.client_id);
    expect(await listarIAs(a.usuario.id)).toHaveLength(1);

    await desconectarIA(a.usuario.id, ia.client_id);
    expect(await permissoesAtuais(a.usuario.id, ia.client_id)).toEqual([]);
    const renovar = await trocar({
      grant_type: "refresh_token", refresh_token: acesso.refresh_token, client_id: ia.client_id, resource: RECURSO_LOJA,
    });
    expect(renovar.status).toBeGreaterThanOrEqual(400);
  });

  it("recusa endereço de retorno sem HTTPS", async () => {
    expect((await registrarIA("http://golpe.exemplo.com/x")).status).toBe(400);
  });
});

describe("tabelas da loja", () => {
  it("o banco recusa preço zerado e apelido inválido", async () => {
    const { usuario } = await criarConta();
    const loja = (apelido: string) => pool.query(
      "insert into lojas (dono_id, apelido, nome, cidade, uf) values ($1,$2,'Loja','Belo Horizonte','MG') returning id",
      [usuario.id, apelido]);
    await expect(loja("Com Espaço")).rejects.toThrow(/lojas_apelido_valido/);
    const { rows } = await loja("pipoca-da-ana");
    await expect(pool.query("insert into produtos (loja_id, nome, preco_centavos) values ($1,'Pipoca',0)", [rows[0].id]))
      .rejects.toThrow(/produtos_preco_valido/);
  });
});
