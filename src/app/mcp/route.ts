import { ferramentasCliente } from "@/ferramentas/cliente";
import { conector } from "@/ferramentas/mcp";

const atender = conector("croki", "Croki", ferramentasCliente);
const responder = (pedido: Request) => atender(pedido, undefined);

export { responder as DELETE, responder as GET, responder as POST };
