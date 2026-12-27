import { ferramentasLoja } from "@/ferramentas/loja";
import { conector } from "@/ferramentas/mcp";
import { conferirAcessoLoja } from "@/login/acesso-ia";

const atender = conector("croki-loja", "Croki Loja", ferramentasLoja);

async function responder(pedido: Request) {
  const acesso = await conferirAcessoLoja(pedido);
  return acesso instanceof Response ? acesso : atender(pedido, { usuarioId: String(acesso.extra!.usuarioId) });
}

export { responder as DELETE, responder as GET, responder as POST };
