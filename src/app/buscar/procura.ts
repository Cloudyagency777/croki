import { UFS } from "@/lojas/entradas";

type Valor = string | string[] | undefined;

/** Um endereço pode chegar com qualquer coisa: repetido, enorme ou com caractere que o banco recusa. */
const limpar = (valor: Valor) => (typeof valor === "string" ? valor.replace(/\p{C}/gu, " ").trim().slice(0, 80).trim() : "") || undefined;

const lerUf = (valor?: string) => UFS.find((uf) => uf === valor?.trim().toUpperCase());

/** Lê ?texto=&cidade=&uf=. A cidade pode vir junto do estado, como o formulário manda: "Contagem/MG". */
export function lerProcura(parametros: Record<string, Valor>, cidades: string[]) {
  const [nome, estado] = limpar(parametros.cidade)?.split("/") ?? [];
  // Quem buscou só pelo estado recebe "MG" na lista de cidades, e o formulário devolve isso.
  const soEstado = estado === undefined && lerUf(nome);
  const uf = soEstado || lerUf(estado ?? limpar(parametros.uf));
  const cidade = (!soEstado && nome?.trim()) || undefined;
  const escrita = [cidade, uf].filter(Boolean).join("/");
  // Mostra a cidade como a loja escreveu, mesmo que o endereço venha sem acento.
  const onde = cidades.find((c) => c.localeCompare(escrita, "pt-BR", { sensitivity: "base" }) === 0) ?? escrita;
  return { texto: limpar(parametros.texto), cidade, uf, onde: onde || undefined };
}
