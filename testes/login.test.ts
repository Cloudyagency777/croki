import { decodeJwt } from "jose";
import { afterAll, describe, expect, it } from "vitest";
import { pool } from "@/banco";
import { VERSAO_TERMOS } from "@/legal";
import { auth, RECURSO_LOJA } from "@/login";
import { desconectarIA, listarIAs, permissoesAtuais } from "@/login/ias-conectadas";
import { CONTINUAR, ESCREVER, LER, permissoesConcedidas } from "@/login/permissoes";
import { aceitarTermos } from "@/login/aceite";
import { chamar, conectar, criarConta, registrarIA, renovar, RETORNO, trocar } from "./ajudantes";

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

  it("aceite novo só vale com a caixa marcada e para a versão que a pessoa leu, e aparece logo na sessão", async () => {
    const { cookie, usuario } = await criarConta();
    const versao = async () => (await (await chamar("/get-session", undefined, cookie)).json()).user.termosVersao;
    await pool.query(`update "user" set termos_versao = 'antiga', termos_aceitos_em = '2020-01-01' where id = $1`, [usuario.id]);
    expect(await versao()).toBe("antiga");

    expect(await aceitarTermos(usuario.id, VERSAO_TERMOS, false)).toBe(false);
    expect(await aceitarTermos(usuario.id, "antiga", true)).toBe(false);
    expect(await versao()).toBe("antiga");

    // Nem por fora do painel, o que deixaria a data velha.
    const porFora = await chamar("/update-user", { termosVersao: VERSAO_TERMOS }, cookie);
    expect(porFora.status).toBe(400);
    expect(await versao()).toBe("antiga");

    expect(await aceitarTermos(usuario.id, VERSAO_TERMOS, true)).toBe(true);
    expect(await versao()).toBe(VERSAO_TERMOS);
    const { rows } = await pool.query(`select termos_aceitos_em from "user" where id = $1`, [usuario.id]);
    expect(rows[0].termos_aceitos_em.getFullYear()).toBeGreaterThan(2020);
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
    // Sem offline_access aqui, as IAs não pediriam a renovação e o login venceria em horas.
    expect(dados.scopes_supported).toEqual(expect.arrayContaining(["offline_access", LER, ESCREVER]));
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

describe("tempo de conexão", () => {
  const TUDO = `${CONTINUAR} ${LER} ${ESCREVER}`;
  const DIA = 24 * 60 * 60 * 1000;

  /** Pessoa nova com uma IA conectada. */
  async function conectada(permitidas = TUDO) {
    const conta = await criarConta();
    const { ia, campos } = await conectar(conta.cookie, permitidas);
    const acesso = await (await trocar(campos)).json();
    return { ...conta, ia: ia.client_id as string, acesso };
  }
  const chaves = async (usuarioId: string) => (await pool.query(
    "select expires_at, revoked from oauth_refresh_token where user_id = $1 order by created_at, revoked nulls last", [usuarioId])).rows;

  it("cada acesso vale 12 horas e cada renovação dá mais um ano", async () => {
    const { usuario, ia, acesso } = await conectada();
    expect(acesso.expires_in).toBe(12 * 60 * 60);
    await pool.query("update oauth_refresh_token set expires_at = now() at time zone 'utc' + interval '1 day' where user_id = $1", [usuario.id]);
    const nova = await renovar(ia, acesso.refresh_token);
    expect(nova.status).toBe(200);
    const [ativa] = (await chaves(usuario.id)).filter((c) => !c.revoked);
    expect(ativa.expires_at.getTime() - Date.now()).toBeGreaterThan(364 * DIA);
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([CONTINUAR, LER, ESCREVER]);
  });

  it("chave vencida não renova e a IA deixa de valer", async () => {
    const { usuario, ia, acesso } = await conectada();
    await pool.query("update oauth_refresh_token set expires_at = '2020-01-01' where user_id = $1", [usuario.id]);
    expect((await renovar(ia, acesso.refresh_token)).status).toBe(400);
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([]);
    expect(await listarIAs(usuario.id)).toEqual([]);
  });

  it("renovações repetidas ou ao mesmo tempo recebem a mesma resposta", async () => {
    const { usuario, ia, acesso } = await conectada();
    const juntas = await Promise.all(Array.from({ length: 4 }, () => renovar(ia, acesso.refresh_token)));
    expect(juntas.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const respostas = await Promise.all([...juntas, await renovar(ia, acesso.refresh_token)].map((r) => r.json()));
    expect(new Set(respostas.map((r) => r.refresh_token)).size).toBe(1);
    expect(await chaves(usuario.id)).toHaveLength(2);
    expect((await renovar(ia, respostas[0].refresh_token)).status).toBe(200);
  });

  it("chave antiga usada depois do prazo desfaz a conexão inteira, sem afetar outra IA", async () => {
    const { cookie, usuario, ia, acesso } = await conectada();
    const outra = await conectar(cookie, TUDO);
    await trocar(outra.campos);
    const nova = await (await renovar(ia, acesso.refresh_token)).json();
    await pool.query(
      `update oauth_refresh_token set rotated_at = '2020-01-01', rotation_replay_expires_at = '2020-01-01'
       where user_id = $1 and rotated_at is not null`, [usuario.id]);

    expect((await renovar(ia, acesso.refresh_token)).status).toBe(400);
    expect((await renovar(ia, nova.refresh_token)).status).toBe(400);
    // O acesso já emitido ainda não venceu, mas não serve mais.
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([]);
    expect((await listarIAs(usuario.id)).map((i) => i.clientId)).toEqual([outra.ia.client_id]);
  });

  it("acesso de uma conexão desfeita não volta a valer quando a mesma IA conecta de novo", async () => {
    const { cookie, usuario, ia, acesso } = await conectada();
    const antigo = decodeJwt(acesso.access_token).iat!;
    expect(await permissoesAtuais(usuario.id, ia, antigo)).toContain(ESCREVER);
    await desconectarIA(usuario.id, ia);
    await new Promise((pronto) => setTimeout(pronto, 1100));
    const { campos } = await conectar(cookie, TUDO, true, { client_id: ia });
    const novo = decodeJwt((await (await trocar(campos)).json()).access_token).iat!;
    expect(await permissoesAtuais(usuario.id, ia, antigo)).toEqual([]);
    expect(await permissoesAtuais(usuario.id, ia, novo)).toContain(ESCREVER);
  });

  it.each<[string, (cookie: string, usuarioId: string) => Promise<unknown>]>([
    ["sair", async (cookie) => expect((await chamar("/sign-out", {}, cookie)).status).toBe(200)],
    ["deixar a sessão vencer", (_, id) => pool.query("update session set expires_at = '2020-01-01' where user_id = $1", [id])],
    ["trocar a senha", async (cookie) => expect((await chamar("/change-password", {
      currentPassword: "senha-de-teste-1", newPassword: "senha-de-teste-2", revokeOtherSessions: true,
    }, cookie)).status).toBe(200)],
  ])("%s não desconecta a IA", async (_, encerrar) => {
    const { cookie, usuario, ia, acesso } = await conectada();
    await encerrar(cookie, usuario.id);
    expect((await (await chamar("/get-session", undefined, cookie)).json())).toBeNull();
    expect(await permissoesAtuais(usuario.id, ia)).toContain(ESCREVER);
    const nova = await renovar(ia, acesso.refresh_token);
    expect(nova.status).toBe(200);
    expect((await renovar(ia, (await nova.json()).refresh_token)).status).toBe(200);
  });

  it("sair não desconecta nem a IA que renova pedindo só parte das permissões", async () => {
    const { cookie, ia, acesso } = await conectada();
    const parcial = await (await renovar(ia, acesso.refresh_token, { scope: LER })).json();
    expect(parcial.scope.split(" ").sort()).toEqual([LER, CONTINUAR].sort());
    await chamar("/sign-out", {}, cookie);
    const depois = await renovar(ia, parcial.refresh_token, { scope: LER });
    expect(depois.status).toBe(200);
    expect((await depois.json()).refresh_token).toBeTruthy();
  });

  it("excluir a conta desconecta a IA", async () => {
    const { cookie, usuario, ia, acesso } = await conectada();
    expect((await chamar("/delete-user", { password: "senha-de-teste-1" }, cookie)).status).toBe(200);
    expect((await renovar(ia, acesso.refresh_token)).status).toBe(400);
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([]);
  });

  it("autorizar de novo sempre mostra a página, e a última escolha vale para mais e para menos", async () => {
    const { cookie, usuario, ia } = await conectada(`${CONTINUAR} ${LER}`);
    const linhas = async () => (await pool.query("select scopes from oauth_consent where user_id = $1", [usuario.id])).rows;
    // `conectar` confere que a página de autorizar apareceu.
    const mais = await conectar(cookie, TUDO, true, { client_id: ia });
    const amplo = await (await trocar(mais.campos)).json();
    expect(amplo.scope).toContain(ESCREVER);
    expect(await linhas()).toEqual([{ scopes: [CONTINUAR, LER, ESCREVER] }]);
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([CONTINUAR, LER, ESCREVER]);

    const menos = await conectar(cookie, `${CONTINUAR} ${LER}`, true, { client_id: ia });
    await trocar(menos.campos);
    expect(await linhas()).toEqual([{ scopes: [CONTINUAR, LER] }]);
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([CONTINUAR, LER]);

    // Recusar uma nova autorização não mexe na que já existe.
    await conectar(cookie, TUDO, false, { client_id: ia });
    expect(await permissoesAtuais(usuario.id, ia)).toEqual([CONTINUAR, LER]);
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
