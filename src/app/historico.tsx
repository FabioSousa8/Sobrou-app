// src/app/historico.tsx
// Histórico de cozinha: receitas que o usuário marcou como feitas
// ("Fiz essa receita" na receita completa) + estatísticas simples.
import { router } from "expo-router";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { EntradaHistorico, useApp } from "../Services/AppContext";
import { calcularEstatisticas } from "../Services/historico";

/** "11/12/2026 · 19:45" — manual para não depender de locale do aparelho. */
function formatarData(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dia = String(d.getDate()).padStart(2, "0");
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const hora = String(d.getHours()).padStart(2, "0");
  const minuto = String(d.getMinutes()).padStart(2, "0");
  return `${dia}/${mes}/${d.getFullYear()} · ${hora}:${minuto}`;
}

function CartaoStat({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValor}>{valor}</Text>
      <Text style={styles.statRotulo}>{rotulo}</Text>
    </View>
  );
}

function LinhaHistorico({ entrada }: { entrada: EntradaHistorico }) {
  return (
    <View style={styles.item}>
      <Text style={styles.itemTitulo}>{entrada.titulo}</Text>
      <Text style={styles.itemData}>
        {formatarData(entrada.registradaEm)}
        {entrada.refeicao ? ` · ${entrada.refeicao}` : ""}
      </Text>
      {entrada.ingredientes.length > 0 ? (
        <Text style={styles.itemIngredientes}>
          🧺 {entrada.ingredientes.join(", ")}
        </Text>
      ) : null}
      {entrada.nutricao ? (
        <Text style={styles.itemNutricao}>
          📊 {entrada.nutricao.kcal} kcal · P {entrada.nutricao.proteinaG}g
          · C {entrada.nutricao.carboG}g · G {entrada.nutricao.gorduraG}g
        </Text>
      ) : null}
    </View>
  );
}

export default function Historico() {
  const { historico, limparHistorico } = useApp();
  const stats = calcularEstatisticas(historico);

  const confirmarLimpar = () => {
    Alert.alert(
      "Limpar histórico?",
      "Todas as receitas feitas e as estatísticas serão apagadas. Isso não afeta favoritos nem a lista de compras.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Limpar", style: "destructive", onPress: limparHistorico },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.heroEmoji}>📊</Text>
        <Text style={styles.heroTitulo}>Histórico e estatísticas</Text>
        <Text style={styles.heroSub}>
          {stats.total === 0
            ? "Nada por aqui ainda"
            : `${stats.total} ${stats.total === 1 ? "receita feita" : "receitas feitas"}`}
        </Text>
      </View>

      {stats.total === 0 ? (
        <View style={styles.vazioBox}>
          <Text style={styles.vazioTexto}>
            Nenhuma receita feita ainda.{"\n\n"}Gere uma receita na
            Geladeira e, quando cozinhar, toque em &quot;Fiz essa
            receita&quot; — ela aparece aqui com as suas estatísticas.
          </Text>
          <TouchableOpacity
            style={styles.botao}
            onPress={() => router.replace("/geladeira" as any)}
          >
            <Text style={styles.botaoTexto}>Ver minha geladeira →</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.statsRow}>
            <CartaoStat valor={String(stats.total)} rotulo="no total" />
            <CartaoStat
              valor={String(stats.ultimaSemana)}
              rotulo="na última semana"
            />
            <CartaoStat valor={String(stats.ultimoMes)} rotulo="no último mês" />
          </View>

          {stats.kcalMedia !== null ? (
            <View style={styles.statsRow}>
              <CartaoStat
                valor={`${stats.kcalMedia} kcal`}
                rotulo="média por porção"
              />
              <CartaoStat
                valor={`${stats.proteinaMedia}g`}
                rotulo="proteína média"
              />
            </View>
          ) : null}

          {stats.ingredientesMaisUsados.length > 0 ? (
            <>
              <Text style={styles.secaoTitulo}>Ingredientes mais usados</Text>
              <View style={styles.chipsRow}>
                {stats.ingredientesMaisUsados.map((ing) => (
                  <View key={ing.nome} style={styles.chip}>
                    <Text style={styles.chipTexto}>
                      {ing.nome} · {ing.vezes}x
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.secaoTitulo}>Receitas feitas</Text>
          {historico.map((entrada) => (
            <LinhaHistorico key={entrada.id} entrada={entrada} />
          ))}

          <TouchableOpacity style={styles.btnLimpar} onPress={confirmarLimpar}>
            <Text style={styles.btnLimparTexto}>Limpar histórico</Text>
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111" },
  content: { padding: 16, paddingBottom: 48 },
  hero: { alignItems: "center", paddingVertical: 24 },
  heroEmoji: { fontSize: 44, marginBottom: 10 },
  heroTitulo: { fontSize: 22, fontWeight: "800", color: "#fff", marginBottom: 4 },
  heroSub: { fontSize: 14, color: "#888" },
  vazioBox: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 14,
    padding: 20,
  },
  vazioTexto: { color: "#aaa", fontSize: 14, lineHeight: 21, marginBottom: 16 },
  botao: {
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  botaoTexto: { color: "#fff", fontSize: 15, fontWeight: "700" },
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  statCard: {
    flex: 1,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
  },
  statValor: { color: "#fff", fontSize: 20, fontWeight: "800" },
  statRotulo: { color: "#888", fontSize: 12, marginTop: 4, textAlign: "center" },
  secaoTitulo: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 20,
    marginBottom: 10,
  },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: "#2a2a2a",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#444",
  },
  chipTexto: { color: "#ddd", fontSize: 13 },
  item: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  itemTitulo: { color: "#fff", fontSize: 16, fontWeight: "700" },
  itemData: { color: "#888", fontSize: 13, marginTop: 4 },
  itemIngredientes: { color: "#aaa", fontSize: 13, lineHeight: 19, marginTop: 6 },
  itemNutricao: { color: "#888", fontSize: 12, marginTop: 6 },
  btnLimpar: {
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 16,
  },
  btnLimparTexto: { color: "#ff6b6b", fontSize: 15, fontWeight: "600" },
});
