import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { ErroParaPessoa } from "../erros";
import type { Ferramenta } from "./definir";

/** Transforma as ferramentas num conector MCP. Atende a versão nova e a antiga do protocolo. */
export function conector<C>(nome: string, titulo: string, ferramentas: Ferramenta<any, any, C>[]) {
  return (pedido: Request, contexto: C) =>
    createMcpHandler(
      () => {
        const servidor = new McpServer({ name: nome, title: titulo, version: "0.1.0" });
        for (const f of ferramentas) {
          servidor.registerTool(
            f.nome,
            {
              title: f.titulo,
              description: f.descricao,
              inputSchema: f.entrada,
              outputSchema: f.saida,
              annotations: {
                title: f.titulo,
                readOnlyHint: f.tipo === "leitura",
                destructiveHint: f.tipo === "sensivel",
                openWorldHint: false,
              },
            },
            async (entrada: unknown) => {
              try {
                const saida = await f.executar(entrada as never, contexto);
                return { content: [{ type: "text" as const, text: JSON.stringify(saida) }], structuredContent: saida };
              } catch (erro) {
                const conhecido = erro instanceof ErroParaPessoa;
                // Só o tipo do erro: a mensagem do banco pode trazer dado de pessoa.
                if (!conhecido) console.error(`[${f.nome}]`, erro instanceof Error ? erro.name : "erro");
                const texto = conhecido ? erro.message : "O Croki teve um problema e não conseguiu responder. Tente de novo em instantes.";
                return { isError: true, content: [{ type: "text" as const, text: texto }] };
              }
            },
          );
        }
        return servidor;
      },
      { maxRequestBodySize: 64 * 1024, onerror: (erro) => console.error(`[${nome}]`, erro.name) },
    ).fetch(pedido);
}
