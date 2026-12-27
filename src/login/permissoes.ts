export const LER = "loja:ler";
export const ESCREVER = "loja:escrever";
/** Deixa a IA continuar conectada sem pedir login a cada hora. */
export const CONTINUAR = "offline_access";

export const PERMISSOES = [CONTINUAR, LER, ESCREVER] as const;

export type NivelDeAcesso = "completo" | "leitura";

/** Nunca devolve permissão que a IA não pediu. */
export function permissoesConcedidas(pedidas: string[], nivel: NivelDeAcesso): string[] {
  return PERMISSOES.filter((p) => pedidas.includes(p) && (nivel === "completo" || p !== ESCREVER));
}
