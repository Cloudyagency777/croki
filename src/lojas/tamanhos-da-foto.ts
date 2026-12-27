/** Larguras prontas de cada foto, em pontos, além da original de 1200. São feitas no envio, em fotos.ts. */
export const LARGURAS = [384, 828] as const;
export type Largura = (typeof LARGURAS)[number];

/**
 * Diz ao Next o endereço da foto no tamanho que a tela pede. Substitui o redutor de imagens dele, que guarda cópias
 * no servidor e continua entregando a cópia depois que a foto foi apagada.
 */
export default function enderecoDaFoto({ src, width }: { src: string; width: number }) {
  const largura = LARGURAS.find((l) => width <= l);
  return largura ? src.replace(/\.jpg$/, `-${largura}.webp`) : src;
}
