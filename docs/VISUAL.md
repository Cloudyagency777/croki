# Visual do Croki

A ideia: a caixa branca de traço grosso é o balcão, e o mascote atende atrás dela. Letra enorme e apertada, amarelo forte e marrom quase preto, tudo tirado do logo.

O Croki aparece com força nas telas dele (início, busca, entrar, criar conta, autorizar e painel). Na página de uma loja, quem aparece é a loja: o Croki assina só no rodapé.

As medidas moram em `:root`, no começo de `src/app/estilo.css`. As peças do início e da busca ficam em `src/app/_site/`.

## Cores

| Nome | Cor | Para quê | Contraste |
|---|---|---|---|
| `--milho` | `#ffc92a` | faixa do topo, cartaz, etiqueta "Aberta" | marrom em cima: 12,0 |
| `--tinta` | `#210f0b` | letra, traço, botão principal, parte de quem vende | branco em cima: 18,5. Creme: 15,1 |
| `--creme` | `#f2e8cd` | contorno, lugar de foto que falta, etiqueta "Demonstração" | marrom em cima: 15,1 |
| `--apagado` | `#6a554c` | texto de apoio, só no branco | no branco: 7,0 |
| `--borda` | `#8a776d` | borda de campo | no branco: 4,2 |
| `--erro` | `#b3261e` | erro, sempre com palavras | no branco: 6,5 |

Amarelo nunca é letra no branco (1,5). Cor nunca é o único aviso: "Aberta" e "Esgotado" estão sempre escritos.

## Logo e mascote

- `croki.svg` no claro e no amarelo. `croki-claro.svg` no escuro.
- Não redesenhar, esticar, girar, mudar a cor nem escrever "croki" com outra letra no lugar do logo.
- O mascote sozinho é um recorte do próprio logo (`Mascote`), sem arquivo novo.
- Ele aparece uma vez por tela, sempre apoiado na borda de cima de um balcão, nunca solto.
- Onde ele trabalha: início, busca sem resultado, entrar e criar conta. Fora disso, não. Nunca na página de uma loja, nem ao lado de permissão, pagamento ou exclusão.

## Letras

- Uma família só, Bricolage Grotesque, já no projeto. Peso 800 e letras juntas nos títulos, 400 no texto.
- `--cartaz` (40 a 96 px) para o título da faixa amarela. `--titulo` (30 a 48 px) para o título de seção. Texto com 17 px. Nada abaixo de 14 px.
- Títulos dizem o que a tela faz: "O que você quer comer?", "Entrar". Sem frase de efeito.

## Balcão, botões e campos

- Balcão (`.balcao`): fundo branco, traço de 3 px, canto de 16 px. Um por tela, para a ação principal.
- Botão e campo: borda de 2 px, canto de 12 px, altura mínima de 52 px. Outros toques: 44 px.
- Um botão cheio por parte da tela. Os outros são só contorno (`leve`).
- Foco sempre visível. Tudo funciona com teclado, com a letra em 200% e, no início e na busca, sem JavaScript.

## Fotos

- A foto é da loja ou do produto. O Croki não completa com banco de imagens.
- Passam sempre pelo `Foto`, que pede o tamanho certo. Só a primeira da busca carrega na frente do resto.
- Sem foto, o nome vira letreiro no fundo creme. Não inventar imagem.

## O que não fazer

- Degradê, sombra, vidro fosco, emoji como ícone, cartões iguais em grade.
- Nota, avaliação, contagem, selo ou urgência que não venha de um dado de verdade.
- Atalho de comida que não acha nada.
- Loja de demonstração sem o aviso de que nada ali está à venda.
- Copiar cor, ícone, texto ou disposição de outro app de comida.
