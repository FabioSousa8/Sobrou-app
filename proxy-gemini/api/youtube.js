// proxy-gemini/api/youtube.js
// Deploy no Vercel: serverless function, no mesmo projeto do proxy Gemini.
// Recebe o nome de uma receita e responde se existe um vídeo REAL dela
// no YouTube — sem chave de API nova, usando a página pública de
// resultados. Se não encontrar vídeo relevante, responde
// { encontrado: false } e o app não mostra botão nenhum.
// Nunca devolve URL inventada nem link de busca genérico.

import { escolherVideo, extrairVideos } from "../lib/youtube.js";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export default async function handler(req, res) {
  // CORS — permite o app móvel chamar este endpoint
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const nome = String(
    req.method === "POST" ? (req.body?.nome ?? "") : (req.query?.nome ?? ""),
  ).trim();
  if (!nome) {
    return res.status(200).json({ encontrado: false });
  }

  try {
    const busca = encodeURIComponent(`${nome} receita`);
    const response = await fetch(
      `https://www.youtube.com/results?search_query=${busca}&hl=pt-BR&gl=BR`,
      {
        headers: {
          "User-Agent": USER_AGENT,
          "Accept-Language": "pt-BR,pt;q=0.9",
          // Evita a tela de consentimento de cookies da UE.
          Cookie: "CONSENT=YES+cb",
        },
      },
    );
    if (!response.ok) {
      return res.status(200).json({ encontrado: false });
    }
    const html = await response.text();
    const video = escolherVideo(extrairVideos(html), nome);
    // Cache de borda por 1 dia: o mesmo nome de receita não precisa
    // bater no YouTube a cada abertura do app.
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=86400, stale-while-revalidate=604800",
    );
    return res
      .status(200)
      .json(video ?? { encontrado: false });
  } catch {
    // Qualquer falha vira "não encontrado": o app segue sem botão,
    // sem erro para o usuário.
    return res.status(200).json({ encontrado: false });
  }
}
