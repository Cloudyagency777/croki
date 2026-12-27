import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { auth } from "@/login";

// Aqui a IA descobre como pedir acesso. Atende com e sem /api/auth no fim do endereço.
export const GET = oauthProviderAuthServerMetadata(auth);
