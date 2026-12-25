// src/Services/voz.ts
// Preparo do texto da receita para leitura em voz alta (expo-speech).
// Funções puras, sem dependência de React Native, para poder testar.
//
// A receita vem em Markdown e termina (quando a IA colabora) com a linha
// estruturada de macros:
//   NUTRIÇÃO: 320 kcal | P: 28g | C: 25g | G: 12g
// Essa linha e o selo Fit são para a tela — não são lidos em voz alta.

const REGEX_NUTRICAO =
  /NUTRI[CÇ][AÃ]O:\s*\d+\s*kcal\s*\|\s*P:\s*\d+\s*g\s*\|\s*C:\s*\d+\s*g\s*\|\s*G:\s*\d+\s*g/i;

/**
 * Limpa o Markdown da receita para a fala: remove a linha NUTRIÇÃO,
 * títulos (#), negrito/itálico, links, imagens, marcadores de lista,
 * emojis e símbolos soltos. Mantém o texto (título, ingredientes e
 * passo a passo) em parágrafos separados por quebra de linha.
 */
export function limparMarkdownParaFala(texto: string): string {
  const semNutricao = texto.replace(REGEX_NUTRICAO, "");
  const linhas = semNutricao.split("\n").map((linha) => {
    let l = linha.trim();
    l = l.replace(/^#{1,6}\s+/, ""); // títulos Markdown
    l = l.replace(/^>\s?/, ""); // citação
    l = l.replace(/^[-*+•]\s+/, ""); // marcadores de lista
    l = l.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1"); // imagem -> alt
    l = l.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"); // link -> texto
    l = l.replace(/(\*\*|__)(.*?)\1/g, "$2"); // negrito
    l = l.replace(/(\*|_)(.*?)\1/g, "$2"); // itálico
    l = l.replace(/`([^`]*)`/g, "$1"); // código inline
    l = l.replace(/^[-=_*]{3,}$/, ""); // separadores --- *** ===
    return l;
  });

  return linhas
    .join("\n")
    // Emojis e pictogramas não são lidos — só viram ruído na fala.
    .replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu,
      " ",
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

/**
 * Divide o texto limpo em trechos curtos para a fala. O expo-speech tem
 * limite de tamanho por chamada (Speech.maxSpeechInputLength, que no
 * Android é bem menor que uma receita inteira), e a pausa no Android não
 * existe (Speech.pause é só iOS/web) — tocar por trechos resolve os dois:
 * pausar é parar e retomar do trecho atual.
 */
export function dividirEmTrechos(texto: string, maxCaracteres = 280): string[] {
  const paragrafos = texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const trechos: string[] = [];
  for (const paragrafo of paragrafos) {
    if (paragrafo.length <= maxCaracteres) {
      trechos.push(paragrafo);
      continue;
    }
    // Parágrafo longo: quebra em frases e reagrupa até o limite.
    const frases = paragrafo.match(/[^.!?]+[.!?]+["')\]]*\s*/g) ?? [
      paragrafo,
    ];
    let atual = "";
    for (const frase of frases) {
      const f = frase.trim();
      if (!f) continue;
      if (f.length > maxCaracteres) {
        if (atual) trechos.push(atual);
        atual = "";
        // Frase gigante sem pontuação: corta em pedaços no limite,
        // preferindo cortar num espaço.
        let resto = f;
        while (resto.length > maxCaracteres) {
          let corte = resto.lastIndexOf(" ", maxCaracteres);
          if (corte <= 0) corte = maxCaracteres;
          trechos.push(resto.slice(0, corte).trim());
          resto = resto.slice(corte).trim();
        }
        if (resto) atual = resto;
        continue;
      }
      if (atual && atual.length + 1 + f.length > maxCaracteres) {
        trechos.push(atual);
        atual = f;
      } else {
        atual = atual ? `${atual} ${f}` : f;
      }
    }
    if (atual) trechos.push(atual);
  }
  return trechos.filter(Boolean);
}

/** Atalho: Markdown da receita -> trechos prontos para Speech.speak(). */
export function trechosParaFala(textoMarkdown: string): string[] {
  return dividirEmTrechos(limparMarkdownParaFala(textoMarkdown));
}
