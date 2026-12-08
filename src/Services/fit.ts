// src/Services/fit.ts
// Modo Fit — cálculos de calorias e macros (funções puras, sem dependência
// de React Native: dá pra testar com `node` ou importar em qualquer lugar).
//
// Fórmulas (Mifflin-St Jeor):
//   TMB = 10 × peso(kg) + 6,25 × altura(cm) − 5 × idade + 5 (masculino)
//         ou − 161 (feminino)
//   TDEE = TMB × fator de atividade
//   Meta diária: TDEE − 500 kcal (perder), TDEE (manter), TDEE + 300 (ganhar)
//   Proteína: 2,0 g/kg (perder/ganhar) ou 1,6 g/kg (manter)
//   Gordura: 25% da meta em kcal ÷ 9 (kcal por grama de gordura)
//   Carboidrato: restante das kcal ÷ 4 (kcal por grama de carbo)

export type Sexo = "masculino" | "feminino";

export type NivelAtividade =
  | "sedentario"
  | "leve"
  | "moderado"
  | "intenso"
  | "muito_intenso";

export type ObjetivoFit = "perder" | "manter" | "ganhar";

export type PerfilFit = {
  sexo: Sexo;
  idade: number;
  pesoKg: number;
  alturaCm: number;
  atividade: NivelAtividade;
  objetivo: ObjetivoFit;
};

export type MetasFit = {
  tmb: number;
  tdee: number;
  metaKcal: number;
  proteinaG: number;
  gorduraG: number;
  carboG: number;
};

export type MacrosPorcao = {
  kcal: number;
  proteinaG: number;
  carboG: number;
  gorduraG: number;
};

/** Rótulos em português para os níveis de atividade. */
export const ATIVIDADES: { val: NivelAtividade; label: string; fator: number }[] = [
  { val: "sedentario", label: "😴 Sedentário", fator: 1.2 },
  { val: "leve", label: "🚶 Leve", fator: 1.375 },
  { val: "moderado", label: "🏃 Moderado", fator: 1.55 },
  { val: "intenso", label: "💪 Intenso", fator: 1.725 },
  { val: "muito_intenso", label: "🔥 Muito intenso", fator: 1.9 },
];

export const OBJETIVOS: { val: ObjetivoFit; label: string }[] = [
  { val: "perder", label: "📉 Perder peso" },
  { val: "manter", label: "⚖️ Manter peso" },
  { val: "ganhar", label: "📈 Ganhar peso" },
];

export const SEXOS: { val: Sexo; label: string }[] = [
  { val: "masculino", label: "👨 Masculino" },
  { val: "feminino", label: "👩 Feminino" },
];

/** Valida um perfil Fit: todos os campos presentes e em faixas plausíveis. */
export function perfilFitCompleto(fit: PerfilFit | null | undefined): fit is PerfilFit {
  if (!fit) return false;
  return (
    (fit.sexo === "masculino" || fit.sexo === "feminino") &&
    Number.isFinite(fit.idade) &&
    fit.idade >= 10 &&
    fit.idade <= 100 &&
    Number.isFinite(fit.pesoKg) &&
    fit.pesoKg >= 30 &&
    fit.pesoKg <= 300 &&
    Number.isFinite(fit.alturaCm) &&
    fit.alturaCm >= 100 &&
    fit.alturaCm <= 250 &&
    ATIVIDADES.some((a) => a.val === fit.atividade) &&
    (fit.objetivo === "perder" ||
      fit.objetivo === "manter" ||
      fit.objetivo === "ganhar")
  );
}

export function calcularTMB(fit: PerfilFit): number {
  const base =
    10 * fit.pesoKg + 6.25 * fit.alturaCm - 5 * fit.idade;
  return base + (fit.sexo === "masculino" ? 5 : -161);
}

export function calcularTDEE(fit: PerfilFit): number {
  const fator =
    ATIVIDADES.find((a) => a.val === fit.atividade)?.fator ?? 1.2;
  return calcularTMB(fit) * fator;
}

export function calcularMetas(fit: PerfilFit): MetasFit {
  const tmb = calcularTMB(fit);
  const tdee = calcularTDEE(fit);
  const metaKcal =
    fit.objetivo === "perder"
      ? tdee - 500
      : fit.objetivo === "ganhar"
        ? tdee + 300
        : tdee;
  const proteinaG =
    (fit.objetivo === "manter" ? 1.6 : 2.0) * fit.pesoKg;
  const gorduraG = (metaKcal * 0.25) / 9;
  const carboG = Math.max(
    0,
    (metaKcal - proteinaG * 4 - gorduraG * 9) / 4,
  );
  return {
    tmb: Math.round(tmb),
    tdee: Math.round(tdee),
    metaKcal: Math.round(metaKcal),
    proteinaG: Math.round(proteinaG),
    gorduraG: Math.round(gorduraG),
    carboG: Math.round(carboG),
  };
}

/**
 * Critério "Fit" para uma receita (por porção), comparado à meta diária:
 * a porção deve ter no máximo 35% da meta diária de kcal E pelo menos 20 g
 * de proteína. É um critério simples e conservador: uma refeição principal
 * típica fica entre 25% e 35% do dia, e 20 g de proteína garante que o prato
 * contribui de verdade para a meta proteica.
 */
export const LIMITE_FIT_KCAL_PCT_META = 0.35;
export const LIMITE_FIT_PROTEINA_G = 20;

export function receitaEhFit(
  nutricao: MacrosPorcao,
  metas: MetasFit,
): boolean {
  return (
    nutricao.kcal <= metas.metaKcal * LIMITE_FIT_KCAL_PCT_META &&
    nutricao.proteinaG >= LIMITE_FIT_PROTEINA_G
  );
}
