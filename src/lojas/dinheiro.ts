export const PRECO_MINIMO = 50;
export const PRECO_MAXIMO = 1_000_000;

/** 850 vira "R$ 8,50". */
export function emReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\s/g, " ");
}

/** O que a pessoa digita na tela ("8,50", "R$ 1.200,00", "8") vira centavos. Devolve null se não der para entender. */
export function centavosDoTexto(texto: string): number | null {
  let limpo = texto.replace(/R\$|\s/g, "");
  if (limpo.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(limpo)) limpo = limpo.replace(/\./g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(limpo)) return null;
  const [reais, resto = ""] = limpo.split(".");
  return Number(reais) * 100 + Number(resto.padEnd(2, "0"));
}
