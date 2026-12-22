// Extensão do Pi: registra as ferramentas próprias da tarefa da bancada. A tarefa, a pasta dela, o gabarito,
// o arquivo de estado e o registro das chamadas vêm das variáveis KIT_TAREFA_*. Sem as variáveis, com tarefa
// desconhecida ou com tarefa sem ferramentas, não registra nada. Não muda o prompt de sistema.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { definicoesParaOPi } from "./ligar.mjs";

export default function (pi: ExtensionAPI) {
  const definicoes = definicoesParaOPi(process.env, {
    avisar: (frase: string) => process.stderr.write(`${frase}\n`),
  });
  for (const definicao of definicoes) {
    pi.registerTool(definicao as Parameters<ExtensionAPI["registerTool"]>[0]);
  }
}
