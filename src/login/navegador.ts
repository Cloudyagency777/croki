"use client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./index";

export const login = createAuthClient({
  // O segundo plugin leva adiante o pedido da IA depois que a pessoa entra.
  plugins: [inferAdditionalFields<typeof auth>(), oauthProviderClient()],
});

const MENSAGENS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha não conferem.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 10 caracteres.",
  PASSWORD_TOO_LONG: "A senha pode ter no máximo 128 caracteres.",
  INVALID_PASSWORD: "A senha não confere.",
  USER_ALREADY_EXISTS: "Já existe uma conta com esse e-mail. Tente entrar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Já existe uma conta com esse e-mail. Tente entrar.",
  TERMOS_NAO_ACEITOS: "Os termos mudaram. Recarregue a página e leia de novo.",
};

export function explicarErro(erro: { code?: string; status?: number }): string {
  if (erro.status === 429) return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  return MENSAGENS[erro.code ?? ""] ?? "Não deu certo e nada foi alterado. Tente de novo em instantes.";
}
