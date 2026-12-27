import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { VERSAO_TERMOS } from "@/legal";
import { auth } from "@/login";
import { aceitarTermos } from "@/login/aceite";

async function aceitar(dados: FormData) {
  "use server";
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) redirect("/entrar");
  await aceitarTermos(sessao.user.id, String(dados.get("versao")), dados.get("aceito") === "sim");
  revalidatePath("/painel", "layout");
}

/** Pede novo aceite a quem aceitou uma versão antiga. Não mostra nada a quem está em dia. */
export async function AceiteDosTermos() {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao || sessao.user.termosVersao === VERSAO_TERMOS) return null;
  return (
    <section>
      <h2>Os termos mudaram</h2>
      <p>Você precisa aceitar a versão nova para publicar sua loja. O que mudou:</p>
      <ul>
        <li>Agora dá para montar e publicar a loja. Ainda não há venda, pagamento nem cobrança.</li>
        <li>Quem publica responde pelo que escreve e pelas fotos, incluindo ingredientes e alergênicos.</li>
        <li>Loja publicada é pública: qualquer pessoa ou IA pode ver e copiar.</li>
        <li>O Croki pode suspender uma loja que descumpra os termos.</li>
        <li>A Política de Privacidade explica o que a loja guarda e o que fica público.</li>
      </ul>
      <form action={aceitar}>
        <input type="hidden" name="versao" value={VERSAO_TERMOS} />
        <label className="aceite">
          <input type="checkbox" name="aceito" value="sim" required />
          <span>
            Aceito os novos <a href="/termos" target="_blank">Termos de Uso</a> e li a
            nova <a href="/privacidade" target="_blank">Política de Privacidade</a>.
          </span>
        </label>
        <button>Aceitar a versão nova</button>
      </form>
    </section>
  );
}
