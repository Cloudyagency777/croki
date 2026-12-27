function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Falta a variável de ambiente ${nome}. Veja .env.exemplo.`);
  return valor;
}

export const ambiente = {
  url: obrigatoria("CROKI_URL").replace(/\/$/, ""),
  banco: obrigatoria("DATABASE_URL"),
  segredoLogin: obrigatoria("BETTER_AUTH_SECRET"),
};
