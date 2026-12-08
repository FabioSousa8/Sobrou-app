// src/app/modo-fit.tsx
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useApp } from "../Services/AppContext";
import {
  calcularMetas,
  OBJETIVOS,
  perfilFitCompleto,
} from "../Services/fit";

function BarraMacro({
  nome,
  gramas,
  pctKcal,
  cor,
}: {
  nome: string;
  gramas: number;
  pctKcal: number;
  cor: string;
}) {
  return (
    <View style={styles.macro}>
      <View style={styles.macroTopo}>
        <Text style={styles.macroNome}>{nome}</Text>
        <Text style={styles.macroValor}>
          {gramas} g · {Math.round(pctKcal)}% das kcal
        </Text>
      </View>
      <View style={styles.barraFundo}>
        <View
          style={[styles.barraPreenchida, { width: `${pctKcal}%`, backgroundColor: cor }]}
        />
      </View>
    </View>
  );
}

export default function ModoFit() {
  const { perfil } = useApp();
  const fit = perfil?.fit;

  if (!perfilFitCompleto(fit)) {
    return (
      <View style={styles.containerIncompleto}>
        <Text style={styles.emoji}>💪</Text>
        <Text style={styles.titulo}>Modo Fit</Text>
        <Text style={styles.texto}>
          Para calcular suas metas de calorias e macros, complete seus dados
          no perfil: sexo, idade, peso, altura, nível de atividade e objetivo.
        </Text>
        <TouchableOpacity
          style={styles.botao}
          onPress={() => router.replace("/meu-perfil" as any)}
        >
          <Text style={styles.botaoTexto}>Completar dados no perfil →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const metas = calcularMetas(fit);
  const objetivoLabel =
    OBJETIVOS.find((o) => o.val === fit.objetivo)?.label ?? fit.objetivo;
  const kcalProteina = metas.proteinaG * 4;
  const kcalCarbo = metas.carboG * 4;
  const kcalGordura = metas.gorduraG * 9;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.hero}>
        <Text style={styles.heroEmoji}>💪</Text>
        <Text style={styles.heroTitulo}>Modo Fit</Text>
        <Text style={styles.heroSub}>{objetivoLabel}</Text>
      </View>

      <View style={styles.cardDestaque}>
        <Text style={styles.metaLabel}>Meta diária</Text>
        <Text style={styles.metaKcal}>{metas.metaKcal} kcal</Text>
        <Text style={styles.metaDetalhe}>
          TMB {metas.tmb} kcal · TDEE {metas.tdee} kcal
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitulo}>Macros diários</Text>
        <BarraMacro
          nome="🥩 Proteína"
          gramas={metas.proteinaG}
          pctKcal={(kcalProteina / metas.metaKcal) * 100}
          cor="#4CAF50"
        />
        <BarraMacro
          nome="🍞 Carboidrato"
          gramas={metas.carboG}
          pctKcal={(kcalCarbo / metas.metaKcal) * 100}
          cor="#FF9800"
        />
        <BarraMacro
          nome="🥑 Gordura"
          gramas={metas.gorduraG}
          pctKcal={(kcalGordura / metas.metaKcal) * 100}
          cor="#378ADD"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitulo}>Como funciona</Text>
        <Text style={styles.cardTexto}>
          A meta é calculada pela fórmula de Mifflin-St Jeor a partir do seu
          peso, altura, idade e sexo, multiplicada pelo seu nível de atividade.
          {"\n\n"}• Perder peso: −500 kcal por dia{"\n"}• Manter peso: TDEE{"\n"}
          • Ganhar peso: +300 kcal por dia{"\n\n"}As receitas geradas passam a
          trazer kcal e macros estimados por porção — e ganham o selo Fit
          quando têm no máximo 35% da sua meta diária e pelo menos 20 g de
          proteína.
        </Text>
      </View>

      <TouchableOpacity
        style={styles.botaoSecundario}
        onPress={() => router.replace("/meu-perfil" as any)}
      >
        <Text style={styles.botaoSecundarioTexto}>
          ✏️ Editar dados do Modo Fit
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  content: { padding: 20, paddingBottom: 48 },
  containerIncompleto: {
    flex: 1,
    backgroundColor: "#0a0a0a",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  emoji: { fontSize: 56, marginBottom: 16 },
  titulo: {
    fontSize: 22,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 12,
  },
  texto: {
    color: "#aaa",
    fontSize: 15,
    lineHeight: 24,
    textAlign: "center",
    marginBottom: 24,
  },
  botao: {
    backgroundColor: "#4CAF50",
    borderRadius: 14,
    padding: 16,
    paddingHorizontal: 24,
  },
  botaoTexto: { color: "#fff", fontSize: 15, fontWeight: "700" },
  hero: { alignItems: "center", paddingVertical: 24 },
  heroEmoji: { fontSize: 48, marginBottom: 8 },
  heroTitulo: { fontSize: 26, fontWeight: "800", color: "#fff" },
  heroSub: { fontSize: 15, color: "#4CAF50", marginTop: 4 },
  cardDestaque: {
    backgroundColor: "#1a3d1a",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#4CAF50",
  },
  metaLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4CAF50",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  metaKcal: {
    fontSize: 40,
    fontWeight: "800",
    color: "#fff",
    marginVertical: 4,
  },
  metaDetalhe: { fontSize: 13, color: "#aaa" },
  card: {
    backgroundColor: "#1a1a1a",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  cardTitulo: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
    marginBottom: 16,
  },
  cardTexto: { color: "#aaa", fontSize: 14, lineHeight: 22 },
  macro: { marginBottom: 16 },
  macroTopo: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  macroNome: { color: "#fff", fontSize: 14, fontWeight: "600" },
  macroValor: { color: "#888", fontSize: 13 },
  barraFundo: {
    height: 10,
    backgroundColor: "#333",
    borderRadius: 5,
    overflow: "hidden",
  },
  barraPreenchida: { height: 10, borderRadius: 5 },
  botaoSecundario: {
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 4,
  },
  botaoSecundarioTexto: { color: "#aaa", fontSize: 15, fontWeight: "600" },
});
