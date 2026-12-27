import type { z } from "zod";

/** Classificação exigida pelo Muse. "sensivel" pede aprovação da pessoa a cada uso. */
export type Tipo = "leitura" | "escrita" | "sensivel";

export type Ferramenta<E extends z.ZodObject = z.ZodObject, S extends z.ZodObject = z.ZodObject, C = unknown> = {
  nome: string;
  titulo: string;
  /** Factual: diz o que faz. Sem instruções para a IA. */
  descricao: string;
  tipo: Tipo;
  entrada: E;
  saida: S;
  executar: (entrada: z.output<E>, contexto: C) => Promise<z.input<S>>;
};

export function ferramenta<C>() {
  return <E extends z.ZodObject, S extends z.ZodObject>(f: Ferramenta<E, S, C>) => f as unknown as Ferramenta<z.ZodObject, z.ZodObject, C>;
}

/** Erro com texto feito para a pessoa ler. Qualquer outro erro vira uma mensagem genérica. */
export class ErroParaPessoa extends Error {}
