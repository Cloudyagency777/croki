import {
  bearerAuthChallengeResponse, OAuthError, OAuthErrorCode, verifyBearerToken, type AuthInfo, type VerifyBearerTokenOptions,
} from "@modelcontextprotocol/server";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { isAPIError } from "better-auth/api";
import { ambiente } from "../ambiente";
import { permissoesAtuais } from "./ias-conectadas";
import { auth, RECURSO_LOJA } from "./index";
import { LER, DA_LOJA } from "./permissoes";

const recurso = oauthProviderResourceClient(auth).getActions();
export const DESCRICAO_RECURSO_LOJA = `${ambiente.url}/.well-known/oauth-protected-resource/mcp/loja`;

const exigencias: VerifyBearerTokenOptions = {
  requiredScopes: [LER],
  expectedResource: new URL(RECURSO_LOJA),
  resourceMetadataUrl: DESCRICAO_RECURSO_LOJA,
  verifier: {
    async verifyAccessToken(token): Promise<AuthInfo> {
      // Vai num cabeçalho: só ASCII.
      const invalido = () => new OAuthError(OAuthErrorCode.InvalidToken, "Acesso desconhecido, vencido ou retirado.");
      const dados = await recurso.verifyBearerToken(token, { verifyOptions: { audience: RECURSO_LOJA } })
        // Falha do banco não é acesso inválido: um 401 faria a IA pedir login de novo sem precisar.
        .catch((erro) => { throw isAPIError(erro) ? invalido() : erro; });
      const clientId = dados.azp ?? dados.client_id;
      if (!dados.sub || typeof clientId !== "string") throw invalido();
      // O acesso emitido vale por horas. O que a pessoa permite agora é o que conta.
      const agora = await permissoesAtuais(dados.sub, clientId, dados.iat);
      if (!agora.length) throw invalido();
      const doAcesso = String(dados.scope ?? "").split(" ");
      return {
        token, clientId, scopes: agora.filter((p) => doAcesso.includes(p)), expiresAt: dados.exp,
        resource: new URL(RECURSO_LOJA), extra: { usuarioId: dados.sub },
      };
    },
  },
};

/** Confere o acesso da IA. Devolve os dados do acesso ou a resposta de recusa já pronta. */
export async function conferirAcessoLoja(pedido: Request): Promise<AuthInfo | Response> {
  try {
    return await verifyBearerToken(pedido.headers.get("authorization"), exigencias);
  } catch (erro) {
    if (!(erro instanceof OAuthError)) console.error("[croki-loja]", erro instanceof Error ? erro.name : "erro");
    // Para entrar basta loja:ler, mas a IA costuma pedir só o que é anunciado aqui. Quem escolhe o nível é a pessoa, no Croki.
    return bearerAuthChallengeResponse(erro, { requiredScopes: [...DA_LOJA], resourceMetadataUrl: DESCRICAO_RECURSO_LOJA });
  }
}
