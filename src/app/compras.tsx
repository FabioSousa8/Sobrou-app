// src/app/compras.tsx
// Lista de compras do Sobrou?: os itens só entram aqui quando o usuário
// escolhe uma receita "Quase lá" e toca em "Quero fazer" — nada é
// adicionado automaticamente.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ItemCompra, useApp } from "../Services/AppContext";

function LinhaCompra({ item }: { item: ItemCompra }) {
  const { alternarComprado, removerCompra, moverCompraParaGeladeira } =
    useApp();

  return (
    <View style={[styles.item, item.comprado && styles.itemComprado]}>
      <TouchableOpacity
        onPress={() => alternarComprado(item.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel={
          item.comprado
            ? `Desmarcar ${item.nome}`
            : `Marcar ${item.nome} como comprado`
        }
      >
        <Ionicons
          name={item.comprado ? "checkmark-circle" : "ellipse-outline"}
          size={26}
          color={item.comprado ? "#4CAF50" : "#888"}
        />
      </TouchableOpacity>

      <View style={styles.itemTextoBox}>
        <Text
          style={[styles.itemNome, item.comprado && styles.itemNomeComprado]}
        >
          {item.nome}
        </Text>
        {item.origem ? (
          <Text style={styles.itemOrigem}>para {item.origem}</Text>
        ) : null}
      </View>

      {item.comprado ? (
        <TouchableOpacity
          style={styles.btnGeladeira}
          onPress={() => moverCompraParaGeladeira(item.id)}
        >
          <Text style={styles.btnGeladeiraTexto}>→ Geladeira</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        onPress={() => removerCompra(item.id)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel={`Remover ${item.nome} da lista`}
      >
        <Ionicons name="trash-outline" size={20} color="#888" />
      </TouchableOpacity>
    </View>
  );
}

export default function Compras() {
  const { compras, limparComprados } = useApp();
  const pendentes = compras.filter((c) => !c.comprado);
  const comprados = compras.filter((c) => c.comprado);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.hero}>
        <Text style={styles.heroEmoji}>🛒</Text>
        <Text style={styles.heroTitulo}>Lista de compras</Text>
        <Text style={styles.heroSub}>
          {compras.length === 0
            ? "Nada por aqui ainda"
            : `${pendentes.length} ${pendentes.length === 1 ? "item" : "itens"} para comprar${comprados.length > 0 ? ` · ${comprados.length} ${comprados.length === 1 ? "comprado" : "comprados"}` : ""}`}
        </Text>
      </View>

      {compras.length === 0 ? (
        <View style={styles.vazioBox}>
          <Text style={styles.vazioTexto}>
            Sua lista está vazia.{"\n\n"}Na Geladeira, toque em
            &quot;Ver receitas quase lá&quot;, escolha uma receita e toque em
            &quot;Quero fazer&quot; — só então os ingredientes que faltam
            entram aqui.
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
          {pendentes.map((item) => (
            <LinhaCompra key={item.id} item={item} />
          ))}

          {comprados.length > 0 ? (
            <>
              <Text style={styles.secaoTitulo}>Comprados ✓</Text>
              {comprados.map((item) => (
                <LinhaCompra key={item.id} item={item} />
              ))}
              <TouchableOpacity
                style={styles.btnLimpar}
                onPress={limparComprados}
              >
                <Text style={styles.btnLimparTexto}>
                  Limpar itens comprados
                </Text>
              </TouchableOpacity>
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0a0a0a" },
  content: { padding: 20, paddingBottom: 48 },
  hero: { alignItems: "center", paddingVertical: 20 },
  heroEmoji: { fontSize: 48, marginBottom: 8 },
  heroTitulo: { fontSize: 26, fontWeight: "800", color: "#fff" },
  heroSub: { fontSize: 15, color: "#888", marginTop: 4, textAlign: "center" },
  vazioBox: { alignItems: "center", paddingTop: 24 },
  vazioTexto: {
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
  secaoTitulo: {
    color: "#888",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 10,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#1a1a1a",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#2a2a2a",
  },
  itemComprado: { opacity: 0.65 },
  itemTextoBox: { flex: 1 },
  itemNome: { color: "#fff", fontSize: 15, fontWeight: "600" },
  itemNomeComprado: {
    color: "#888",
    textDecorationLine: "line-through",
  },
  itemOrigem: { color: "#888", fontSize: 12, marginTop: 2 },
  btnGeladeira: {
    backgroundColor: "#1a3d1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btnGeladeiraTexto: { color: "#4CAF50", fontSize: 12, fontWeight: "700" },
  btnLimpar: {
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 12,
  },
  btnLimparTexto: { color: "#aaa", fontSize: 15, fontWeight: "600" },
});
