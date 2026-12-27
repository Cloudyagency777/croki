import { createMcpHandler, McpServer, type AuthInfo } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { ErroParaPessoa } from "../erros";
import { DA_LOJA } from "../login/permissoes";
import { conferirEntrada } from "./conferir";
import type { Ferramenta, Tipo } from "./definir";

type Opcoes = {
  /** Tamanho do pedido, em bytes. */
  tamanhoMaximo?: number;
  /** Permissão que cada tipo de ferramenta exige. Sem isto, o conector não pede login. */
  permissoes?: Record<Tipo, string>;
};

// O SDK só publica o formato. Quem confere é conferirEntrada, porque o SDK responderia em inglês.
const soPublicar = (entrada: z.ZodObject) => ({
  "~standard": { ...entrada["~standard"], validate: (value: unknown) => ({ value }) },
});

/** Transforma as ferramentas num conector MCP. Atende a versão nova e a antiga do protocolo. */
export function conector<C>(
  nome: string, titulo: string, ferramentas: Ferramenta<any, any, C>[], { tamanhoMaximo = 64 * 1024, permissoes }: Opcoes = {},
) {
  return (pedido: Request, contexto: C, acesso?: AuthInfo) => {
    const permitida = (f: Ferramenta<any, any, C>) => !permissoes || !!acesso?.scopes.includes(permissoes[f.tipo]);
    return createMcpHandler(
      () => {
        const servidor = new McpServer({ name: nome, title: titulo, version: "0.2.0" });
        for (const f of ferramentas) {
          servidor.registerTool(
            f.nome,
            {
              title: f.titulo,
              description: f.descricao,
              inputSchema: soPublicar(f.entrada),
              outputSchema: f.saida,
              annotations: {
                title: f.titulo,
                readOnlyHint: f.tipo === "leitura",
                destructiveHint: f.tipo === "sensivel",
                idempotentHint: f.tipo === "leitura" || f.repetivel === true,
                openWorldHint: f.externa === true,
              },
              // 403 com o que falta pedir, para a IA abrir uma nova autorização. O texto vai num cabeçalho: só ASCII.
              scopeChallenge: () => permitida(f) ? undefined : {
                scopes: [...DA_LOJA], errorDescription: "Este acesso serve apenas para ver a loja. Para mudar, a pessoa precisa autorizar de novo.",
              },
            },
            async (recebido: unknown) => {
              try {
                // Segunda barreira, caso alguma versão do protocolo não passe pela de cima.
                if (!permitida(f)) throw new ErroParaPessoa("Este acesso serve só para ver a loja. Nada foi mudado.");
                const saida = await f.executar(conferirEntrada(f.entrada, recebido), contexto);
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
      { maxRequestBodySize: tamanhoMaximo, onerror: (erro) => console.error(`[${nome}]`, erro.name) },
    ).fetch(pedido, { authInfo: acesso });
  };
}
