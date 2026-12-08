// src/Services/ia.ts
// O app chama o proxy — a chave Gemini fica APENAS no servidor, nunca aqui.
// Para dev local: mude PROXY_URL para http://localhost:3000/api/gemini
// Para produção: troque pela URL do seu deploy no Vercel

import { calcularMetas, MacrosPorcao, perfilFitCompleto } from "./fit";
import { PerfilUsuario } from "./storage";

const PROXY_URL = "https://proxy-gemini-two.vercel.app/api/gemini";
// ↑ Troque pela sua URL real depois de fazer o deploy do proxy-gemini

async function chamarGemini(body: object): Promise<Response> {
  const response = await fetch(PROXY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response;
}

export async function gerarTexto(prompt: string): Promise<string> {
  const response = await chamarGemini({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err?.error?.message || "Erro ao chamar Gemini");
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

/**
 * Instrução para o prompt de geração de receita: pede que a IA termine a
 * resposta com uma linha estruturada de macros estimados por porção, no
 * formato exato:
 *   NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g
 * Se a IA não devolver a linha (ou devolver fora do formato), a receita
 * continua funcionando normalmente — só não ganha o selo Fit.
 */
export const INSTRUCAO_NUTRICAO =
  "\nAo final da receita, inclua OBRIGATORIAMENTE uma linha com os macros estimados por porção, exatamente neste formato (sem negrito ou markdown): NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g (ajuste os números para a receita).";

const REGEX_NUTRICAO =
  /NUTRI[CÇ][AÃ]O:\s*(\d+)\s*kcal\s*\|\s*P:\s*(\d+)\s*g\s*\|\s*C:\s*(\d+)\s*g\s*\|\s*G:\s*(\d+)\s*g/i;

/** Extrai os macros da linha NUTRIÇÃO; retorna null se não encontrar. */
export function extrairNutricao(texto: string): MacrosPorcao | null {
  const m = texto.match(REGEX_NUTRICAO);
  if (!m) return null;
  const [kcal, proteinaG, carboG, gorduraG] = m
    .slice(1)
    .map((v) => parseInt(v, 10));
  if ([kcal, proteinaG, carboG, gorduraG].some((v) => !Number.isFinite(v))) {
    return null;
  }
  return { kcal, proteinaG, carboG, gorduraG };
}

/** Remove a linha NUTRIÇÃO do texto exibido (os valores vão para o cartão). */
export function removerLinhaNutricao(texto: string): string {
  return texto.replace(REGEX_NUTRICAO, "").replace(/\n{3,}/g, "\n\n").trim();
}

export type ReceitaGerada = {
  texto: string;
  nutricao?: MacrosPorcao;
};

/** Gera uma receita e separa os macros estimados, quando a IA devolver. */
export async function gerarReceita(prompt: string): Promise<ReceitaGerada> {
  const bruto = await gerarTexto(prompt + INSTRUCAO_NUTRICAO);
  const nutricao = extrairNutricao(bruto);
  return {
    texto: removerLinhaNutricao(bruto),
    ...(nutricao ? { nutricao } : {}),
  };
}

export async function identificarIngredientes(base64: string): Promise<string> {
  const response = await chamarGemini({
    contents: [
      {
        parts: [
          {
            text: "Liste os ingredientes alimentares visíveis nesta imagem. Responda apenas com uma lista simples separada por vírgulas, sem explicações. Exemplo: frango, arroz, tomate, cebola",
          },
          { inline_data: { mime_type: "image/jpeg", data: base64 } },
        ],
      },
    ],
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err?.error?.message || "Erro ao identificar ingredientes");
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

// ─── Receitas "Quase lá" ────────────────────────────────────────────────────
// Sugestões de receitas que ficam a 1, 2 ou no máximo 3 ingredientes de
// distância do que o usuário já tem. A IA responde num formato estruturado
// por receita, separado por "---":
//   RECEITA: Crepioca
//   TEM: ovo, manteiga
//   FALTA: goma de tapioca
//   NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g
// Sugestões fora do formato, sem ingredientes "TEM" ou com 0 ou mais de 3
// "FALTA" são descartadas. Se a IA não devolver nada válido, retorna lista
// vazia — a seção "Quase lá" simplesmente não mostra nada, sem quebrar.

export type SugestaoQuaseLa = {
  nome: string;
  /** Ingredientes que o usuário já tem (só da lista informada). */
  tem: string[];
  /** Ingredientes que faltam: de 1 a 3, no máximo. */
  faltam: string[];
  nutricao?: MacrosPorcao;
};

const MAX_FALTANTES = 3;
const MAX_SUGESTOES = 4;

function normalizarLista(valor: string | undefined): string[] {
  if (!valor) return [];
  return valor
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Extrai as sugestões "Quase lá" do texto da IA; descarta blocos inválidos. */
export function extrairQuaseLa(texto: string): SugestaoQuaseLa[] {
  const blocos = texto
    .split(/^\s*---+\s*$/m)
    .map((b) => b.trim())
    .filter(Boolean);
  const sugestoes: SugestaoQuaseLa[] = [];

  for (const bloco of blocos) {
    const nome = bloco.match(/RECEITA:\s*(.+)/i)?.[1]?.trim();
    if (!nome) continue;
    const tem = normalizarLista(bloco.match(/TEM:\s*(.+)/i)?.[1]);
    const faltam = normalizarLista(bloco.match(/FALTA:\s*(.+)/i)?.[1]);
    if (tem.length === 0) continue;
    if (faltam.length === 0 || faltam.length > MAX_FALTANTES) continue;
    // Um ingrediente não pode estar ao mesmo tempo em TEM e FALTA.
    const temNormalizado = new Set(tem.map((t) => t.toLowerCase()));
    const faltamValidos = faltam.filter(
      (f) => !temNormalizado.has(f.toLowerCase()),
    );
    if (faltamValidos.length === 0 || faltamValidos.length > MAX_FALTANTES) {
      continue;
    }
    const nutricao = extrairNutricao(bloco);
    sugestoes.push({
      nome,
      tem,
      faltam: faltamValidos,
      ...(nutricao ? { nutricao } : {}),
    });
    if (sugestoes.length >= MAX_SUGESTOES) break;
  }
  return sugestoes;
}

/**
 * Pede ao Gemini receitas "quase lá" a partir dos ingredientes disponíveis.
 * Reaproveita as mesmas regras da geração de receita: respeita dieta,
 * alergias, nível e Modo Fit do perfil.
 */
export async function gerarQuaseLa(opcoes: {
  disponiveis: string[];
  perfil: PerfilUsuario | null;
}): Promise<SugestaoQuaseLa[]> {
  const { disponiveis, perfil } = opcoes;
  if (disponiveis.length === 0) return [];

  const listaDisponiveis = disponiveis.join(", ");
  const dietaInfo = perfil?.dietas?.length
    ? `\nDieta: ${perfil.dietas.join(", ")}`
    : "";
  const alergiaInfo = perfil?.alergias?.length
    ? `\nAlergias (EVITAR a qualquer custo): ${perfil.alergias.join(", ")}`
    : "";
  const nivelInfo = perfil?.nivel
    ? `\nNível na cozinha: ${perfil.nivel}`
    : "";
  const fit = perfil?.fit;
  const fitInfo =
    fit && perfilFitCompleto(fit)
      ? (() => {
          const metas = calcularMetas(fit);
          return `\nModo Fit: prefira receitas adequadas a quem quer ${fit.objetivo === "perder" ? "perder peso" : fit.objetivo === "ganhar" ? "ganhar peso" : "manter o peso"} — meta diária de ${metas.metaKcal} kcal. Prefira porções com no máximo 35% da meta diária e pelo menos 20 g de proteína.`;
        })()
      : "";

  const prompt = `Você é um chef criativo. O usuário tem em casa estes ingredientes: ${listaDisponiveis}.${dietaInfo}${alergiaInfo}${nivelInfo}${fitInfo}

Sugira 3 receitas que ele conseguiria fazer comprando APENAS 1, 2 ou no máximo 3 ingredientes a mais. Para cada receita, use EXATAMENTE este formato, sem negrito, sem markdown e sem texto fora dele (uma receita por bloco, separadas por uma linha com ---):

RECEITA: Nome da receita
TEM: ingrediente que ele já tem, outro ingrediente que ele já tem
FALTA: ingrediente que falta, outro se houver
NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g
---
RECEITA: Outra receita
TEM: ingrediente que ele já tem
FALTA: ingrediente que falta
NUTRIÇÃO: 250 kcal | P: 15g | C: 30g | G: 8g

Regras: em TEM liste SOMENTE ingredientes da lista dele; em FALTA, de 1 a 3 ingredientes no máximo; prefira receitas simples e brasileiras; ajuste os números da linha NUTRIÇÃO para cada receita (estimativa por porção).`;

  const texto = await gerarTexto(prompt);
  return extrairQuaseLa(texto);
}
