import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ambiente } from "@/ambiente";
import { listarIAs } from "@/login/ias-conectadas";
import { ESCREVER } from "@/login/permissoes";
import { faltaParaPublicar, lojaDoDono, type LojaComProdutos } from "@/lojas/consultas";
import { emReais } from "@/lojas/dinheiro";
import { caminhoDaLoja, caminhoDoProduto, enderecoCompleto } from "@/lojas/enderecos";
import { UFS } from "@/lojas/entradas";
import { whatsappPorExtenso } from "@/lojas/whatsapp";
import { AceiteDosTermos } from "./aceite";
import { abrirOuFechar, arquivarProduto, desconectar, marcarEsgotado, publicarLoja, tirarDoAr } from "./acoes";
import { ExcluirConta, Sair } from "./conta";
import { Copiar } from "./copiar";
import { BotaoAcao } from "./formulario";
import { CriarLoja } from "./loja/formulario";
import { pessoaLogada } from "./sessao";

export const metadata: Metadata = { title: "Painel" };

type Produto = LojaComProdutos["produtos"][number];

export default async function Painel() {
  const pessoa = await pessoaLogada();
  const [loja, ias] = await Promise.all([lojaDoDono(pessoa.id), listarIAs(pessoa.id)]);
  return (
    <main className={loja ? "painel" : "painel-novo"}>
      <div className="painel-topo">
        <AceiteDosTermos />
        {loja ? <Cabecalho loja={loja} /> : <MontarLoja />}
      </div>
      {loja && <Produtos loja={loja} />}
      <div className="painel-lado">
        <section>
          <h2>{loja ? "IAs conectadas" : "Ou monte conversando com uma IA"}</h2>
          {(loja || ias.length > 0) && <IAs ias={ias} />}
          <ConectarIA pedido={exemploDePedido(loja)} />
        </section>
        <section>
          <h2>Sua conta</h2>
          <p className="apagado">{pessoa.email}</p>
          <Sair />
          <ExcluirConta />
        </section>
      </div>
    </main>
  );
}

function MontarLoja() {
  return (
    <div className="cartaz folha">
      <div>
        <h1>Monte sua loja</h1>
        <p>Comece pelo básico. Só você vê a loja até a hora de publicar, e quase tudo dá para mudar depois.</p>
      </div>
      <div className="balcao">
        <p className="aviso">Por enquanto a loja mostra seu cardápio. Vender pelo Croki ainda não está disponível.</p>
        <CriarLoja ufs={UFS} />
      </div>
    </div>
  );
}

async function Cabecalho({ loja }: { loja: LojaComProdutos }) {
  return (
    <>
      <div className="loja-nome">
        <Link href="/painel/loja" className={loja.fotoPerfil ? "loja-foto" : "loja-foto sem-foto"}>
          {loja.fotoPerfil ? <Image src={loja.fotoPerfil} alt="Trocar foto de perfil" width={72} height={72} /> : "Pôr foto"}
        </Link>
        <div>
          <h1>{loja.nome}</h1>
          <p className="apagado menor">{[loja.bairro, `${loja.cidade}/${loja.uf}`].filter(Boolean).join(", ")}</p>
          <Link href="/painel/loja" className="toque">Editar loja</Link>
        </div>
      </div>
      {loja.situacao === "publicada" ? <NoAr loja={loja} />
        : loja.situacao === "suspensa" ? <Suspensa />
        : <Rascunho loja={loja} falta={await faltaParaPublicar(loja)} />}
    </>
  );
}

/** "croki.com.br/pipoca-da-ana": sem o https, que só atrapalha a leitura. */
const semProtocolo = (endereco: string) => endereco.replace(/^https?:\/\//, "");

function NoAr({ loja }: { loja: LojaComProdutos }) {
  const link = enderecoCompleto(caminhoDaLoja(loja.apelido));
  return (
    <section className="situacao" aria-label="Situação da loja">
      <div className={loja.aberta ? "placa aberta" : "placa fechada"}>
        <p>
          <strong>{loja.aberta ? "Aberta" : "Fechada"}</strong>
          {loja.aberta ? "Os clientes veem que você está atendendo." : "Os clientes veem o cardápio e o aviso de fechada."}
        </p>
        <BotaoAcao acao={abrirOuFechar} campos={{ aberta: loja.aberta ? "nao" : "sim" }} className="curto">
          {loja.aberta ? "Fechar" : "Abrir"}
        </BotaoAcao>
      </div>
      <h2>Sua loja está no ar</h2>
      <p className="endereco">{semProtocolo(link)}</p>
      <p className="apagado menor">É este link que você põe no status do WhatsApp.</p>
      <div className="lado-a-lado">
        <Copiar texto={link} rotulo="Copiar link" compartilhar />
        <a className="botao leve" href={caminhoDaLoja(loja.apelido)}>Ver minha loja</a>
      </div>
      <p className="apagado menor">Por enquanto ela mostra o cardápio. Vender pelo Croki ainda não está disponível.</p>
      <details>
        <summary>Tirar do ar</summary>
        <p>O link para de abrir para os clientes na hora. Produtos e fotos continuam guardados, e dá para publicar de novo.</p>
        <BotaoAcao acao={tirarDoAr} className="leve">Tirar do ar agora</BotaoAcao>
      </details>
    </section>
  );
}

function Rascunho({ loja, falta }: { loja: LojaComProdutos; falta: string[] }) {
  return (
    <section className="situacao" aria-label="Situação da loja">
      <div className="placa">
        <p><strong>Rascunho</strong>Só você vê esta loja.</p>
      </div>
      {falta.length > 0 ? (
        <>
          <h2>Falta para publicar</h2>
          <ul className="falta">
            {/* Quem lê isto já está no painel: o endereço dele só faz sentido na resposta da IA. */}
            {falta.map((f) => <li key={f}>{f.replace(` no painel: ${ambiente.url}/painel`, ", no começo desta página.")}</li>)}
          </ul>
        </>
      ) : (
        <details className="publicar">
          <summary>Publicar loja</summary>
          <p>Quando você publicar:</p>
          <ul>
            <li>Qualquer pessoa com o link vê nome, cidade, bairro, descrição, fotos, produtos e preços{loja.whatsapp && `, e o WhatsApp ${whatsappPorExtenso(loja.whatsapp)}`}.</li>
            <li>Sua loja também aparece para quem procura por uma IA conectada ao Croki.</li>
            <li>Vender pelo Croki ainda não está disponível: a loja só mostra o cardápio.</li>
            <li>Você pode tirar do ar quando quiser.</li>
          </ul>
          <BotaoAcao acao={publicarLoja}>Publicar agora</BotaoAcao>
        </details>
      )}
      <p className="apagado menor">
        O link vai ser <span className="endereco">{semProtocolo(enderecoCompleto(caminhoDaLoja(loja.apelido)))}</span>. Ele
        só abre depois de publicar.
      </p>
    </section>
  );
}

function Suspensa() {
  return (
    <section className="situacao" aria-label="Situação da loja">
      <div className="placa">
        <p><strong>Suspensa pelo Croki</strong>Os clientes não veem a loja. Você ainda pode corrigir os dados e os produtos.</p>
      </div>
    </section>
  );
}

const estaEsgotado = (p: Produto) => !p.disponivel || (p.variacoes.length > 0 && p.variacoes.every((v) => !v.disponivel));

function Produtos({ loja }: { loja: LojaComProdutos }) {
  const ativos = loja.produtos.filter((p) => !p.arquivadoEm);
  const arquivados = loja.produtos.filter((p) => p.arquivadoEm);
  return (
    <section className="painel-produtos">
      <h2>Produtos</h2>
      <p className="apagado">
        {ativos.length ? "Toque na foto ou no nome para mudar preço, foto e texto." : "Comece pelo que você mais vende. Nome e preço já bastam."}
      </p>
      <Link className={ativos.length ? "botao leve" : "botao"} href="/painel/produto/novo">Adicionar produto</Link>
      {ativos.length > 0 && (
        <ul className="produtos">
          {ativos.map((p) => <ItemProduto key={p.id} produto={p} loja={loja} />)}
        </ul>
      )}
      {arquivados.length > 0 && (
        <details>
          <summary>Arquivados ({arquivados.length})</summary>
          <p className="apagado menor">Os clientes não veem estes.</p>
          <ul className="linhas">
            {arquivados.map((p) => (
              <li key={p.id}>
                <Link href={`/painel/produto/${p.id}`} className="toque">{p.nome}</Link>
                <BotaoAcao acao={arquivarProduto} campos={{ produto: p.id, arquivado: "nao" }} className="curto" descricao={`Pôr ${p.nome} de volta no cardápio`}>
                  Pôr de volta
                </BotaoAcao>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ItemProduto({ produto: p, loja }: { produto: Produto; loja: LojaComProdutos }) {
  const esgotado = estaEsgotado(p);
  const pagina = `/painel/produto/${p.id}`;
  return (
    <li id={`produto-${p.id}`} className={esgotado ? "esgotado" : undefined}>
      {/* A foto repete o link do nome, então o leitor de tela e o teclado pulam ela. */}
      <Link href={pagina} className={p.foto ? "produto-foto" : "produto-foto sem-foto"} tabIndex={-1} aria-hidden="true">
        {p.foto ? <Image src={p.foto} alt="" width={104} height={104} /> : "Pôr foto"}
      </Link>
      <div>
        <Link href={pagina} className="produto-ver">
          <strong>{p.nome}</strong>
          <span>{p.variacoes.length > 0 && "A partir de "}{emReais(p.precoCentavos)}{esgotado && <b className="selo">Esgotado</b>}</span>
          {p.variacoes.length > 0 && (
            <span className="apagado menor">{p.variacoes.map((v) => (v.disponivel || esgotado ? v.nome : `${v.nome} (esgotado)`)).join(", ")}</span>
          )}
        </Link>
        <div className="produto-acoes">
          <BotaoAcao acao={marcarEsgotado} campos={{ produto: p.id, esgotado: esgotado ? "nao" : "sim" }} className="curto" descricao={`${esgotado ? "Voltou" : "Acabou"}: ${p.nome}`}>
            {esgotado ? "Voltou" : "Acabou"}
          </BotaoAcao>
          {loja.situacao === "publicada" && (
            <Copiar texto={enderecoCompleto(caminhoDoProduto(loja.apelido, p))} rotulo="Copiar link" className="texto menor" descricao={`de ${p.nome}`} />
          )}
        </div>
      </div>
    </li>
  );
}

const exemploDePedido = (loja?: LojaComProdutos) => {
  if (!loja) return "Cria minha loja no Croki: Pipoca da Ana, em Contagem, MG";
  const produto = loja.produtos.find((p) => !p.arquivadoEm);
  return produto ? `Acabou o produto ${produto.nome} da minha loja no Croki` : "Põe pipoca doce por 8 reais na minha loja do Croki";
};

function IAs({ ias }: { ias: Awaited<ReturnType<typeof listarIAs>> }) {
  if (!ias.length) return <p className="apagado">Nenhuma IA tem acesso à sua conta.</p>;
  const soVer = ias.some((ia) => !ia.permissoes.includes(ESCREVER));
  return (
    <>
      <ul className="linhas">
        {ias.map((ia) => (
          <li key={ia.clientId}>
            <span>
              <strong>{ia.nome || "IA sem nome"}</strong><br />
              <span className="apagado menor">{ia.permissoes.includes(ESCREVER) ? "Ver e mudar" : "Só ver"}</span>
            </span>
            <BotaoAcao acao={desconectar} campos={{ ia: ia.clientId }} className="texto">Tirar acesso</BotaoAcao>
          </li>
        ))}
      </ul>
      {soVer && <p className="apagado menor">Para uma IA “Só ver” também mudar a loja, tire o acesso e conecte de novo.</p>}
    </>
  );
}

function ConectarIA({ pedido }: { pedido: string }) {
  const endereco = `${ambiente.url}/mcp/loja`;
  return (
    <div className="conectar">
      <p>Para conectar, procure “conectores” nas configurações da sua IA e adicione este endereço:</p>
      <p className="endereco">{endereco}</p>
      <Copiar texto={endereco} rotulo="Copiar endereço" className="leve" />
      <p>
        Na hora de autorizar, escolha “Ver e mudar” se quiser que ela mexa na loja. Depois é só pedir, por exemplo:
        “{pedido}”.
      </p>
    </div>
  );
}
