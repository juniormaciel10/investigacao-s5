// Extensão do Pi: barra, antes de executar, toda chamada das ferramentas nativas de arquivo (read, write,
// edit, ls, grep, find) que sai da pasta dada em KIT_CERCA_PASTA. A chamada barrada chega ao modelo como
// resultado com erro, com um texto fixo. KIT_CERCA_REGISTRO, opcional, é o arquivo que recebe uma linha por
// chamada barrada. Sem KIT_CERCA_PASTA, não faz nada. Não registra ferramenta, não muda o prompt de sistema
// e não acrescenta mensagem à conversa.
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { avaliarChamada, lerConfiguracao, linhaDoRegistro, TEXTO } from "./decidir.mjs";

export default function (pi: ExtensionAPI) {
  const config = lerConfiguracao(process.env);
  if (config === null) return;

  let avisou = false;

  function registrar(ferramenta: string, campo: string | null) {
    if (config === null || config.registro === null) return;
    try {
      mkdirSync(dirname(config.registro), { recursive: true });
      appendFileSync(config.registro, `${JSON.stringify(linhaDoRegistro({ ferramenta, campo }))}\n`, "utf8");
    } catch {
      // Falha ao gravar o registro não libera a chamada e não interrompe o agente.
    }
  }

  pi.on("tool_call", (event, ctx) => {
    let avaliacao: { barrar: boolean; campo: string | null; motivo: string | null };
    try {
      avaliacao = avaliarChamada({ pasta: config.pasta, pastaDoPi: ctx?.cwd, ferramenta: event.toolName, argumentos: event.input });
    } catch {
      avaliacao = { barrar: true, campo: null, motivo: "falha" };
    }
    if (!avaliacao.barrar) return undefined;
    if (avaliacao.motivo === "outra-pasta" && !avisou) {
      avisou = true;
      process.stderr.write("A cerca só vale para a pasta em que o Pi foi aberto. As ferramentas de arquivo ficam barradas.\n");
    }
    registrar(String(event.toolName), avaliacao.campo);
    return { block: true, reason: TEXTO };
  });
}
