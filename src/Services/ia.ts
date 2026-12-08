// src/Services/ia.ts
// O app chama o proxy — a chave Gemini fica APENAS no servidor, nunca aqui.
// Para dev local: mude PROXY_URL para http://localhost:3000/api/gemini
// Para produção: troque pela URL do seu deploy no Vercel

import { MacrosPorcao } from "./fit";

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
