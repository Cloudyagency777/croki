import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { ambiente } from "../ambiente";
import { banco } from "../banco";
import * as tabelas from "../banco/tabelas";
import { VERSAO_TERMOS } from "../legal";
import { CONTINUAR, HORAS_DE_ACESSO, PERMISSOES } from "./permissoes";

const DIA = 24 * 60 * 60;

/** Endereço do conector da vendedora. O acesso dado a uma IA só vale para ele. */
export const RECURSO_LOJA = `${ambiente.url}/mcp/loja`;

const base = betterAuth({
  appName: "Croki",
  baseURL: ambiente.url,
  secret: ambiente.segredoLogin,
  database: drizzleAdapter(banco, { provider: "pg", schema: tabelas, transaction: true }),
  // Sem código por SMS ou e-mail: a conta de teste do Muse precisa entrar só com senha.
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  user: {
    deleteUser: { enabled: true },
    additionalFields: {
      termosVersao: { type: "string", required: true, input: true },
      termosAceitosEm: { type: "date", required: true, input: false, defaultValue: () => new Date() },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (usuario) => {
          if (usuario.termosVersao !== VERSAO_TERMOS) {
            throw new APIError("BAD_REQUEST", {
              code: "TERMOS_NAO_ACEITOS",
              message: "É preciso aceitar a versão atual dos Termos e da Política de Privacidade.",
            });
          }
        },
      },
      update: {
        // Aceite novo só por aceitarTermos, que grava a data junto.
        before: async (mudancas) => {
          if ("termosVersao" in mudancas) throw new APIError("BAD_REQUEST", { message: "O aceite dos Termos é feito no painel." });
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Quem já autorizou passaria direto, sem ver a página nem poder escolher um nível menor. As voltas internas
      // da biblioteca para este endereço, depois do login e da decisão, são POST e ficam de fora.
      if (ctx.path === "/oauth2/authorize" && ctx.method === "GET") {
        const prompt = String(ctx.query?.prompt ?? "").split(" ").filter(Boolean);
        if (!prompt.includes("none") && !prompt.includes("consent")) {
          return { context: { query: { ...ctx.query, prompt: [...prompt, "consent"].join(" ") } } };
        }
      }
      // Se a IA renova pedindo só parte das permissões, a biblioteca tira da chave nova a de continuar conectada,
      // e a conexão cairia quando a pessoa saísse do painel.
      if (ctx.path === "/oauth2/token" && ctx.body?.grant_type === "refresh_token" && ctx.body.scope) {
        const pedidas = String(ctx.body.scope).split(" ");
        if (!pedidas.includes(CONTINUAR)) return { context: { body: { ...ctx.body, scope: [...pedidas, CONTINUAR].join(" ") } } };
      }
    }),
  },
  // No banco, para a contagem valer mesmo com mais de um processo ou depois de reiniciar.
  rateLimit: { enabled: process.env.NODE_ENV === "production", storage: "database" },
  disabledPaths: ["/token"],
  plugins: [
    jwt(),
    oauthProvider({
      loginPage: "/entrar",
      consentPage: "/autorizar",
      scopes: [...PERMISSOES],
      resources: [RECURSO_LOJA],
      clientRegistrationDefaultResources: [RECURSO_LOJA],
      clientRegistrationDefaultScopes: [...PERMISSOES],
      clientRegistrationAllowedScopes: [...PERMISSOES],
      // Forma antiga de uma IA se apresentar. A nova é o plugin cimd, abaixo. O Muse não diz qual usa.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      grantTypes: ["authorization_code", "refresh_token"],
      accessTokenExpiresIn: HORAS_DE_ACESSO * 60 * 60,
      // Conta de novo a cada renovação: a conexão só vence se a IA ficar um ano sem usar.
      refreshTokenExpiresIn: 365 * DIA,
      // A chave de renovação muda a cada uso. Se a resposta se perder no caminho, a IA pode repetir o pedido neste prazo.
      // Depois dele, chave repetida é tratada como roubo e desfaz a conexão.
      refreshTokenReuseInterval: 60,
      // Muitas pessoas usam a mesma IA, que chega sempre dos mesmos endereços. O limite padrão, 20, derrubaria renovações.
      rateLimit: { token: { window: 60, max: 120 } },
    }),
    // Se o site da IA estiver fora do ar na hora de renovar, vale a identificação conferida nas últimas 24 horas.
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28", metadataStaleIfError: "24h" }),
  ],
});

/**
 * Duas renovações ao mesmo tempo com a mesma chave: a biblioteca atende uma e recusa a outra, e IA recusada costuma
 * pedir login de novo. Repetida um instante depois, a outra recebe a mesma resposta da primeira. Chave vencida,
 * retirada ou roubada é recusada de novo.
 */
async function atender(pedido: Request): Promise<Response> {
  if (pedido.method !== "POST" || !new URL(pedido.url).pathname.endsWith("/oauth2/token")) return base.handler(pedido);
  const repeticao = pedido.clone();
  const resposta = await base.handler(pedido);
  if (resposta.status !== 400) return resposta;
  if (new URLSearchParams(await repeticao.clone().text()).get("grant_type") !== "refresh_token") return resposta;
  await new Promise((pronto) => setTimeout(pronto, 1000));
  return base.handler(repeticao);
}

export const auth = { ...base, handler: atender };
