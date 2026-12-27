import { z } from "zod";
import { ErroParaPessoa } from "../erros";

const TIPOS: Record<string, string> = {
  string: "um texto", number: "um número", int: "um número inteiro", boolean: "true ou false", array: "uma lista", object: "um grupo de campos",
};
const contar = (quantos: number | bigint, um: string, varios: string) => `${quantos} ${Number(quantos) === 1 ? um : varios}`;
const medida = (origem: string, valor: number | bigint) =>
  origem === "string" ? contar(valor, "letra", "letras") : origem === "array" ? contar(valor, "item", "itens") : String(valor);

/** Só vale onde o formato não traz mensagem própria. */
const emPortugues: z.core.$ZodErrorMap = (p) => {
  switch (p.code) {
    case "invalid_type": return p.input === undefined ? "falta preencher" : `precisa ser ${TIPOS[p.expected] ?? "de outro tipo"}`;
    case "invalid_value": return `precisa ser ${p.values.length > 1 ? "um destes: " : ""}${p.values.join(", ")}`;
    case "too_small": return `o mínimo é ${medida(p.origin, p.minimum)}`;
    case "too_big": return `o máximo é ${medida(p.origin, p.maximum)}`;
    case "unrecognized_keys": return `esta ferramenta não tem ${p.keys.length > 1 ? "os campos" : "o campo"} ${p.keys.join(", ")}`;
    default: return "está fora do formato";
  }
};

/** Confere o que a IA mandou. O erro sai em português e nunca repete o valor recebido. */
export function conferirEntrada<E extends z.ZodObject>(formato: E, recebido: unknown): z.output<E> {
  const r = formato.safeParse(recebido ?? {}, { error: emPortugues });
  if (r.success) return r.data;
  const problemas = r.error.issues.map(({ path, message }) => {
    const campo = path.map((p) => (typeof p === "number" ? `item ${p + 1}` : String(p))).join(", ");
    return `- ${campo ? `${campo}: ` : ""}${message}`;
  });
  throw new ErroParaPessoa(`Nada foi feito, porque os dados enviados têm problema:\n${problemas.join("\n")}`);
}
