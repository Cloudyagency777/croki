import estilo from "./site.module.css";

type Procura = { texto?: string; cidade?: string };

export const enderecoDaBusca = (p: Procura) => {
  const partes = new URLSearchParams(Object.entries(p).filter(([, valor]) => valor) as [string, string][]);
  return partes.size ? `/buscar?${partes}` : "/buscar";
};

/** Formulário comum: funciona sem JavaScript, e nada do que a pessoa procura é guardado. */
export function Busca({ cidades, texto, cidade }: Procura & { cidades: string[] }) {
  return (
    <form action="/buscar" role="search" className={`balcao ${estilo.busca}`}>
      <label className={estilo.campo}>
        Comida ou loja
        <input name="texto" type="search" placeholder="Pipoca, bolo…" maxLength={80} defaultValue={texto} autoComplete="off" enterKeyHint="search" />
      </label>
      {cidades.length > 0 && (
        <label className={`${estilo.campo} ${estilo.cidade}`}>
          Cidade
          <select name="cidade" defaultValue={cidade}>
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      )}
      <button>Buscar</button>
    </form>
  );
}
