// src/Services/youtube.ts
// Consulta o proxy para saber se existe um vídeo REAL da receita no
// YouTube. Regra do Sobrou?: só sugerir vídeo se ele existir de verdade
// — nunca URL inventada (nada de pedir link ao Gemini) e nada de link
// de busca genérico se passando por vídeo específico. Se o proxy não
// encontrar vídeo relevante, ou qualquer coisa der errado, retorna
// null e a UI simplesmente não mostra o botão, sem erro para o usuário.

const YOUTUBE_PROXY_URL =
  "https://proxy-gemini-two.vercel.app/api/youtube";

export type VideoYouTube = {
  videoId: string;
  titulo: string;
  url: string;
};

const REGEX_VIDEO_ID = /^[\w-]{11}$/;

/**
 * Valida a resposta do proxy antes de confiar nela: só aceita
 * encontrado:true com videoId no formato do YouTube e URL https do
 * próprio YouTube apontando para esse mesmo vídeo.
 */
export function validarRespostaYouTube(dados: unknown): VideoYouTube | null {
  if (!dados || typeof dados !== "object") return null;
  const d = dados as Record<string, unknown>;
  if (d.encontrado !== true) return null;
  const { videoId, titulo, url } = d;
  if (typeof videoId !== "string" || !REGEX_VIDEO_ID.test(videoId)) {
    return null;
  }
  if (typeof titulo !== "string" || !titulo.trim()) return null;
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url);
    const hostOk =
      parsed.protocol === "https:" &&
      (parsed.hostname === "www.youtube.com" ||
        parsed.hostname === "youtube.com" ||
        parsed.hostname === "m.youtube.com" ||
        parsed.hostname === "youtu.be");
    if (!hostOk) return null;
    const idNaUrl =
      parsed.hostname === "youtu.be"
        ? parsed.pathname.slice(1)
        : parsed.searchParams.get("v");
    if (idNaUrl !== videoId) return null;
  } catch {
    return null;
  }
  return { videoId, titulo: titulo.trim(), url };
}

/**
 * Pergunta ao proxy se existe vídeo da receita. Nunca lança: qualquer
 * falha (rede, timeout, resposta inesperada) vira null.
 */
export async function buscarVideoYouTube(
  nomeReceita: string,
): Promise<VideoYouTube | null> {
  const nome = nomeReceita.trim();
  if (!nome) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(YOUTUBE_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return validarRespostaYouTube(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
