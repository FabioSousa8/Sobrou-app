// src/components/OuvirReceita.tsx
// Botão "Ouvir receita": lê a receita completa em voz alta, em português,
// com pausar/continuar e parar — para cozinhar sem tocar no celular.
//
// A leitura é por trechos (ver src/Services/voz.ts): o Speech.pause() do
// expo-speech só existe no iOS/web, então pausar aqui é parar a fala e
// retomar do trecho atual, o que funciona igual no Android e no iOS.
// Ao fechar o modal (ativo=false), trocar de receita ou desmontar, a
// leitura para na hora.
import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { trechosParaFala } from "../Services/voz";

type Estado = "parado" | "falando" | "pausado";

export function OuvirReceita({
  texto,
  ativo = true,
}: {
  /** Markdown da receita completa. */
  texto: string;
  /** false quando o modal fecha ou a receita sai de cena: para a leitura. */
  ativo?: boolean;
}) {
  const [estado, setEstado] = useState<Estado>("parado");
  const trechosRef = useRef<string[]>([]);
  const indiceRef = useRef(0);
  // Token de geração: invalida callbacks de trechos antigos quando o
  // usuário pausa/para, para o onDone de um trecho interrompido não
  // avançar a leitura sozinho.
  const geracaoRef = useRef(0);

  const parar = useCallback(() => {
    geracaoRef.current += 1;
    indiceRef.current = 0;
    try {
      Speech.stop();
    } catch {
      // Sem voz no aparelho: nada a parar.
    }
    setEstado("parado");
  }, []);

  const falarTrecho = useCallback(function falar(indice: number) {
    const trechos = trechosRef.current;
    if (indice >= trechos.length) {
      indiceRef.current = 0;
      setEstado("parado");
      return;
    }
    indiceRef.current = indice;
    const geracao = ++geracaoRef.current;
    setEstado("falando");
    try {
      Speech.speak(trechos[indice], {
        language: "pt-BR",
        onDone: () => {
          if (geracaoRef.current !== geracao) return;
          falar(indice + 1);
        },
        onError: () => {
          if (geracaoRef.current !== geracao) return;
          indiceRef.current = 0;
          setEstado("parado");
          Alert.alert(
            "Voz indisponível",
            "Não consegui ler a receita em voz alta neste aparelho.",
          );
        },
      });
    } catch {
      indiceRef.current = 0;
      setEstado("parado");
      Alert.alert(
        "Voz indisponível",
        "Não consegui ler a receita em voz alta neste aparelho.",
      );
    }
  }, []);

  const ouvir = useCallback(() => {
    const trechos = trechosParaFala(texto);
    if (trechos.length === 0) return;
    trechosRef.current = trechos;
    falarTrecho(0);
  }, [texto, falarTrecho]);

  const pausar = useCallback(() => {
    geracaoRef.current += 1;
    try {
      Speech.stop();
    } catch {
      // idem parar()
    }
    setEstado("pausado");
  }, []);

  const continuar = useCallback(() => {
    falarTrecho(indiceRef.current);
  }, [falarTrecho]);

  // Fecha o modal, troca a receita ou desmonta: para a leitura.
  // O parar é adiado para um microtask para não chamar setState de forma
  // síncrona dentro do efeito (mesmo padrão da tela Geladeira).
  useEffect(() => {
    if (!ativo) queueMicrotask(parar);
  }, [ativo, parar]);

  useEffect(() => {
    queueMicrotask(parar);
    // Só quando o texto da receita muda (nova receita gerada/aberta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  useEffect(() => parar, [parar]);

  if (!texto.trim()) return null;

  if (estado === "parado") {
    return (
      <TouchableOpacity style={styles.btnOuvir} onPress={ouvir}>
        <Text style={styles.btnOuvirTexto}>🔊 Ouvir receita</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.controles}>
      {estado === "falando" ? (
        <TouchableOpacity style={styles.btnControle} onPress={pausar}>
          <Text style={styles.btnControleTexto}>⏸ Pausar</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.btnControle} onPress={continuar}>
          <Text style={styles.btnControleTexto}>▶ Continuar</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity style={styles.btnParar} onPress={parar}>
        <Text style={styles.btnPararTexto}>⏹ Parar</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  btnOuvir: {
    flex: 1,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  btnOuvirTexto: { color: "#4CAF50", fontSize: 14, fontWeight: "700" },
  controles: { flex: 1, flexDirection: "row", gap: 8 },
  btnControle: {
    flex: 1,
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  btnControleTexto: { color: "#fff", fontSize: 14, fontWeight: "700" },
  btnParar: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 12,
    padding: 12,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  btnPararTexto: { color: "#aaa", fontSize: 14, fontWeight: "700" },
});
