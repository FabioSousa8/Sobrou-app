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
 * Normalização para comparar nomes de ingredientes e alergias: tira
 * acentos, emojis e pontuação, deixa minúsculo e colapsa espaços.
 * "🍞 Glúten" vira "gluten"; "canela em pó" vira "canela em po".
 */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escaparRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Devolve o alergênico do perfil encontrado no texto, ou null.
 * Comparação por palavra (não substring crua): "canela" barra "canela em
 * pó" e "banana com canela", mas "ovo" NÃO barra "novo" — e "ovos" é
 * barrado por "ovo". Alergias compostas ("frutos do mar") precisam
 * aparecer na mesma ordem.
 */
export function contemAlergenico(
  texto: string,
  alergias: string[],
): string | null {
  const normalizado = normalizarTexto(texto);
  if (!normalizado) return null;
  for (const alergia of alergias) {
    const tokens = normalizarTexto(alergia).split(" ").filter(Boolean);
    if (tokens.length === 0) continue;
    const padrao = tokens
      .map((t) => `\\b${escaparRegex(t)}\\w*`)
      .join("\\s+");
    if (new RegExp(padrao).test(normalizado)) return alergia;
  }
  return null;
}

/**
 * Linha de dieta para os prompts. Quando o perfil não tem dieta, diz
 * EXPLICITAMENTE que não há restrição — o modelo não pode assumir
 * vegano, vegetariano, sem glúten ou qualquer outra dieta por conta
 * própria. (Antes, com o perfil vazio, o prompt não dizia nada sobre
 * dieta e o modelo inventava rótulos como "vegana e sem glúten".)
 */
export function infoDieta(perfil: PerfilUsuario | null): string {
  if (perfil?.dietas?.length) {
    return `\nDieta: ${perfil.dietas.join(", ")}`;
  }
  return `\nDieta: nenhuma restrição — não assuma dieta vegana, vegetariana, sem glúten, sem lactose ou qualquer outra; crie a receita normalmente com os ingredientes informados.`;
}

/** Linha de alergias para os prompts (vazia quando não há alergias). */
export function infoAlergias(perfil: PerfilUsuario | null): string {
  return perfil?.alergias?.length
    ? `\nAlergias (EVITAR a qualquer custo — NÃO use estes ingredientes em nenhuma parte da receita): ${perfil.alergias.join(", ")}`
    : "";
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

  const prompt = `Você é um chef criativo. O usuário tem em casa estes ingredientes: ${listaDisponiveis}.${infoDieta(perfil)}${infoAlergias(perfil)}${nivelInfo}${fitInfo}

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
  const sugestoes = extrairQuaseLa(texto);
  // Filtro do lado do app (o prompt sozinho não basta — a IA pode ignorar
  // a lista de alergias): descarta qualquer sugestão que mencione um
  // alergênico no nome ou nos ingredientes.
  const alergias = perfil?.alergias ?? [];
  if (alergias.length === 0) return sugestoes;
  return sugestoes.filter(
    (s) =>
      !contemAlergenico(
        `${s.nome} ${s.tem.join(" ")} ${s.faltam.join(" ")}`,
        alergias,
      ),
  );
}

// ─── Opções de receita ────────────────────────────────────────────────────
// A geração normal devolvia UMA receita pronta, sem escolha. Agora pede 3
// opções curtas (título, descrição, tempo, macros) e o usuário escolhe uma
// para ver a receita completa — que é gerada depois, com gerarReceita().
// Opções que mencionam um alergênico do perfil são descartadas aqui.

export type OpcaoReceita = {
  titulo: string;
  descricao: string;
  tempo?: string;
  nutricao?: MacrosPorcao;
};

const MAX_OPCOES = 3;

/** Extrai as opções do texto da IA; descarta blocos sem título. */
export function extrairOpcoesReceita(texto: string): OpcaoReceita[] {
  const blocos = texto
    .split(/^\s*---+\s*$/m)
    .map((b) => b.trim())
    .filter(Boolean);
  const opcoes: OpcaoReceita[] = [];

  for (const bloco of blocos) {
    const titulo = bloco.match(/OP[ÇC][ÃA]O:\s*(.+)/i)?.[1]?.trim();
    if (!titulo) continue;
    const descricao =
      bloco.match(/DESCRI[ÇC][ÃA]O:\s*(.+)/i)?.[1]?.trim() ?? "";
    const tempo = bloco.match(/TEMPO:\s*(.+)/i)?.[1]?.trim();
    const nutricao = extrairNutricao(bloco);
    opcoes.push({
      titulo,
      descricao,
      ...(tempo ? { tempo } : {}),
      ...(nutricao ? { nutricao } : {}),
    });
    if (opcoes.length >= MAX_OPCOES) break;
  }
  return opcoes;
}

/**
 * Pede ao Gemini 3 opções de receita a partir dos ingredientes disponíveis.
 * Reaproveita as mesmas regras da geração: respeita dieta, alergias, nível
 * e Modo Fit do perfil. Opções com alergênicos são descartadas no app.
 */
export async function gerarOpcoesReceita(opcoes: {
  ingredientes: string[];
  vencer: string[];
  refeicao: string;
  perfil: PerfilUsuario | null;
}): Promise<OpcaoReceita[]> {
  const { ingredientes, vencer, refeicao, perfil } = opcoes;
  if (ingredientes.length === 0 && vencer.length === 0) return [];

  const listaIngredientes = ingredientes.join(", ");
  const listaVencer = vencer.length
    ? `\nIngredientes perto do vencimento (priorizar): ${vencer.join(", ")}`
    : "";
  const nivelInfo = perfil?.nivel
    ? `\nNível na cozinha: ${perfil.nivel}`
    : "";
  const nomeUsuario = perfil?.nome ? ` para ${perfil.nome}` : "";
  const fit = perfil?.fit;
  const fitInfo =
    fit && perfilFitCompleto(fit)
      ? (() => {
          const metas = calcularMetas(fit);
          return `\nModo Fit: prefira opções adequadas a quem quer ${fit.objetivo === "perder" ? "perder peso" : fit.objetivo === "ganhar" ? "ganhar peso" : "manter o peso"} — meta diária de ${metas.metaKcal} kcal. Prefira porções com no máximo 35% da meta diária e pelo menos 20 g de proteína.`;
        })()
      : "";

  const prompt = `Você é um chef criativo. Sugira 3 opções de receita deliciosas${nomeUsuario} usando principalmente estes ingredientes: ${listaIngredientes}${listaVencer}${infoDieta(perfil)}${infoAlergias(perfil)}${nivelInfo}${fitInfo}
Refeição: ${refeicao}

Responda SOMENTE com as 3 opções, uma por bloco, no formato EXATO abaixo (sem negrito, sem markdown, sem texto fora dele):

OPÇÃO: Nome da receita
DESCRIÇÃO: uma frase curta sobre o prato
TEMPO: 30 min
NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g
---
OPÇÃO: Outra receita
DESCRIÇÃO: uma frase curta sobre o prato
TEMPO: 20 min
NUTRIÇÃO: 250 kcal | P: 15g | C: 30g | G: 8g

Regras: use principalmente os ingredientes informados; cada opção deve ser um prato diferente; ajuste os números da linha NUTRIÇÃO para cada opção (estimativa por porção).`;

  const texto = await gerarTexto(prompt);
  const todas = extrairOpcoesReceita(texto);
  const alergias = perfil?.alergias ?? [];
  if (alergias.length === 0) return todas;
  return todas.filter(
    (o) => !contemAlergenico(`${o.titulo} ${o.descricao}`, alergias),
  );
}
