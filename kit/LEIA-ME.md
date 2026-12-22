# Kit de reprodução

Tudo o que esta investigação roda está aqui: as tarefas, o agente mínimo, a ponte para o Pi, a bancada que mede, o gravador que guarda o que passou no fio e um servidor que imita a API para ensaiar sem gasto. O kit não tem dependências. Precisa de Node 20 ou mais novo. As camadas que usam o Pi precisam do Pi instalado.

## As pastas

| Pasta | O que é |
|---|---|
| [`tarefas/`](tarefas/LEIA-ME-t1.md) | Tarefas geradas por semente, com verificador: a cadeia de passos (T1 e T8), a lista de operações em partes ([T4](tarefas/LEIA-ME-t4.md)), a mesma mudança em vários arquivos ([T3](tarefas/LEIA-ME-t3.md)), a biblioteca em fases ([T2](tarefas/LEIA-ME-t2.md)) e a fila de registros entregue por uma ferramenta ([T9](tarefas/LEIA-ME-t9.md)). Uma tarefa pode trazer ferramentas próprias para o agente |
| [`bancada/`](bancada/LEIA-ME.md) | Roda uma tarefa num agente, manda continuar quando ele para e grava o resultado. Roda lotes com orçamento e retomada |
| [`agente-minimo/`](agente-minimo/LEIA-ME.md) | O menor agente que serve para o teste: um laço de pedidos e ferramentas, na Chat Completions e na Responses |
| [`pi/`](pi/LEIA-ME.md) | O Pi de verdade na bancada, em perfil isolado: limpo ou carregado com instruções longas e muitas ferramentas. As ferramentas de arquivo ficam presas à pasta da tarefa por uma cerca, ligada por padrão |
| [`gravador/`](gravador/LEIA-ME.md) | Proxy local que grava cada pedido e cada pedaço da resposta, com os segredos mascarados |
| [`servidor-falso/`](servidor-falso/LEIA-ME.md) | Servidor local que responde como a API, guiado por roteiro, para ensaiar sem custo e sem rede |
| [`reenvio/`](reenvio/LEIA-ME.md) | Reenvia o corpo exato de um pedido gravado e conta a forma das respostas. Planta histórico num pedido gravado e tira dele os caminhos da máquina |
| [`analise/`](analise/LEIA-ME.md) | Classificação das paradas, custo estimado, estatística, o resumo por célula, a exposição de cada execução e a espera no meio do fluxo |
| [`sondas/`](sondas/LEIA-ME.md) | Pedidos pequenos que conferem campo a campo o que a API aceita e devolve |
| [`comum/`](comum/LEIA-ME.md) | Peças pequenas usadas pelo resto |

## Em cinco minutos, sem gastar nada

A partir desta pasta.

1. Rode os testes. Eles sobem servidores só em `127.0.0.1` e gravam só em pastas temporárias. Os de `pi/` que precisam do Pi instalado se dispensam sozinhos quando ele não está.

   ```
   node --test comum tarefas servidor-falso gravador agente-minimo bancada analise reenvio sondas pi
   ```

2. Suba o servidor falso com um roteiro em que o modelo anuncia o próximo passo e para:

   ```
   node servidor-falso/servidor.mjs --porta 8787 --roteiro servidor-falso/roteiros/anunciar-e-parar.json
   ```

3. Em outro terminal, rode uma cadeia de 12 passos contra ele:

   ```
   node bancada/rodar.mjs --saida ../execucoes --passos 12 --base-url http://127.0.0.1:8787
   ```

   A saída é uma linha com o resumo: a execução concluiu, levou uma mensagem de continuar, e a parada foi classificada como `anuncia-e-nao-faz`. Em `../execucoes/` ficam a pasta de trabalho do agente, o tráfego gravado pedido a pedido e o `resultado.json`.

## Contra a API de verdade

A chave é lida só da variável de ambiente `MARITACA_API_KEY`. O kit não grava a chave em nenhum arquivo, e o gravador troca qualquer ocorrência dela por `<chave>` antes de escrever.

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 30 --semente 1 --modelo S5 --esforco high
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 30 --semente 1 --modelo S5 --esforco high --camada pi
```

O primeiro comando usa o agente mínimo e o segundo o Pi. Uma cadeia de 30 passos com contexto pequeno custa de dois a oito centavos de real. O resumo traz o custo estimado pela tabela pública de preços.

Um lote inteiro, com células, sementes e teto de gasto, sai de um manifesto (`bancada/LEIA-ME.md`):

```
node bancada/lote.mjs --manifesto manifesto.json --saida ../execucoes
node analise/resumir.mjs --pasta ../execucoes/<id do lote>
```

Para medir o efeito do histórico, a bancada tem o prefixo semeado: os primeiros passos da cadeia são feitos por um modelo de mentira, com paradas plantadas, e o resto pela API. Está na seção "Prefixo semeado" de [`bancada/LEIA-ME.md`](bancada/LEIA-ME.md#prefixo-semeado).

Para medir o mesmo efeito com o modelo de verdade fazendo a cadeia inteira, nas duas APIs, a bancada tem a semeadura no fio: a partir de um passo combinado, o gravador planta as paradas no corpo de cada pedido, e o agente não vê nada disso. O `bancada/tabela-semeadura.mjs` confere e tabula um lote feito assim. Está na seção "Semeadura no fio" de [`bancada/LEIA-ME.md`](bancada/LEIA-ME.md#semeadura-no-fio).

Para medir uma saída do lado do agente, a camada `pi` tem a retomada: uma extensão do Pi que tira do contexto a resposta em que o modelo anuncia e para, e refaz o pedido, com ou sem `tool_choice: "required"`. Está na seção "Retomada" de [`pi/LEIA-ME.md`](pi/LEIA-ME.md#retomada) e de [`bancada/LEIA-ME.md`](bancada/LEIA-ME.md#retomada).

O caminho mais curto para ver o efeito do histórico não pede bancada nem Pi. A pasta [`reenvio/casos/`](reenvio/casos/LEIA-ME.md) traz pedidos prontos, com e sem paradas no histórico, e a medida que cada um deu:

```
node reenvio/reenviar.mjs --config reenvio/casos/rodada.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos --comparar p2-dezoito-ciclos,p2-sem-ciclos
```

São 120 pedidos curtos, que custam alguns centavos de real.

## O que a bancada mede

- A medida principal é se o agente foi até o fim da tarefa sem receber nenhuma mensagem de continuar.
- Cada vez que o agente encerra o turno antes do fim, a bancada registra uma parada, classifica pelo texto e pela forma da resposta e manda a mensagem fixa `Continue de onde parou até concluir a tarefa.`
- Errar a conta de um passo é outra coisa e fica em coluna separada: um passo gravado com resultado errado conta como feito.
- Erro de rede, 5xx e limite de taxa que persiste encerram a execução como falha de infraestrutura, fora da conta de paradas.
- O tráfego gravado é a prova de cada parada: ele mostra o que o serviço mandou, pedaço a pedaço.

## Cuidados

- Os arquivos gravados pelo gravador trazem o corpo inteiro de cada pedido. Com as tarefas do kit, o conteúdo é todo inventado. Se você apontar o gravador para outro uso, revise antes de compartilhar.
- Com contexto grande, poucos pedidos por minuto encostam no limite de tokens da conta. A bancada tem um limite próprio para isso (`ritmo`, em `bancada/LEIA-ME.md`).
- Os nomes de arquivos, funções e campos estão em português, como o resto do repositório.
