"use client";
import { criarLoja, editarLoja } from "../acoes";
import { Formulario, type Valor } from "../formulario";

type Dados = {
  nome: string; cidade: string; uf: string; bairro: string | null; descricao: string | null;
  whatsapp: string | null; retirada: boolean; entrega: boolean; taxa: string;
};

function Endereco({ valor, ufs, loja }: { valor: Valor; ufs: readonly string[]; loja?: Dados }) {
  return (
    <>
      <div className="cidade-uf">
        <label>Cidade<input name="cidade" defaultValue={valor("cidade", loja?.cidade)} autoComplete="address-level2" required /></label>
        <label>
          Estado
          <select name="uf" defaultValue={valor("uf", loja?.uf)} autoComplete="address-level1" required>
            <option value="" disabled></option>
            {ufs.map((uf) => <option key={uf}>{uf}</option>)}
          </select>
        </label>
      </div>
      <label>
        Bairro <span className="apagado menor">(se quiser)</span>
        <input name="bairro" defaultValue={valor("bairro", loja?.bairro)} autoComplete="off" aria-describedby="dica-bairro" />
      </label>
      <p className="dica" id="dica-bairro">Só o bairro. Não escreva rua nem número: isso fica público.</p>
    </>
  );
}

export function CriarLoja({ ufs }: { ufs: readonly string[] }) {
  return (
    <Formulario acao={criarLoja} botao="Criar loja" salvando="Criando…">
      {(valor) => (
        <>
          <label>Nome da loja<input name="nome" defaultValue={valor("nome")} autoComplete="off" required aria-describedby="dica-nome" /></label>
          <p className="dica" id="dica-nome">
            O final do link da loja sai desse nome e não muda depois. “Pipoca da Ana” vira <strong>/pipoca-da-ana</strong>.
          </p>
          <Endereco valor={valor} ufs={ufs} />
        </>
      )}
    </Formulario>
  );
}

export function EditarLoja({ loja, ufs }: { loja: Dados; ufs: readonly string[] }) {
  return (
    <Formulario acao={editarLoja} botao="Salvar" salvando="Salvando…" salvo="Salvo.">
      {(valor) => (
        <>
          <label>Nome da loja<input name="nome" defaultValue={valor("nome", loja.nome)} autoComplete="off" required /></label>
          <label>
            Descrição <span className="apagado menor">(se quiser)</span>
            <textarea name="descricao" rows={3} defaultValue={valor("descricao", loja.descricao)} aria-describedby="dica-descricao" />
          </label>
          <p className="dica" id="dica-descricao">O que você faz e em que dias atende, por exemplo.</p>
          <Endereco valor={valor} ufs={ufs} loja={loja} />
          <label>
            WhatsApp <span className="apagado menor">(se quiser)</span>
            {/* Sem preenchimento automático: o número é público e não pode entrar sem a pessoa perceber. */}
            <input name="whatsapp" type="tel" defaultValue={valor("whatsapp", loja.whatsapp)} autoComplete="off" aria-describedby="dica-whatsapp" />
          </label>
          <p className="dica" id="dica-whatsapp">
            Com DDD. Vira um botão na sua página para o cliente chamar você. O número fica público: qualquer pessoa e
            qualquer IA podem ver. Para tirar, apague e salve.
          </p>
          <fieldset>
            <legend>Como o cliente recebe</legend>
            <label className="opcao">
              <input type="checkbox" name="retirada" defaultChecked={loja.retirada} />
              <span><strong>Retirada</strong>O cliente busca com você.</span>
            </label>
            <label className="opcao">
              <input type="checkbox" name="entrega" defaultChecked={loja.entrega} />
              <span><strong>Entrega</strong>Você leva até o cliente.</span>
            </label>
            <div className="so-com-entrega">
              <label>
                Taxa de entrega
                <span className="reais"><input name="taxa" inputMode="decimal" autoComplete="off" defaultValue={valor("taxa", loja.taxa)} aria-describedby="dica-taxa" /></span>
              </label>
              <p className="dica" id="dica-taxa">Deixe em branco se não cobra.</p>
            </div>
          </fieldset>
        </>
      )}
    </Formulario>
  );
}
