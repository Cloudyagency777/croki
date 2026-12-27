import { ferramentasLoja } from "@/ferramentas/loja";
import { conector } from "@/ferramentas/mcp";
import { TAMANHO_MAXIMO_FOTO } from "@/lojas/fotos";
import { conferirAcessoLoja } from "@/login/acesso-ia";
import { ESCREVER, LER } from "@/login/permissoes";

const atender = conector("croki-loja", "Croki Loja", ferramentasLoja, {
  // Uma foto em base64 ocupa 4/3 do tamanho dela. O resto é folga para os outros campos.
  tamanhoMaximo: Math.ceil((TAMANHO_MAXIMO_FOTO * 4) / 3) + 64 * 1024,
  permissoes: { leitura: LER, escrita: ESCREVER, sensivel: ESCREVER },
});

async function responder(pedido: Request) {
  const acesso = await conferirAcessoLoja(pedido);
  return acesso instanceof Response ? acesso : atender(pedido, { usuarioId: String(acesso.extra!.usuarioId) }, acesso);
}

export { responder as DELETE, responder as GET, responder as POST };
