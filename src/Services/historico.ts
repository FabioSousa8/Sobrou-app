// src/Services/historico.ts
// Estatísticas do histórico de cozinha — funções puras, sem estado,
// para poderem ser testadas isoladamente.
import type { EntradaHistorico } from "./storage";

export type IngredienteContagem = {
  nome: string;
  vezes: number;
};

export type EstatisticasHistorico = {
  /** Total de receitas marcadas como feitas. */
  total: number;
  /** Receitas registradas nos últimos 7 dias. */
  ultimaSemana: number;
  /** Receitas registradas nos últimos 30 dias. */
  ultimoMes: number;
  /** Ingredientes mais usados (top 5), do mais para o menos frequente. */
  ingredientesMaisUsados: IngredienteContagem[];
  /** Média de kcal por porção; null quando nenhuma entrada tem macros. */
  kcalMedia: number | null;
  /** Média de proteína (g) por porção; null quando nenhuma entrada tem macros. */
  proteinaMedia: number | null;
};

const DIA_MS = 24 * 60 * 60 * 1000;

function normalizar(nome: string): string {
  return nome.trim().toLowerCase();
}

/**
 * Calcula as estatísticas do histórico. `agora` é injetável para testes;
 * por padrão usa a data/hora atual. Períodos são janelas móveis
 * (últimos 7 / 30 dias), não semanas ou meses do calendário.
 */
export function calcularEstatisticas(
  historico: EntradaHistorico[],
  agora: Date = new Date(),
): EstatisticasHistorico {
  const limiteSemana = agora.getTime() - 7 * DIA_MS;
  const limiteMes = agora.getTime() - 30 * DIA_MS;

  let ultimaSemana = 0;
  let ultimoMes = 0;
  const contagem = new Map<string, IngredienteContagem>();
  let somaKcal = 0;
  let somaProteina = 0;
  let comMacros = 0;

  for (const entrada of historico) {
    const quando = new Date(entrada.registradaEm).getTime();
    if (!Number.isNaN(quando)) {
      if (quando >= limiteSemana) ultimaSemana += 1;
      if (quando >= limiteMes) ultimoMes += 1;
    }

    for (const ingrediente of entrada.ingredientes) {
      const nome = ingrediente.trim();
      if (!nome) continue;
      const chave = normalizar(nome);
      const atual = contagem.get(chave);
      if (atual) {
        atual.vezes += 1;
      } else {
        // Exibe o nome como foi digitado na primeira vez que apareceu.
        contagem.set(chave, { nome, vezes: 1 });
      }
    }

    if (entrada.nutricao) {
      somaKcal += entrada.nutricao.kcal;
      somaProteina += entrada.nutricao.proteinaG;
      comMacros += 1;
    }
  }

  const ingredientesMaisUsados = [...contagem.values()]
    .sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome))
    .slice(0, 5);

  return {
    total: historico.length,
    ultimaSemana,
    ultimoMes,
    ingredientesMaisUsados,
    kcalMedia: comMacros > 0 ? Math.round(somaKcal / comMacros) : null,
    proteinaMedia:
      comMacros > 0 ? Math.round(somaProteina / comMacros) : null,
  };
}
