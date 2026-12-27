import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { auth } from "@/login";

const descrever = oauthProviderAuthServerMetadata(auth);

/** Aqui a IA descobre como pedir acesso. Atende com e sem /api/auth no fim do endereço. */
export async function GET(pedido: Request) {
  const resposta = await descrever(pedido);
  if (!resposta.ok) return resposta;
  // A biblioteca anuncia DPoP sempre, mas os conectores só aceitam Bearer.
  const { dpop_signing_alg_values_supported: _, ...dados } = await resposta.json();
  return Response.json(dados);
}
