/** DDDs que existem, celular com 9 na frente ou fixo. */
const NUMERO = /^(?:[14689][1-9]|2[12478]|3[1-578]|5[1345]|7[134579])(?:9\d{8}|[2-5]\d{7})$/;

/** Aceita o número como a pessoa escreve e guarda como o link pede: 5531999998888. Vazio quando não é um número com DDD. */
export function lerWhatsapp(digitado: string): string | undefined {
  if (!/^\+?[\d\s().-]+$/.test(digitado)) return undefined;
  // Só tira o 55 quando sobra um número inteiro: 55 também é o DDD de Santa Maria.
  const numero = digitado.replace(/\D/g, "").replace(/^55(?=\d{10})/, "").replace(/^0/, "");
  return NUMERO.test(numero) ? `55${numero}` : undefined;
}

/** 5531999998888 vira (31) 99999-8888 */
export const whatsappPorExtenso = (numero: string) => numero.replace(/^55(\d\d)(\d+)(\d{4})$/, "($1) $2-$3");

/** Abre a conversa com a loja. A mensagem já escrita só vai se a pessoa mandar. */
export const linkDoWhatsapp = (numero: string, mensagem?: string) =>
  `https://wa.me/${numero}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}`;
