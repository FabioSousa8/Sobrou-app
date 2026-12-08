import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useApp } from "../Services/AppContext";
import {
  ATIVIDADES,
  OBJETIVOS,
  PerfilFit,
  perfilFitCompleto,
  SEXOS,
} from "../Services/fit";
import { salvarPerfil } from "../Services/storage";

const DIETAS = [
  "🌱 Vegana",
  "🥦 Vegetariana",
  "🌾 Sem glúten",
  "🥛 Sem lactose",
  "🥑 Cetogênica",
  "📉 Low carb",
];
const ALERGIAS = [
  "🥜 Amendoim",
  "🦐 Frutos do mar",
  "🥚 Ovo",
  "🫘 Soja",
  "🍞 Glúten",
  "🥛 Leite",
  "🌰 Nozes",
];

// "Sem restrição" não é uma dieta: é a escolha explícita de não ter
// restrição. Selecioná-la limpa qualquer dieta marcada.
const SEM_RESTRICAO = "✅ Sem restrição";

/**
 * Compara rótulos ignorando emoji e acento: "🟫 Glúten" (gravado pelo
 * onboarding antigo) casa com "🍞 Glúten". Sem isso, alergias gravadas
 * com outro emoji virariam "outras alergias" na tela de perfil.
 */
function normalizarRotulo(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Alergias do perfil que não estão nos chips fixos (ex.: canela). */
function extrairOutrasAlergias(alergias: string[]): string {
  return alergias
    .filter(
      (a) =>
        !ALERGIAS.some(
          (fixa) => normalizarRotulo(fixa) === normalizarRotulo(a),
        ),
    )
    .join(", ");
}
const NIVEIS = [
  { label: "🔰 Iniciante", val: "iniciante" },
  { label: "🍳 Intermediário", val: "intermediário" },
  { label: "👨‍🍳 Avançado", val: "avançado" },
];
const REFEICOES = [
  { label: "☕ Café", val: "café da manhã" },
  { label: "🍱 Almoço", val: "almoço" },
  { label: "🌙 Jantar", val: "jantar" },
  { label: "🥪 Lanche", val: "lanche" },
];

export default function MeuPerfil() {
  const { perfil, setPerfil } = useApp();

  const [nome, setNome] = useState(perfil?.nome || "");
  const [dietas, setDietas] = useState<string[]>(perfil?.dietas || []);
  const [alergias, setAlergias] = useState<string[]>(perfil?.alergias || []);
  // Alergias fora dos chips fixos (ex.: canela) — editáveis em texto livre
  const [outrasAlergias, setOutrasAlergias] = useState(() =>
    extrairOutrasAlergias(perfil?.alergias || []),
  );
  const [nivel, setNivel] = useState(perfil?.nivel || "iniciante");
  const [refeicaoPreferida, setRefeicaoPreferida] = useState(
    perfil?.refeicaoPreferida || "almoço",
  );
  const [comidasFavoritas, setComidasFavoritas] = useState(
    perfil?.comidasFavoritas || "",
  );

  // Modo Fit — campos em string (TextInput); vazios = sem Modo Fit
  const [fitSexo, setFitSexo] = useState(perfil?.fit?.sexo || "");
  const [fitIdade, setFitIdade] = useState(
    perfil?.fit?.idade ? String(perfil.fit.idade) : "",
  );
  const [fitPeso, setFitPeso] = useState(
    perfil?.fit?.pesoKg ? String(perfil.fit.pesoKg) : "",
  );
  const [fitAltura, setFitAltura] = useState(
    perfil?.fit?.alturaCm ? String(perfil.fit.alturaCm) : "",
  );
  const [fitAtividade, setFitAtividade] = useState(
    perfil?.fit?.atividade || "",
  );
  const [fitObjetivo, setFitObjetivo] = useState(perfil?.fit?.objetivo || "");

  // Sincroniza se o contexto terminar de carregar depois que a tela montou
  useEffect(() => {
    if (!perfil) return;
    setNome(perfil.nome || "");
    setDietas(perfil.dietas || []);
    setAlergias(perfil.alergias || []);
    setOutrasAlergias(extrairOutrasAlergias(perfil.alergias || []));
    setNivel(perfil.nivel || "iniciante");
    setRefeicaoPreferida(perfil.refeicaoPreferida || "almoço");
    setComidasFavoritas(perfil.comidasFavoritas || "");
    setFitSexo(perfil.fit?.sexo || "");
    setFitIdade(perfil.fit?.idade ? String(perfil.fit.idade) : "");
    setFitPeso(perfil.fit?.pesoKg ? String(perfil.fit.pesoKg) : "");
    setFitAltura(perfil.fit?.alturaCm ? String(perfil.fit.alturaCm) : "");
    setFitAtividade(perfil.fit?.atividade || "");
    setFitObjetivo(perfil.fit?.objetivo || "");
  }, [perfil]);

  function toggleDieta(val: string) {
    setDietas((prev) =>
      prev.includes(val) ? prev.filter((d) => d !== val) : [...prev, val],
    );
  }

  function toggleAlergia(val: string) {
    setAlergias((prev) =>
      prev.includes(val) ? prev.filter((a) => a !== val) : [...prev, val],
    );
  }

  async function salvar() {
    if (!nome.trim()) {
      Alert.alert("Nome obrigatório", "Por favor, insira seu nome.");
      return;
    }
    // Modo Fit: tudo vazio = sem Modo Fit; parcial = pede pra completar
    const fitPreenchido = [
      fitSexo,
      fitIdade,
      fitPeso,
      fitAltura,
      fitAtividade,
      fitObjetivo,
    ].some((v) => v.trim() !== "");
    let fit: PerfilFit | undefined;
    if (fitPreenchido) {
      const candidato: PerfilFit = {
        sexo: fitSexo as PerfilFit["sexo"],
        idade: parseInt(fitIdade, 10),
        pesoKg: parseFloat(fitPeso.replace(",", ".")),
        alturaCm: parseFloat(fitAltura.replace(",", ".")),
        atividade: fitAtividade as PerfilFit["atividade"],
        objetivo: fitObjetivo as PerfilFit["objetivo"],
      };
      if (!perfilFitCompleto(candidato)) {
        Alert.alert(
          "Modo Fit incompleto",
          "Preencha sexo, idade, peso, altura, atividade e objetivo — ou deixe todos em branco para não usar o Modo Fit.",
        );
        return;
      }
      fit = candidato;
    }
    const perfilAtualizado = {
      nome,
      dietas,
      alergias: (() => {
        const livres = outrasAlergias
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean);
        const final = [...alergias];
        for (const livre of livres) {
          if (
            !final.some(
              (a) => normalizarRotulo(a) === normalizarRotulo(livre),
            )
          ) {
            final.push(livre);
          }
        }
        return final;
      })(),
      nivel,
      refeicaoPreferida,
      comidasFavoritas,
      ...(fit ? { fit } : {}),
    };
    await salvarPerfil(perfilAtualizado);
    setPerfil(perfilAtualizado);
    Alert.alert("✅ Perfil salvo!", "Suas preferências foram atualizadas.", [
      { text: "OK", onPress: () => router.replace("/geladeira" as any) },
    ]);
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>👤 Nome</Text>
          <TextInput
            style={styles.input}
            value={nome}
            onChangeText={setNome}
            placeholder="Seu nome..."
            placeholderTextColor="#555"
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>🥗 Restrições alimentares</Text>
          <Text style={styles.cardDica}>
            Toque em “Sem restrição” se você come de tudo — sem escolha,
            nenhuma dieta é assumida.
          </Text>
          <View style={styles.chipWrap}>
            <TouchableOpacity
              style={[
                styles.chip,
                dietas.length === 0 && styles.chipSelGreen,
              ]}
              onPress={() => setDietas([])}
            >
              <Text
                style={[
                  styles.chipText,
                  dietas.length === 0 && styles.chipTextGreen,
                ]}
              >
                {SEM_RESTRICAO}
              </Text>
            </TouchableOpacity>
            {DIETAS.map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.chip, dietas.includes(d) && styles.chipSelGreen]}
                onPress={() => toggleDieta(d)}
              >
                <Text
                  style={[
                    styles.chipText,
                    dietas.includes(d) && styles.chipTextGreen,
                  ]}
                >
                  {d}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>⚠️ Alergias</Text>
          <View style={styles.chipWrap}>
            {ALERGIAS.map((a) => (
              <TouchableOpacity
                key={a}
                style={[
                  styles.chip,
                  alergias.includes(a) && styles.chipSelAmber,
                ]}
                onPress={() => toggleAlergia(a)}
              >
                <Text
                  style={[
                    styles.chipText,
                    alergias.includes(a) && styles.chipTextAmber,
                  ]}
                >
                  {a}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.cardLabel}>
            Outras alergias (separadas por vírgula):
          </Text>
          <TextInput
            style={styles.input}
            value={outrasAlergias}
            onChangeText={setOutrasAlergias}
            placeholder="Ex: canela, pimenta, gergelim..."
            placeholderTextColor="#555"
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>👨‍🍳 Nível na cozinha</Text>
          <View style={styles.chipWrap}>
            {NIVEIS.map((n) => (
              <TouchableOpacity
                key={n.val}
                style={[styles.chip, nivel === n.val && styles.chipSelBlue]}
                onPress={() => setNivel(n.val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    nivel === n.val && styles.chipTextBlue,
                  ]}
                >
                  {n.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>🍽️ Refeição preferida</Text>
          <View style={styles.chipWrap}>
            {REFEICOES.map((r) => (
              <TouchableOpacity
                key={r.val}
                style={[
                  styles.chip,
                  refeicaoPreferida === r.val && styles.chipSelGreen,
                ]}
                onPress={() => setRefeicaoPreferida(r.val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    refeicaoPreferida === r.val && styles.chipTextGreen,
                  ]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>❤️ Pratos favoritos</Text>
          <Text style={styles.cardDica}>
            A IA vai sugerir versões adaptadas dos seus pratos preferidos.
          </Text>
          <TextInput
            style={[
              styles.input,
              { height: 100, textAlignVertical: "top", paddingTop: 12 },
            ]}
            value={comidasFavoritas}
            onChangeText={setComidasFavoritas}
            placeholder="Ex: frango à milanesa, lasanha, tacos..."
            placeholderTextColor="#555"
            multiline
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitulo}>💪 Modo Fit</Text>
          <Text style={styles.cardDica}>
            Preencha para calcular suas metas de calorias e macros
            (Mifflin-St Jeor). Deixe em branco se não quiser usar.
          </Text>

          <Text style={styles.cardLabel}>Sexo</Text>
          <View style={styles.chipWrap}>
            {SEXOS.map((s) => (
              <TouchableOpacity
                key={s.val}
                style={[styles.chip, fitSexo === s.val && styles.chipSelGreen]}
                onPress={() => setFitSexo(s.val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    fitSexo === s.val && styles.chipTextGreen,
                  ]}
                >
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.numRow}>
            <View style={styles.numField}>
              <Text style={styles.cardLabel}>Idade (anos)</Text>
              <TextInput
                style={styles.input}
                value={fitIdade}
                onChangeText={(v) => setFitIdade(v.replace(/[^0-9]/g, ""))}
                placeholder="37"
                placeholderTextColor="#555"
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.numField}>
              <Text style={styles.cardLabel}>Peso (kg)</Text>
              <TextInput
                style={styles.input}
                value={fitPeso}
                onChangeText={(v) =>
                  setFitPeso(v.replace(/[^0-9.,]/g, ""))
                }
                placeholder="80"
                placeholderTextColor="#555"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.numField}>
              <Text style={styles.cardLabel}>Altura (cm)</Text>
              <TextInput
                style={styles.input}
                value={fitAltura}
                onChangeText={(v) => setFitAltura(v.replace(/[^0-9]/g, ""))}
                placeholder="175"
                placeholderTextColor="#555"
                keyboardType="number-pad"
              />
            </View>
          </View>

          <Text style={styles.cardLabel}>Nível de atividade</Text>
          <View style={styles.chipWrap}>
            {ATIVIDADES.map((a) => (
              <TouchableOpacity
                key={a.val}
                style={[
                  styles.chip,
                  fitAtividade === a.val && styles.chipSelGreen,
                ]}
                onPress={() => setFitAtividade(a.val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    fitAtividade === a.val && styles.chipTextGreen,
                  ]}
                >
                  {a.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.cardLabel}>Objetivo</Text>
          <View style={styles.chipWrap}>
            {OBJETIVOS.map((o) => (
              <TouchableOpacity
                key={o.val}
                style={[
                  styles.chip,
                  fitObjetivo === o.val && styles.chipSelGreen,
                ]}
                onPress={() => setFitObjetivo(o.val)}
              >
                <Text
                  style={[
                    styles.chipText,
                    fitObjetivo === o.val && styles.chipTextGreen,
                  ]}
                >
                  {o.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity style={styles.salvarBtn} onPress={salvar}>
          <Text style={styles.salvarBtnText}>💾 Salvar alterações</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  scroll: { flex: 1, padding: 16 },
  card: {
    backgroundColor: "#1a1a1a",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  cardTitulo: {
    fontSize: 15,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 12,
  },
  cardDica: { fontSize: 13, color: "#888", marginBottom: 10 },
  cardLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#aaa",
    marginTop: 12,
    marginBottom: 8,
  },
  numRow: { flexDirection: "row", gap: 8 },
  numField: { flex: 1 },
  input: {
    backgroundColor: "#111",
    borderWidth: 0.5,
    borderColor: "#333",
    borderRadius: 10,
    padding: 12,
    color: "#fff",
    fontSize: 15,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 0.5,
    borderColor: "#333",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "#111",
  },
  chipText: { fontSize: 13, color: "#888" },
  chipSelGreen: { backgroundColor: "#1a3d1a", borderColor: "#4CAF50" },
  chipTextGreen: { color: "#4CAF50", fontWeight: "600" },
  chipSelAmber: { backgroundColor: "#3d2a0a", borderColor: "#f0a030" },
  chipTextAmber: { color: "#f0a030", fontWeight: "600" },
  chipSelBlue: { backgroundColor: "#0d2a3d", borderColor: "#378ADD" },
  chipTextBlue: { color: "#378ADD", fontWeight: "600" },
  salvarBtn: {
    backgroundColor: "#4CAF50",
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 8,
  },
  salvarBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
