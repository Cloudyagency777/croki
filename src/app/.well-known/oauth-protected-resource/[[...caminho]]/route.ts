import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { auth, RECURSO_LOJA } from "@/login";
import { ESCREVER, LER } from "@/login/permissoes";

const recurso = oauthProviderResourceClient(auth).getActions();

/** Diz à IA onde pedir acesso. Só existe para o conector da loja: o do cliente não pede login. */
export async function GET(_: Request, { params }: { params: Promise<{ caminho?: string[] }> }) {
  if ((await params).caminho?.join("/") !== "mcp/loja") return new Response(null, { status: 404 });
  return Response.json(await recurso.getProtectedResourceMetadata({
    resource: RECURSO_LOJA, resource_name: "Croki Loja", scopes_supported: [LER, ESCREVER], bearer_methods_supported: ["header"],
    // A biblioteca anuncia DPoP por padrão, mas o conector só aceita Bearer.
    dpop_signing_alg_values_supported: undefined,
  }));
}
