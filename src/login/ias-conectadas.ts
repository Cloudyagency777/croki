import { and, arrayContains, desc, eq, exists, gt, isNull, lte, not, or } from "drizzle-orm";
import { banco } from "../banco";
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken } from "../banco/tabelas";
import { CONTINUAR } from "./permissoes";

/**
 * Autorização com `offline_access` só vale enquanto a IA tem como renovar. Quando uma chave de renovação já trocada
 * reaparece (sinal de roubo), a biblioteca apaga todas, mas deixa a autorização e o acesso já emitido, que não tem
 * registro no banco. Sem esta conferência, os dois continuariam valendo.
 */
function aindaVale(emitidoEm?: number) {
  const chaves = (...condicoes: Parameters<typeof and>) =>
    exists(banco.select({ id: oauthRefreshToken.id }).from(oauthRefreshToken).where(and(
      eq(oauthRefreshToken.userId, oauthConsent.userId), eq(oauthRefreshToken.clientId, oauthConsent.clientId), ...condicoes,
    )));
  const agora = Date.now();
  // Acesso de uma conexão que já foi desfeita não volta a valer quando a pessoa conecta a mesma IA de novo.
  const emissao = emitidoEm === undefined ? undefined : new Date(emitidoEm * 1000);
  return or(
    and(not(arrayContains(oauthConsent.scopes, [CONTINUAR])), emissao && lte(oauthConsent.createdAt, emissao)),
    and(
      chaves(
        gt(oauthRefreshToken.expiresAt, new Date(agora)),
        // Na troca, a chave antiga sai um instante antes de a nova entrar.
        or(isNull(oauthRefreshToken.revoked), gt(oauthRefreshToken.rotatedAt, new Date(agora - 60_000))),
      ),
      emissao && chaves(lte(oauthRefreshToken.createdAt, emissao)),
    ),
  );
}

export function listarIAs(usuarioId: string) {
  return banco
    .select({ clientId: oauthConsent.clientId, nome: oauthClient.name, permissoes: oauthConsent.scopes })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(and(eq(oauthConsent.userId, usuarioId), aindaVale()))
    .orderBy(oauthConsent.createdAt);
}

/**
 * Permissões que valem agora: a escolha mais recente da pessoa. O conector confere isto a cada chamada.
 * `emitidoEm` é o `iat` do acesso apresentado, em segundos.
 */
export async function permissoesAtuais(usuarioId: string, clientId: string, emitidoEm?: number): Promise<string[]> {
  const [atual] = await banco
    .select({ permissoes: oauthConsent.scopes })
    .from(oauthConsent)
    .where(and(eq(oauthConsent.userId, usuarioId), eq(oauthConsent.clientId, clientId), aindaVale(emitidoEm)))
    .orderBy(desc(oauthConsent.updatedAt))
    .limit(1);
  return atual?.permissoes ?? [];
}

export async function desconectarIA(usuarioId: string, clientId: string) {
  await banco.transaction(async (t) => {
    for (const tabela of [oauthAccessToken, oauthRefreshToken, oauthConsent]) {
      await t.delete(tabela).where(and(eq(tabela.userId, usuarioId), eq(tabela.clientId, clientId)));
    }
  });
}
