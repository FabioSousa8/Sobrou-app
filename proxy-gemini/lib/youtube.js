// proxy-gemini/lib/youtube.js
// Verificação de vídeo real do YouTube para uma receita, sem chave de API:
// busca a página pública de resultados do YouTube e extrai os vídeos do
// ytInitialData embutido nela.
//
// Regra do Sobrou? (inegociável): só sugerir vídeo se existir um vídeo
// REAL daquela receita. Nada de URL inventada, nada de link de busca
// genérico se passando por vídeo específico. Na dúvida sobre a
// relevância, o resultado é "não encontrado" e o app não mostra botão.

const PALAVRAS_VAZIAS = new Set([
  "a", "o", "as", "os", "de", "da", "do", "das", "dos", "e", "em",
  "com", "sem", "para", "pra", "por", "ao", "aos", "na", "no", "nas",
  "nos", "um", "uma", "receita", "receitas", "como", "fazer", "caseiro",
  "caseira", "facil", "rapido", "rapida", "delicioso", "deliciosa",
]);

/** Minúsculas, sem acentos/emojis/pontuação, espaços colapsados. */
export function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Palavras que identificam a receita (sem conectivos nem genéricos). */
export function tokensSignificativos(nomeReceita) {
  return normalizar(nomeReceita)
    .split(" ")
    .filter((t) => t.length > 2 && !PALAVRAS_VAZIAS.has(t));
}

function escaparRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Um título de vídeo é relevante para a receita somente se TODAS as
 * palavras significativas do nome da receita aparecerem no título
 * (por palavra, aceitando plural/sufixo: "crepioca" casa com
 * "crepiocas"). Conservador de propósito: "Tapioca de banana" NÃO é
 * relevante para "Crepioca de queijo".
 */
export function tituloRelevante(tituloVideo, nomeReceita) {
  const tokens = tokensSignificativos(nomeReceita);
  if (tokens.length === 0) return false;
  const titulo = normalizar(tituloVideo);
  if (!titulo) return false;
  return tokens.every((t) =>
    new RegExp(`\\b${escaparRegex(t)}\\w*`).test(titulo),
  );
}

const REGEX_VIDEO_ID = /^[\w-]{11}$/;

/**
 * Extrai os vídeos (videoId + título) do HTML da página de resultados
 * do YouTube, na ordem em que aparecem. Retorna [] se não conseguir
 * ler o ytInitialData — nunca lança.
 */
export function extrairVideos(html) {
  try {
    const m = String(html).match(
      /(?:var\s+)?ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s,
    );
    if (!m) return [];
    const dados = JSON.parse(m[1]);
    const videos = [];
    const vistos = new Set();

    const visitar = (no) => {
      if (!no || typeof no !== "object") return;
      const renderer = no.videoRenderer;
      if (renderer?.videoId && REGEX_VIDEO_ID.test(renderer.videoId)) {
        const titulo = (renderer.title?.runs ?? [])
          .map((r) => r.text ?? "")
          .join("")
          .trim();
        if (titulo && !vistos.has(renderer.videoId)) {
          vistos.add(renderer.videoId);
          videos.push({ videoId: renderer.videoId, titulo });
        }
      }
      for (const valor of Object.values(no)) {
        if (Array.isArray(valor)) valor.forEach(visitar);
        else visitar(valor);
      }
    };
    visitar(dados);
    return videos;
  } catch {
    return [];
  }
}

/**
 * Escolhe o primeiro vídeo relevante para a receita, ou null.
 * É aqui que a regra "só se existir vídeo real daquela receita" vale:
 * sem vídeo relevante, o app simplesmente não mostra o botão.
 */
export function escolherVideo(videos, nomeReceita) {
  for (const video of videos ?? []) {
    if (!REGEX_VIDEO_ID.test(video.videoId ?? "")) continue;
    if (tituloRelevante(video.titulo, nomeReceita)) {
      return {
        encontrado: true,
        videoId: video.videoId,
        titulo: video.titulo,
        url: `https://www.youtube.com/watch?v=${video.videoId}`,
      };
    }
  }
  return null;
}
