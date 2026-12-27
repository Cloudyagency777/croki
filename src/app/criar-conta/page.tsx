import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioCriarConta } from "./formulario";

export const metadata: Metadata = { title: "Criar conta" };

export default function CriarConta() {
  return (
    <main>
      <h1>Criar conta</h1>
      <Suspense><FormularioCriarConta /></Suspense>
    </main>
  );
}
