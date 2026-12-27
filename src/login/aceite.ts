import { eq } from "drizzle-orm";
import { banco } from "../banco";
import { user } from "../banco/tabelas";
import { VERSAO_TERMOS } from "../legal";

/**
 * Registra o aceite dos textos em vigor. Só vale com a caixa marcada e para a versão que a pessoa viu na tela:
 * se o texto mudou enquanto ela lia, nada é gravado e ela vê o novo.
 */
export async function aceitarTermos(usuarioId: string, versaoLida: string, caixaMarcada: boolean): Promise<boolean> {
  if (!caixaMarcada || versaoLida !== VERSAO_TERMOS) return false;
  await banco.update(user).set({ termosVersao: VERSAO_TERMOS, termosAceitosEm: new Date() }).where(eq(user.id, usuarioId));
  return true;
}
