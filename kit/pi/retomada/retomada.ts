// Extensão do Pi: quando o modelo encerra o turno com um anúncio e sem chamada de ferramenta,
// tira essa resposta do contexto e pede outra, com o mesmo pedido. Não registra ferramenta
// e não muda o prompt de sistema. A configuração vem das variáveis KIT_RETOMADA_*.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { chaveDoTexto, decidir, lerConfiguracao, linhaDoLimite, trecho } from "./gatilho.mjs";

type Bloco = { type?: string; text?: string; name?: string; arguments?: unknown };

// Intervenção à espera da resposta nova, para o registro dizer se ela veio com chamada.
type Pendente = { quando: string; modo: string; gatilho: string; tentativa: number; motivo: string; texto: string };

export default function (pi: ExtensionAPI) {
  const config = lerConfiguracao(process.env);

  // Novas tentativas já feitas para a parada em curso. Volta a zero quando o modelo chama ferramenta
  // e a cada novo pedido do usuário que inicia o agente.
  let feitas = 0;
  // Intervenções desde o último pedido do usuário. Não volta a zero quando o modelo chama ferramenta.
  let noTurno = 0;
  // Chamadas de ferramenta feitas desde a última intervenção (um resumo do nome e dos argumentos de cada uma),
  // e quantas vezes cada par de texto descartado e chamadas anteriores já apareceu numa primeira tentativa
  // desde o último pedido do usuário. O par se repete quando o modelo alterna a mesma chamada e o mesmo
  // anúncio, sem avançar. As tentativas seguidas da mesma parada ficam fora dessa conta: o limite delas é `feitas`.
  let chamadasDesdeAUltima: string[] = [];
  const descartados = new Map<string, number>();
  // Verdadeiro entre a decisão de refazer no modo "obrigar" e o pedido seguinte ao modelo.
  let obrigarProximo = false;
  let pendente: Pendente | null = null;

  const ativa = () => config.sinal === null || existsSync(config.sinal);

  function registrar(linha: Record<string, unknown>) {
    if (config.registro === null) return;
    try {
      mkdirSync(dirname(config.registro), { recursive: true });
      appendFileSync(config.registro, `${JSON.stringify(linha)}\n`, "utf8");
    } catch {
      // Falha ao gravar o registro não interrompe o agente.
    }
  }

  // Grava a linha da intervenção pendente com o que se sabe da resposta nova.
  function fecharPendente(nova: { comChamada: boolean | null; finishReason: string | null }) {
    if (pendente === null) return;
    registrar({ ...pendente, novaComChamada: nova.comChamada, novaFinishReason: nova.finishReason });
    pendente = null;
  }

  pi.on("before_agent_start", () => {
    feitas = 0;
    noTurno = 0;
    chamadasDesdeAUltima = [];
    descartados.clear();
    obrigarProximo = false;
  });

  pi.on("turn_end", (event) => {
    const mensagem = event.message as { role?: string; content?: unknown; stopReason?: string };
    if (mensagem?.role !== "assistant") return;
    const blocos: Bloco[] = Array.isArray(mensagem.content) ? (mensagem.content as Bloco[]) : [];
    const texto = blocos.filter((b) => b?.type === "text").map((b) => b.text ?? "").join("");
    const chamadas = blocos.filter((b) => b?.type === "toolCall").length;
    const finishReason = mensagem.stopReason ?? null;

    obrigarProximo = false;
    fecharPendente({ comChamada: chamadas > 0, finishReason });
    if (chamadas > 0) {
      feitas = 0;
      for (const b of blocos) {
        if (b?.type !== "toolCall") continue;
        chamadasDesdeAUltima.push(createHash("sha256").update(`${b.name ?? ""} ${JSON.stringify(b.arguments ?? null)}`).digest("hex").slice(0, 16));
      }
      return;
    }
    // Só a resposta que encerraria o turno é candidata: sem erro, sem resultado de ferramenta
    // e sem mensagem na fila que já faria o Pi pedir de novo. Tirada a resposta, o contexto volta
    // a terminar no último resultado de ferramenta ou na mensagem do usuário, e o Pi pode pedir de novo.
    if (event.outcome !== "completed" || event.toolResults.length > 0) return;
    if (event.context.pendingMessages.length > 0) return;

    const chave = [chaveDoTexto(texto), ...chamadasDesdeAUltima].join("\n");
    const primeira = feitas === 0;
    const iguais = primeira ? (descartados.get(chave) ?? 0) : 0;
    const decisao = decidir({ config, resposta: { texto, chamadas, finishReason }, feitas, ativa: ativa(), noTurno, iguais });
    if (!decisao.agir) {
      // A parada que passa por um limite do turno deixa uma linha no registro, para a saída poder ser contada.
      const linha = linhaDoLimite({ config, motivo: decisao.motivo, texto, noTurno, iguais });
      if (linha !== null) registrar(linha);
      return;
    }

    feitas = decisao.tentativa;
    noTurno += 1;
    if (primeira) descartados.set(chave, (descartados.get(chave) ?? 0) + 1);
    chamadasDesdeAUltima = [];
    obrigarProximo = decisao.obrigar;
    pendente = {
      quando: new Date().toISOString(),
      modo: config.modo,
      gatilho: config.gatilho,
      tentativa: decisao.tentativa,
      motivo: decisao.motivo,
      texto: trecho(texto),
    };
    // A entrada context_edit fica gravada na sessão: a resposta some do contexto deste pedido
    // e de todos os seguintes, também quando outro processo reabre a sessão.
    return {
      entries: [...event.entries, { type: "context_edit", targetId: event.messageEntryId, replacement: null }],
      continue: true,
    };
  });

  pi.on("before_provider_request", (event) => {
    if (!obrigarProximo) return;
    obrigarProximo = false;
    const corpo = event.payload as Record<string, unknown> | null;
    if (corpo === null || typeof corpo !== "object" || !Array.isArray(corpo.tools) || corpo.tools.length === 0) return;
    return { ...corpo, tool_choice: "required" };
  });

  // Se o turno acabar sem resposta nova (erro ou interrupção), a intervenção é gravada assim mesmo.
  pi.on("agent_settled", () => {
    fecharPendente({ comChamada: null, finishReason: null });
  });
  pi.on("session_shutdown", () => {
    fecharPendente({ comChamada: null, finishReason: null });
  });
}
