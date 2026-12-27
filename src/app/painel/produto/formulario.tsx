"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { criarProduto, editarProduto } from "../acoes";
import { Formulario, type Valor } from "../formulario";
import { Andamento, EscolherFoto, mandarFoto } from "../foto";

type Linha = { chave: number; nome: string; preco: string; nova?: boolean };
type Dados = {
  id: string; nome: string; preco: string; opcoes: { nome: string; preco: string }[];
  descricao: string | null; ingredientes: string | null; alergenicos: string | null;
};

const lerCampo = (evento: React.MouseEvent<HTMLButtonElement>, nome: string) => {
  const campo = evento.currentTarget.form?.elements.namedItem(nome);
  return campo instanceof HTMLInputElement ? campo.value : "";
};

/** Um preço só, ou uma linha para cada tamanho ou sabor. */
function Preco({ valor, produto }: { valor: Valor; produto?: Dados }) {
  const chave = useRef(0);
  const linha = (nome = "", preco = "", nova = false): Linha => ({ chave: chave.current++, nome, preco, nova });
  const [linhas, setLinhas] = useState<Linha[]>(() => produto?.opcoes.map((o) => linha(o.nome, o.preco)) ?? []);
  const [preco, setPreco] = useState(produto?.preco ?? "");

  if (!linhas.length) {
    return (
      <>
        <label>
          Preço
          <span className="reais"><input name="preco" inputMode="decimal" autoComplete="off" placeholder="0,00" defaultValue={valor("preco", preco)} required /></span>
        </label>
        <button type="button" className="texto" onClick={(e) => setLinhas([linha("", lerCampo(e, "preco"), true), linha()])}>
          Tem mais de um tamanho ou sabor?
        </button>
      </>
    );
  }

  function tirar(qual: Linha, evento: React.MouseEvent<HTMLButtonElement>) {
    // Saiu a última linha: volta a ser um preço só, com o valor que estava nela.
    if (linhas.length === 1) setPreco(lerCampo(evento, "opcao_preco"));
    setLinhas(linhas.filter((l) => l !== qual));
  }

  return (
    <fieldset className="opcoes">
      <legend>Tamanhos ou sabores</legend>
      <p className="dica">Cada um com o preço cheio.</p>
      {linhas.map((l, i) => (
        <div className="linha-opcao" key={l.chave}>
          <input name="opcao_nome" aria-label={`Nome da opção ${i + 1}`} placeholder={i === 0 ? "Pequena" : i === 1 ? "Grande" : "Nome"} autoComplete="off" defaultValue={l.nome} autoFocus={l.nova} />
          <span className="reais"><input name="opcao_preco" aria-label={`Preço da opção ${i + 1}`} placeholder="0,00" inputMode="decimal" autoComplete="off" defaultValue={l.preco} /></span>
          <button type="button" className="fechar" aria-label={`Tirar a opção ${i + 1}`} onClick={(e) => tirar(l, e)}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
      ))}
      <button type="button" className="texto" onClick={() => setLinhas([...linhas, linha("", "", true)])}>Colocar mais uma opção</button>
    </fieldset>
  );
}

function Campos({ valor, produto }: { valor: Valor; produto?: Dados }) {
  return (
    <>
      <label>Nome<input name="nome" autoComplete="off" defaultValue={valor("nome", produto?.nome)} required /></label>
      <Preco valor={valor} produto={produto} />
      <label>
        Descrição <span className="apagado menor">(se quiser)</span>
        <textarea name="descricao" rows={2} defaultValue={valor("descricao", produto?.descricao)} />
      </label>
      <label>
        Ingredientes <span className="apagado menor">(se quiser)</span>
        <textarea name="ingredientes" rows={2} defaultValue={valor("ingredientes", produto?.ingredientes)} />
      </label>
      <label>
        Alergênicos <span className="apagado menor">(se quiser)</span>
        <textarea name="alergenicos" rows={2} defaultValue={valor("alergenicos", produto?.alergenicos)} aria-describedby="dica-alergenicos" />
      </label>
      <p className="dica" id="dica-alergenicos">
        O que pode dar alergia: leite, ovo, trigo, amendoim, castanhas, soja. Se ingredientes ou alergênicos ficarem em
        branco, o cliente lê “não informado”.
      </p>
    </>
  );
}

export function EditarProduto({ produto }: { produto: Dados }) {
  return (
    <Formulario acao={editarProduto} botao="Salvar" salvando="Salvando…">
      {(valor) => (
        <>
          <input type="hidden" name="produto" value={produto.id} />
          <Campos valor={valor} produto={produto} />
        </>
      )}
    </Formulario>
  );
}

export function NovoProduto({ maximoFoto }: { maximoFoto: number }) {
  const rota = useRouter();
  const [foto, setFoto] = useState<Blob>();
  const preparo = useRef<Promise<Blob | undefined>>(undefined);
  const [porcento, setPorcento] = useState<number>();

  /** A foto precisa do produto já criado. Por isso vai logo depois, sem a pessoa ter que fazer nada. */
  async function criar(dados: FormData) {
    // Quem toca em salvar logo depois de escolher ainda não tem a foto pronta. Sem esperar, ela se perderia sem aviso.
    const escolhida = preparo.current ? await preparo.current : foto;
    if (preparo.current && !escolhida) {
      preparo.current = undefined;
      return { erro: "A última foto não serviu. Escolha outra ou toque em salvar de novo para continuar sem ela." };
    }
    const resultado = await criarProduto(dados);
    if (resultado.erro) return resultado;
    const id = resultado.produtoId!;
    if (escolhida) {
      setPorcento(0);
      if (await mandarFoto(`para=produto&produto=${id}`, escolhida, setPorcento)) {
        rota.replace(`/painel/produto/${id}?foto=falhou`);
        return resultado;
      }
    }
    rota.push(`/painel#produto-${id}`);
    return resultado;
  }

  return (
    <>
      <EscolherFoto formato="produto" nome="foto" nova={foto} maximo={maximoFoto} ocupado={porcento !== undefined}
        aoPreparar={(p) => { preparo.current = p; }} aoEscolher={setFoto} />
      <Formulario acao={criar} botao="Salvar produto" salvando={porcento === undefined ? "Salvando…" : <Andamento porcento={porcento} />}>
        {(valor) => <Campos valor={valor} />}
      </Formulario>
    </>
  );
}
