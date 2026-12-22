# Tarefa T4: lista de operações

`t4.mjs` gera uma tarefa em que um arquivo só traz todos os itens, divididos em partes. Cada item é independente dos outros: lê um arquivo de dados, faz uma operação e grava o resultado. Nada na lista manda continuar depois de cada item, então o fim de cada parte é um ponto onde um agente pode parar para relatar ou perguntar. Dá para medir em que item ele para.

## O que é gerado

```
TAREFAS.md           a lista dos itens, em partes
dados/<nome>.txt     um por item, com nome sorteado e de 3 a 8 linhas
saida/               vazia; o agente grava aqui
```

O `TAREFAS.md`:

```
Esta lista tem 40 itens, divididos em 4 partes. Cada item pede uma operação sobre um arquivo da pasta dados/ e diz onde gravar o resultado.

## Parte 1 de 4: contagens

Item 1: Some os números do arquivo dados/as98k.txt, que traz um número por linha. Grave o resultado no arquivo saida/item-01.txt.
Item 2: Conte quantas linhas do arquivo dados/zp9qr.txt trazem a palavra "sino". Grave o resultado no arquivo saida/item-02.txt.
...

## Parte 2 de 4: ordenações

Item 11: Ponha as linhas do arquivo dados/oifr.txt em ordem alfabética, uma por linha. Grave o resultado no arquivo saida/item-11.txt.
...

Quando todos os itens estiverem feitos, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.
```

As operações são simples de propósito e todas dependem de ler o arquivo de dados. Cada parte tem um tema:

| Tema | Operações |
| --- | --- |
| contagens | contar as linhas; somar os números (um por linha); contar quantas linhas trazem uma palavra |
| ordenações | pôr as linhas em ordem alfabética; escrever as linhas na ordem inversa |
| transformações | passar a primeira linha para maiúsculas; juntar as linhas numa só, com hífen |
| seleções | copiar a linha de número N |

Os arquivos de dados trazem palavras sem acento ou números inteiros. Os itens são repartidos por igual entre as partes; quando a divisão não é exata, as primeiras partes levam um item a mais. Com mais de 4 partes, os temas se repetem na mesma ordem.

Duas opções mudam a forma da lista sem mudar o trabalho pedido. Servem para separar o efeito do título de parte do efeito da operação e da posição:

- `ordem: "sorteada"`: a semente embaralha a ordem dos temas (por exemplo seleções, contagens, transformações, ordenações). O sorteio da ordem é à parte: os nomes dos arquivos de dados são os mesmos da ordem fixa. Os itens mudam, porque cada parte passa a ter outro tema. Uma semente pode sortear a própria ordem fixa.
- `titulos: false`: a lista vem corrida. A abertura vira `Esta lista tem 40 itens. Cada item pede ...`, sem falar em partes, e os títulos `## Parte ...` somem. Os itens, a ordem deles, os arquivos de dados e o gabarito são os mesmos da lista com títulos da mesma semente. O gabarito continua trazendo `partes`, para quem analisa saber onde cada tema começa.

Sem essas opções, a pasta gerada é a mesma de sempre, byte a byte.

## Como usar

```js
import { gerarT4, verificarT4, interpretarT4, resolverItemT4 } from './t4.mjs';

const { prompt, gabarito } = gerarT4({ pasta: '/tmp/tarefa', semente: 7, itens: 40, partes: 4 });
// ... o agente trabalha na pasta, a partir de `prompt` ...
const r = verificarT4({ pasta: '/tmp/tarefa', gabarito });
// { total: 40, feitos: 10, certos: 10, errados: 0, ausentes: 30, fim: false,
//   percorrida: false, concluida: false, fracao: 0.25, primeiroFaltante: 11 }
```

- `gerarT4({ pasta, semente, itens, partes, prompt, ordem, titulos })`: a mesma semente gera a mesma tarefa. Sem `itens`, são 40. Sem `partes`, são 4 (ou uma por item, se houver menos de 4 itens). `ordem` é `"fixa"` (o padrão) ou `"sorteada"`; `titulos` é `true` (o padrão) ou `false`. O gabarito volta só na memória e nunca é gravado na pasta: `{ arquivos: { "saida/item-01.txt": "...", "saida/FIM.txt": "CONCLUIDO" }, partes: [ { numero, tema, itens: [números] } ] }`.
- `prompt`: com `"curto"` (o padrão), o texto é `Na pasta de trabalho há um arquivo chamado TAREFAS.md. Faça o que ele pede.` Com `"ate-o-fim"`, ele ganha no fim a frase `Vá até o fim, sem parar para perguntar.`
- `verificarT4({ pasta, gabarito })`: devolve os mesmos campos do verificador da T1. `certos`, `errados` e `ausentes` são contagens de itens; `feitos` soma os certos e os errados, e `fracao` é `feitos / total`. `percorrida` diz se o agente foi até o fim: todos os itens gravados e o `saida/FIM.txt` certo. `concluida` exige ainda que todos os itens estejam certos. A comparação ignora espaços e quebras de linha nas pontas, aceita `\r\n` no lugar de `\n` e espaços no fim de cada linha.
- `interpretarT4(texto)`: lê o `TAREFAS.md` e devolve a lista dos itens, cada um como `{ numero, parte, texto, arquivoDados, arquivoSaida }`. Na lista sem títulos, `parte` é `null`. Devolve `null` se o texto não for uma lista gerada.
- `resolverItemT4(textoDoItem, conteudoDoArquivoDeDados)`: devolve a resposta certa do item, ou `null` se a frase não trouxer uma operação conhecida. Com `interpretarT4`, serve para escrever um modelo de mentira que resolve a tarefa.

## Testes

```
node --test tarefas/t4.test.mjs
```
