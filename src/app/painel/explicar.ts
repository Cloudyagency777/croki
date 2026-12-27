import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { ErroParaPessoa } from "@/erros";
import { emReais } from "@/lojas/dinheiro";

const CAMPOS: Record<string, string> = {
  nome: "Nome", cidade: "Cidade", uf: "Estado", bairro: "Bairro", whatsapp: "WhatsApp", descricao: "Descrição", ingredientes: "Ingredientes",
  alergenicos: "Alergênicos", preco_centavos: "Preço", taxa_entrega_centavos: "Taxa de entrega", opcoes: "Tamanhos ou sabores",
};

/** O formato é conferido em src/lojas/entradas.ts. Aqui só se conta, em palavras de tela, qual campo não passou. */
function explicarFormato({ issues: [problema] }: ZodError): string {
  const campo = CAMPOS[String(problema.path.at(-1))] ?? CAMPOS[String(problema.path[0])] ?? "Formulário";
  const linha = problema.path[0] === "opcoes" && typeof problema.path[1] === "number" ? ` da linha ${problema.path[1] + 1}` : "";
  // Regra escrita no próprio formato, já em frase para a pessoa.
  if (problema.code === "custom") return `${campo}${linha}: ${problema.message}`;
  if (problema.code !== "too_small" && problema.code !== "too_big") return `${campo}${linha}: confira o que foi preenchido.`;

  const [sentido, limite] = problema.code === "too_small" ? ["no mínimo", problema.minimum] : ["no máximo", problema.maximum];
  if (problema.origin === "string") return `${campo}${linha}: escreva ${sentido} ${limite} ${limite === 1 ? "letra" : "letras"}.`;
  if (problema.origin === "array") return `${campo}: são ${sentido} ${limite}.`;
  return `${campo}${linha}: o valor precisa ser de ${sentido} ${emReais(Number(limite)).replace(" ", "\u00a0")}.`;
}

/** Transforma qualquer erro numa frase para a pessoa. Deixa passar o redirecionamento do Next. */
export function explicar(erro: unknown): string {
  unstable_rethrow(erro);
  if (erro instanceof ErroParaPessoa) return erro.message;
  if (erro instanceof ZodError) return explicarFormato(erro);
  // Só o tipo do erro: a mensagem do banco pode trazer dado de pessoa.
  console.error("[painel]", erro instanceof Error ? erro.name : "erro");
  return "O Croki teve um problema agora. Veja se a mudança entrou e, se não, tente de novo.";
}
