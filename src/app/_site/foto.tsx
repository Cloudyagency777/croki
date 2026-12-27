import { getImageProps } from "next/image";

/** Foto no tamanho certo para a tela, sem JavaScript. `primeira` é só para a que aparece no alto: ela passa na frente do resto. */
export function Foto({ src, alt, sizes, primeira }: { src: string; alt: string; sizes: string; primeira?: boolean }) {
  const { props } = getImageProps({ src, alt, sizes, width: 1200, height: 1200 });
  return (
    <img src={props.src} srcSet={props.srcSet} sizes={sizes} alt={alt} width={1200} height={1200} decoding="async"
      loading={primeira ? "eager" : "lazy"} fetchPriority={primeira ? "high" : undefined} />
  );
}
