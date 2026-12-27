import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { ambiente } from "../ambiente";
import { banco } from "../banco";
import * as tabelas from "../banco/tabelas";
import { VERSAO_TERMOS } from "../legal";
import { PERMISSOES } from "./permissoes";

/** Endereço do conector da vendedora. O acesso dado a uma IA só vale para ele. */
export const RECURSO_LOJA = `${ambiente.url}/mcp/loja`;

export const auth = betterAuth({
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
    },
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
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
  ],
});

