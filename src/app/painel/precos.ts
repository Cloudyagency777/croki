import { emReais } from "@/lojas/dinheiro";

/** 850 vira "8,50", do jeito que a pessoa digitaria. */
export const valorDigitavel = (centavos: number) => emReais(centavos).replace("R$ ", "");
