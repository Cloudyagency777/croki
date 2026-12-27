import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default function Entrar() {
  return (
    <main>
      <h1>Entrar</h1>
      <Suspense><FormularioEntrar /></Suspense>
    </main>
  );
}
