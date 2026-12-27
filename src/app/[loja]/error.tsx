"use client";

export default function Erro() {
  return (
    <main>
      <h1>Não deu para abrir agora</h1>
      <p>O problema é do nosso lado, não do seu celular. Espere um pouco e tente de novo.</p>
      <button type="button" onClick={() => location.reload()}>Tentar de novo</button>
    </main>
  );
}
