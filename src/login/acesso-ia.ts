import {
  OAuthError, OAuthErrorCode, requireBearerAuth, type AuthInfo,
} from "@modelcontextprotocol/server";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { ambiente } from "../ambiente";
import { permissoesAtuais } from "./ias-conectadas";
import { auth, RECURSO_LOJA } from "./index";
import { LER } from "./permissoes";

const recurso = oauthProviderResourceClient(auth).getActions();
export const DESCRICAO_RECURSO_LOJA = `${ambiente.url}/.well-known/oauth-protected-resource/mcp/loja`;

/** Confere o acesso da IA. Devolve os dados do acesso ou a resposta de recusa já pronta. */
export const conferirAcessoLoja = requireBearerAuth({
  requiredScopes: [LER],
  expectedResource: new URL(RECURSO_LOJA),
  resourceMetadataUrl: DESCRICAO_RECURSO_LOJA,
  verifier: {
    async verifyAccessToken(token): Promise<AuthInfo> {
      const invalido = () => new OAuthError(OAuthErrorCode.InvalidToken, "Acesso inválido, vencido ou retirado.");
      const dados = await recurso.verifyBearerToken(token, { verifyOptions: { audience: RECURSO_LOJA } }).catch(() => { throw invalido(); });
      const clientId = dados.azp ?? dados.client_id;
      if (!dados.sub || typeof clientId !== "string") throw invalido();
      // O acesso emitido vale até 1 hora. O que a pessoa permite agora é o que conta.
      const agora = await permissoesAtuais(dados.sub, clientId);
      if (!agora.length) throw invalido();
      const doAcesso = String(dados.scope ?? "").split(" ");
      return {
        token, clientId, scopes: agora.filter((p) => doAcesso.includes(p)), expiresAt: dados.exp,
        resource: new URL(RECURSO_LOJA), extra: { usuarioId: dados.sub },
      };
    },
  },
});
