"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const LADO_MAXIMO = 1200;

/** Diminui a foto no próprio celular, para gastar menos internet. Se ele não conseguir, vai a original e o servidor reduz. */
async function reduzir(arquivo: File): Promise<Blob> {
  // Navegador que não conhece isto também não desvira a foto tirada com o celular em pé. O servidor desvira.
  if (!CSS.supports("image-orientation", "from-image")) return arquivo;
  const endereco = URL.createObjectURL(arquivo);
  try {
    const imagem = new window.Image();
    imagem.src = endereco;
    await imagem.decode();
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    const tela = document.createElement("canvas");
    tela.width = Math.round(imagem.naturalWidth * escala);
    tela.height = Math.round(imagem.naturalHeight * escala);
    const pincel = tela.getContext("2d")!;
    pincel.fillStyle = "#fff";
    pincel.fillRect(0, 0, tela.width, tela.height);
    pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
    const menor = await new Promise<Blob | null>((pronta) => tela.toBlob(pronta, "image/jpeg", 0.85));
    return menor && menor.size < arquivo.size ? menor : arquivo;
  } catch {
    return arquivo;
  } finally {
    URL.revokeObjectURL(endereco);
  }
}

/** Para onde vai a foto. É o que a rota /painel/foto entende. */
export type Destino = "para=capa" | "para=perfil" | `para=produto&produto=${string}`;

/** Uma foto recusada seria recusada de novo. A que não chegou pode ser mandada outra vez. */
type Falha = { erro: string; recusada: boolean };

/** Não devolve nada quando deu certo. Usa XMLHttpRequest porque o fetch não conta quanto já foi enviado. */
export function mandarFoto(destino: Destino, foto: Blob, andamento: (porcento: number) => void) {
  return new Promise<Falha | undefined>((terminar) => {
    const pedido = new XMLHttpRequest();
    const falhou = () => terminar({ erro: "A foto não chegou ao Croki. Confira a internet e tente de novo.", recusada: false });
    pedido.open("POST", `/painel/foto?${destino}`);
    pedido.responseType = "json";
    pedido.timeout = 180_000;
    pedido.upload.onprogress = (e) => andamento(Math.round((100 * e.loaded) / e.total));
    pedido.onload = () => {
      if (pedido.status === 200) terminar(undefined);
      else if (pedido.response?.erro) terminar({ erro: pedido.response.erro, recusada: true });
      else falhou();
    };
    pedido.onerror = pedido.ontimeout = falhou;
    pedido.send(foto);
  });
}

export function Andamento({ porcento }: { porcento: number }) {
  // Depois de 100%, o servidor ainda prepara e guarda.
  return porcento < 100
    ? <><progress max={100} value={porcento} aria-label="Envio da foto" /> Enviando a foto: {porcento}%</>
    : <><progress aria-label="Guardando a foto" /> Guardando a foto…</>;
}

type Formato = "capa" | "perfil" | "produto";
type Quadro = {
  atual?: string | null;
  formato: Formato;
  /** Completa "Escolher" e "Trocar". Ex.: "foto do produto" */
  nome: string;
  /** Tamanho máximo que o servidor aceita, em bytes. */
  maximo: number;
};

/** Mostra a foto e deixa escolher outra. Quem usa decide o que fazer com a escolhida, que já vem reduzida. */
export function EscolherFoto({ atual, nova, formato, nome, maximo, ocupado, aoPreparar, aoEscolher, children }: Quadro & {
  nova?: Blob;
  ocupado?: boolean;
  /** Recebe a foto antes de ela ficar pronta, para quem pode precisar esperar. Vem vazia quando a foto não serve. */
  aoPreparar?: (foto: Promise<Blob | undefined>) => void;
  aoEscolher: (foto: Blob) => void;
  children?: React.ReactNode;
}) {
  const [endereco, setEndereco] = useState("");
  const [preparando, setPreparando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!nova) return setEndereco("");
    const url = URL.createObjectURL(nova);
    setEndereco(url);
    return () => URL.revokeObjectURL(url);
  }, [nova]);

  async function escolher(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    // Assim dá para escolher a mesma foto de novo.
    evento.target.value = "";
    if (!arquivo) return;
    setErro("");
    setPreparando(true);
    const preparo = reduzir(arquivo).then((foto) => (foto.size > maximo ? undefined : foto));
    aoPreparar?.(preparo);
    const foto = await preparo;
    setPreparando(false);
    if (foto) aoEscolher(foto);
    else setErro(`Essa foto passa de ${Math.floor(maximo / 1024 / 1024)} MB. Escolha uma menor.`);
  }

  const temFoto = !!(endereco || atual);
  return (
    <div className={`foto-campo ${formato}`}>
      <label className={temFoto ? "foto-quadro" : "foto-quadro vazia"}>
        <span className="foto-imagem">
          {endereco ? <img src={endereco} alt="" />
            : atual ? <Image src={atual} alt="" fill loading="eager" sizes={formato === "capa" ? "(min-width: 34rem) 34rem, 100vw" : "10rem"} /> : null}
        </span>
        <span className="foto-acao">{temFoto ? "Trocar" : "Escolher"} {nome}</span>
        <input type="file" accept="image/*" className="so-leitor" onChange={escolher} disabled={ocupado || preparando} />
      </label>
      <p className="andamento" role="status">{preparando ? "Preparando a foto…" : children}</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </div>
  );
}

/** Foto de algo que já existe: escolheu, vai na hora. */
export function TrocarFoto({ destino, ...quadro }: Quadro & { destino: Destino }) {
  const rota = useRouter();
  const [nova, setNova] = useState<Blob>();
  const [porcento, setPorcento] = useState<number>();
  const [falha, setFalha] = useState<Falha>();

  async function enviar(foto: Blob) {
    setNova(foto);
    setFalha(undefined);
    setPorcento(0);
    const resultado = await mandarFoto(destino, foto, setPorcento);
    setPorcento(undefined);
    setFalha(resultado);
    if (!resultado) rota.refresh();
  }

  return (
    <>
      {/* Se não chegou, volta a aparecer a foto que está valendo. */}
      <EscolherFoto {...quadro} nova={falha ? undefined : nova} ocupado={porcento !== undefined} aoEscolher={enviar}>
        {porcento !== undefined && <Andamento porcento={porcento} />}
      </EscolherFoto>
      {falha && (
        <div className="erro" role="alert">
          {falha.erro}
          {nova && !falha.recusada && <button type="button" className="leve" onClick={() => enviar(nova)}>Mandar a mesma foto de novo</button>}
        </div>
      )}
    </>
  );
}
