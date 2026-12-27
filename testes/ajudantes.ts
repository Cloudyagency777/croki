import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect } from "vitest";
import { VERSAO_TERMOS } from "@/legal";
import { auth, RECURSO_LOJA } from "@/login";
import { CONTINUAR, ESCREVER, LER } from "@/login/permissoes";

export const BASE = "http://localhost:3000/api/auth";
export const RETORNO = "https://ia.exemplo.com/retorno";

export function chamar(caminho: string, corpo?: unknown, cookie = "") {
  return auth.handler(
    new Request(caminho.startsWith("http") ? caminho : BASE + caminho, {
      method: corpo ? "POST" : "GET",
      headers: { origin: "http://localhost:3000", cookie, ...(corpo ? { "content-type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }),
  );
}

export async function criarConta(extra: object = { termosVersao: VERSAO_TERMOS }) {
  const resposta = await chamar("/sign-up/email", {
    name: "Teste", email: `${randomUUID()}@exemplo.com`, password: "senha-de-teste-1", ...extra,
  });
  const cookie = resposta.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { resposta, cookie, usuario: (await resposta.json()).user };
}

export async function registrarIA(retorno = RETORNO) {
  const resposta = await chamar("/oauth2/register", {
    client_name: "IA de Teste", redirect_uris: [retorno], token_endpoint_auth_method: "none",
  });
  return { status: resposta.status, dados: await resposta.json() };
}

export function trocar(campos: Record<string, string>) {
  return auth.handler(new Request(`${BASE}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(campos),
  }));
}

export function renovar(clientId: string, chave: string, extra: Record<string, string> = {}) {
  return trocar({ grant_type: "refresh_token", refresh_token: chave, client_id: clientId, resource: RECURSO_LOJA, ...extra });
}

/** Faz o caminho completo que uma IA faz e devolve o que ela recebe. Sem `iaConhecida`, é uma IA nova. */
export async function conectar(cookie: string, permitidas: string, aceitar = true, iaConhecida?: { client_id: string }) {
  const ia = iaConhecida ?? (await registrarIA()).dados;
  const verificador = randomBytes(32).toString("base64url");
  const pedido = new URLSearchParams({
    response_type: "code", client_id: ia.client_id, redirect_uri: RETORNO, state: "abc", resource: RECURSO_LOJA,
    scope: [CONTINUAR, LER, ESCREVER].join(" "), code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verificador).digest("base64url"),
  });
  const ida = await chamar(`/oauth2/authorize?${pedido}`, undefined, cookie);
  const pagina = new URL(ida.headers.get("location")!, "http://localhost:3000");
  expect(pagina.pathname).toBe("/autorizar");
  const decisao = await chamar("/oauth2/consent", {
    accept: aceitar, scope: permitidas, oauth_query: pagina.search.slice(1),
  }, cookie);
  const volta = new URL((await decisao.json()).url);
  const codigo = volta.searchParams.get("code") ?? "";
  const campos = {
    grant_type: "authorization_code", code: codigo, client_id: ia.client_id, redirect_uri: RETORNO,
    code_verifier: verificador, resource: RECURSO_LOJA,
  };
  return { ia, volta, campos };
}
