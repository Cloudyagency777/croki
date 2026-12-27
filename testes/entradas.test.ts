import { describe, expect, it } from "vitest";
import { centavosDoTexto, emReais } from "../src/lojas/dinheiro";
import { emEndereco, idNoCaminho } from "../src/lojas/enderecos";
import { entradaCriarLoja, entradaCriarProduto, entradaEditarLoja, temNumeroDeCartao } from "../src/lojas/entradas";
import { linkDoWhatsapp, whatsappPorExtenso } from "../src/lojas/whatsapp";

// Números públicos de teste das bandeiras.
const CARTOES = ["4111111111111111", "4111 1111 1111 1111", "5555-5555-5555-4444", "378282246310005", "30569309025904", "6011.1111.1111.1117"];

describe("número de cartão", () => {
  it("é recusado em qualquer texto", () => {
    for (const cartao of CARTOES) {
      expect(temNumeroDeCartao(`paga no ${cartao} val 12/30`), cartao).toBe(true);
      for (const campo of ["nome", "descricao", "ingredientes", "alergenicos"]) {
        const lido = entradaCriarProduto.safeParse({ nome: "Pipoca", preco_centavos: 800, [campo]: cartao });
        expect(lido.success, campo).toBe(false);
      }
      expect(entradaCriarProduto.safeParse({ nome: "Pipoca", opcoes: [{ nome: cartao, preco_centavos: 800 }] }).success).toBe(false);
      for (const campo of ["nome", "descricao", "cidade", "bairro"]) {
        expect(entradaCriarLoja.safeParse({ nome: "Pipoca da Ana", cidade: "Belo Horizonte", uf: "MG", [campo]: cartao }).success, campo).toBe(false);
      }
    }
  });
  it("não barra telefone, CNPJ, CPF nem preço", () => {
    for (const ok of ["+55 31 99999-9999", "11.222.333/0001-81", "529.982.247-25", "R$ 8,00, R$ 12,00 e R$ 15,00", "4111 1111 1111 1112"]) {
      expect(temNumeroDeCartao(ok), ok).toBe(false);
    }
  });
});

describe("WhatsApp da loja", () => {
  const ler = (whatsapp: string) => entradaEditarLoja.safeParse({ whatsapp });

  it("entende o número do jeito que a pessoa escreve", () => {
    for (const [escrito, guardado] of [
      ["(31) 99999-8888", "5531999998888"], ["31999998888", "5531999998888"], ["+55 31 99999-8888", "5531999998888"],
      ["031 99999 8888", "5531999998888"], ["(31) 3333-4444", "553133334444"], ["55 31 3333-4444", "553133334444"],
      // DDD 55, com e sem o código do Brasil.
      ["55 99999-8888", "5555999998888"], ["+55 55 99999-8888", "5555999998888"], ["", null],
    ] as const) expect(ler(escrito).data?.whatsapp, escrito).toBe(guardado);
    expect(whatsappPorExtenso("5531999998888")).toBe("(31) 99999-8888");
    expect(whatsappPorExtenso("553133334444")).toBe("(31) 3333-4444");
    expect(linkDoWhatsapp("5531999998888", "Oi! Vi: 100% cacau & coco")).toBe("https://wa.me/5531999998888?text=Oi!%20Vi%3A%20100%25%20cacau%20%26%20coco");
  });

  it("recusa número sem DDD, de fora, com texto ou de cartão", () => {
    for (const errado of ["99999-8888", "(20) 99999-8888", "(31) 89999-8888", "+1 415 555 2671", "31999998888 Ana", "wa.me/5531999998888", ...CARTOES]) {
      expect(ler(errado).success, errado).toBe(false);
    }
  });
});

it("a loja não pode se passar pelo Croki", () => {
  const loja = { nome: "Pipoca da Ana", cidade: "Betim", uf: "mg" };
  expect(entradaCriarLoja.safeParse(loja).data?.uf).toBe("MG");
  for (const nome of ["Croki", "Suporte CROKI", "croki-oficial"]) expect(entradaCriarLoja.safeParse({ ...loja, nome }).success, nome).toBe(false);
  expect(entradaCriarLoja.safeParse({ ...loja, apelido: "suporte-croki" }).success).toBe(false);
  expect(entradaCriarLoja.safeParse({ ...loja, nome: "Crokinho da Vó" }).success).toBe(true);
});

it("lê o preço como a pessoa escreve", () => {
  const casos: [string, number | null][] = [["8,50", 850], ["8", 800], ["R$ 1.200,00", 120000], ["8.5", 850], ["1.200", 120000], ["0,5", 50], ["", null], ["8,505", null], ["-8", null], ["oito", null]];
  for (const [texto, centavos] of casos) expect(centavosDoTexto(texto), texto).toBe(centavos);
  expect(emReais(850)).toBe("R$ 8,50");
});

it("monta e lê os links", () => {
  expect(emEndereco("Pipoca da Ação & Cia!")).toBe("pipoca-da-acao-cia");
  expect(emEndereco("🍿")).toBe("");
  expect(emEndereco("a".repeat(39) + " b")).toHaveLength(39);
  expect(idNoCaminho("pipoca-doce-1a2b3c4d")).toBe("1a2b3c4d");
  expect(idNoCaminho("1a2b3c4d")).toBe("1a2b3c4d");
  expect(idNoCaminho("pipoca-doce")).toBeUndefined();
});
