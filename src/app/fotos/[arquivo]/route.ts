import { lerFoto } from "@/lojas/fotos";
import type { Largura } from "@/lojas/tamanhos-da-foto";

export async function GET(pedido: Request, { params }: { params: Promise<{ arquivo: string }> }) {
  const [nome, id, largura] = (await params).arquivo.match(/^([0-9a-f-]{36})(?:\.jpg|-(384|828)\.webp)$/) ?? [];
  const dados = id && (await lerFoto(id, largura ? (Number(largura) as Largura) : undefined));
  if (!dados) return new Response("Foto não encontrada.", { status: 404, headers: { "Cache-Control": "no-store" } });

  // Trocar a foto cria outro id, então o nome serve de versão. Uma semana, e não mais: foto apagada precisa sumir logo.
  const headers = { "Content-Type": largura ? "image/webp" : "image/jpeg", "Cache-Control": "public, max-age=604800", ETag: `"${nome}"` };
  if (pedido.headers.get("if-none-match")?.includes(headers.ETag)) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(dados), { headers });
}
