// src/components/BotaoYouTube.tsx
// Botão "Ver no YouTube": só aparece se o proxy confirmar que existe um
// vídeo REAL daquela receita (regra do Sobrou? — nada de link inventado
// nem busca genérica). A consulta roda em segundo plano ao abrir a
// receita, sem bloquear a exibição; se não houver vídeo ou der erro,
// nenhum botão aparece e nenhuma mensagem é mostrada.
import { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity } from "react-native";
import { buscarVideoYouTube, VideoYouTube } from "../Services/youtube";

export function BotaoYouTube({
  titulo,
  ativo = true,
}: {
  /** Nome da receita, como aparece no título. */
  titulo: string;
  /** false quando a receita sai de cena: não consulta. */
  ativo?: boolean;
}) {
  // Guarda o resultado junto do título consultado: ao trocar de receita,
  // o vídeo antigo some da tela sem precisar de setState síncrono no efeito.
  const [resultado, setResultado] = useState<{
    titulo: string;
    video: VideoYouTube | null;
  } | null>(null);
  const video =
    ativo && resultado?.titulo === titulo ? resultado.video : null;

  useEffect(() => {
    if (!ativo || !titulo.trim()) return;
    let cancelado = false;
    buscarVideoYouTube(titulo).then((encontrado) => {
      if (!cancelado) setResultado({ titulo, video: encontrado });
    });
    return () => {
      cancelado = true;
    };
  }, [titulo, ativo]);

  if (!video) return null;

  return (
    <TouchableOpacity
      style={styles.btnYouTube}
      onPress={() => {
        Linking.openURL(video.url).catch(() => {
          // Sem app/navegador para abrir: silêncio, sem erro na tela.
        });
      }}
      accessibilityLabel={`Ver vídeo no YouTube: ${video.titulo}`}
    >
      <Text style={styles.btnYouTubeTexto} numberOfLines={1}>
        ▶ Ver no YouTube
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btnYouTube: {
    flex: 1,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#FF5252",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  btnYouTubeTexto: { color: "#FF8A80", fontSize: 14, fontWeight: "700" },
});
