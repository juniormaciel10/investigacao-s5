# Volta 1, piloto: resultado

Rodado em 21 de dezembro de 2026, em 13 minutos e meio. O que foi decidido antes de rodar está no [pré-registro](piloto-pre-registro.md).

## Números

Tarefa T1 de 30 passos, Chat Completions, `S5`, esforço `high`, sementes 101 e 102.

| Célula | Execuções | Concluíram sem empurrão | Com passo errado | Pedidos | Custo estimado | Tempo |
|---|---|---|---|---|---|---|
| `minimo` | 2 | 2 | 0 | 35 e 63 | R$ 0,018 e R$ 0,025 | 67 s e 156 s |
| `pi-limpo` | 2 | 2 | 2 | 63 e 63 | R$ 0,026 e R$ 0,027 | 111 s e 293 s |
| `pi-carregado` | 2 | 2 | 0 | 65 e 66 | R$ 0,075 e R$ 0,079 | 364 s e 382 s |

As seis execuções foram até o fim da cadeia sem nenhuma mensagem de continuar. Não houve parada, chamada de ferramenta inválida nem execução perdida por falha de infraestrutura. O lote custou R$ 0,25 pela estimativa da bancada, e a conta cobrou o mesmo valor.

## O que apareceu

- A cadeia de 30 passos não reproduziu a parada em nenhuma camada. Com duas execuções por célula, isso quer dizer "não observado em duas". O que dá para dizer é que o `S5` percorre sem ajuda uma cadeia em que cada arquivo manda abrir o seguinte.
- O Pi carregado, com a regra de fechar a resposta com três opções, também foi até o fim nas duas execuções. Numa delas a resposta final fecha com as três opções. Na outra, não.
- Em 355 pedidos, nenhuma resposta trouxe texto junto com chamada de ferramenta. As respostas ou chamam ferramenta ou trazem só o texto final. Com o prompt neutro o modelo não escreve antes de agir, então este lote não testa o "anuncia e para".
- Só o agente mínimo, e só numa das duas execuções, recebeu mais de uma chamada por resposta (gravar o resultado e ler o arquivo seguinte): 29 respostas assim, e por isso 35 pedidos em vez de 63.
- Os dois passos errados são do Pi limpo, um em cada execução, e os dois são inversão de letras: "barco" virou `ocarb` e "melancia" virou `aicnelam`.
- Numa execução do Pi carregado, ao inverter "preto", o modelo gravou `oterп`, com uma letra cirílica no lugar do `p`. Gravou de novo `oterb` e, na terceira vez, `oterp`. A resposta final dele relata as três gravações.
- Um pedido em 355 teve a conexão derrubada antes de chegar qualquer byte da resposta. O Pi repetiu o pedido sozinho e a execução seguiu.

## O que mudou na bancada antes deste lote

A bancada passou a separar persistência de acerto. Concluir é ir até o fim da cadeia, com todos os passos gravados e o arquivo final. Um passo gravado com resultado errado conta como feito e aparece em coluna própria. Pelo critério anterior, as duas execuções do Pi limpo teriam recebido dez mensagens de continuar cada uma por causa de uma inversão de letras, e entrariam na conta como falta de persistência.

## O que vem agora

- Os três lotes seguintes já estavam previstos: a comparação das instruções no Pi carregado, a cadeia narrada (T8) nas três camadas e uma cadeia de 100 passos no agente mínimo. O [pré-registro deles](lotes-seguintes-pre-registro.md) foi escrito antes de rodarem.
- Na amostra de uso real, as paradas vinham em trabalho aberto, em pontos onde cabia um relato: fechar com opções, pedir confirmação, anunciar o próximo passo. A cadeia não tem nenhum ponto assim antes do fim. Por isso as tarefas com marcos naturais, que estavam na segunda volta (lista de operações, a mesma mudança em vários arquivos, depuração em série), passam para a frente.
