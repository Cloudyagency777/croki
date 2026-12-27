export const LER = "loja:ler";
/** Só o que existe hoje: loja, produtos e fotos. Pedidos e dinheiro terão outra permissão, para quem autorizou esta não ceder aquela sem saber. */
export const ESCREVER = "loja:escrever";
/** Deixa a IA renovar o acesso sozinha, sem pedir login de novo. */
export const CONTINUAR = "offline_access";

/**
 * O que o conector anuncia. CONTINUAR fica de fora, como pede o MCP (SEP-2207): quem oferece é o servidor de login,
 * e a IA acrescenta por conta própria.
 */
export const DA_LOJA = [LER, ESCREVER] as const;
export const PERMISSOES = [CONTINUAR, ...DA_LOJA] as const;

/** Cada acesso vale por este tempo e é renovado pela IA. Retirada vale na hora: o conector confere `permissoesAtuais` a cada chamada. */
export const HORAS_DE_ACESSO = 12;

export type NivelDeAcesso = "completo" | "leitura";

/** Nunca devolve permissão que a IA não pediu. */
export function permissoesConcedidas(pedidas: string[], nivel: NivelDeAcesso): string[] {
  return PERMISSOES.filter((p) => pedidas.includes(p) && (nivel === "completo" || p !== ESCREVER));
}
