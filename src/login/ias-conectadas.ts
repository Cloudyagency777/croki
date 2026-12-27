import { and, eq } from "drizzle-orm";
import { banco } from "../banco";
import { oauthAccessToken, oauthClient, oauthConsent, oauthRefreshToken } from "../banco/tabelas";

export function listarIAs(usuarioId: string) {
  return banco
    .select({ clientId: oauthConsent.clientId, nome: oauthClient.name, permissoes: oauthConsent.scopes })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .where(eq(oauthConsent.userId, usuarioId))
    .orderBy(oauthConsent.createdAt);
}

/** Permissões que valem agora. O conector confere isto a cada chamada, porque um acesso já emitido só vence em 1 hora. */
export async function permissoesAtuais(usuarioId: string, clientId: string): Promise<string[]> {
  const linhas = await banco
    .select({ permissoes: oauthConsent.scopes })
    .from(oauthConsent)
    .where(and(eq(oauthConsent.userId, usuarioId), eq(oauthConsent.clientId, clientId)));
  return linhas.flatMap((l) => l.permissoes);
}

export async function desconectarIA(usuarioId: string, clientId: string) {
  await banco.transaction(async (t) => {
    for (const tabela of [oauthAccessToken, oauthRefreshToken, oauthConsent]) {
      await t.delete(tabela).where(and(eq(tabela.userId, usuarioId), eq(tabela.clientId, clientId)));
    }
  });
}
