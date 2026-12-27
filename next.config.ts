import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Título e foto da prévia sempre no <head>. Fora da lista do Next, um leitor de link simples não veria a foto.
  htmlLimitedBots: /.*/,
  images: {
    // Desliga o redutor do Next. Os tamanhos são os que o Croki deixa prontos no envio, mais a foto inteira.
    loader: "custom",
    loaderFile: "./src/lojas/tamanhos-da-foto.ts",
    imageSizes: [384],
    deviceSizes: [828, 1200],
  },
  async headers() {
    return [
      {
        source: "/:caminho*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Impede que outro site mostre a página de autorização dentro de uma moldura.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      { source: "/marca/:arquivo", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
  },
};

export default config;
