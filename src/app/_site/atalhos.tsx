import type { atalhosDeComida } from "@/lojas/inicio";
import { enderecoDaBusca } from "./busca";
import { Foto } from "./foto";
import estilo from "./site.module.css";

type Atalho = Awaited<ReturnType<typeof atalhosDeComida>>[number];

export function Atalhos({ atalhos }: { atalhos: Atalho[] }) {
  if (!atalhos.length) return null;
  return (
    <ul className={estilo.atalhos} aria-label="Comidas que você acha hoje">
      {atalhos.map(({ nome, foto }) => (
        <li key={nome}>
          <a href={enderecoDaBusca({ texto: nome })}>
            {foto && <Foto src={foto} alt="" sizes="(min-width: 60rem) 8rem, 6rem" />}
            <span>{nome}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
