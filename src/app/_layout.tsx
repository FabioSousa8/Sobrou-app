import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AppProvider, useApp } from "../Services/AppContext";

function HamburgerMenu() {
  const [visible, setVisible] = useState(false);
  const router = useRouter();

  const navegar = (rota: string) => {
    setVisible(false);
    // replace em vez de push: evita stack orfão ao usar o botão voltar
    router.replace(rota as any);
  };

  return (
    <>
      <TouchableOpacity
        onPress={() => setVisible(true)}
        style={{ marginRight: 16 }}
      >
        <Ionicons name="menu" size={26} color="#fff" />
      </TouchableOpacity>

      <Modal
        transparent
        visible={visible}
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setVisible(false)}>
          <View style={styles.menu}>
            <Text style={styles.menuTitle}>⚙️ Configurações</Text>
            <View style={styles.divider} />

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navegar("/meu-perfil")}
            >
              <Ionicons name="person-outline" size={20} color="#ccc" />
              <Text style={styles.menuText}>Meu perfil</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navegar("/modo-fit")}
            >
              <Ionicons name="fitness-outline" size={20} color="#ccc" />
              <Text style={styles.menuText}>Modo Fit</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => navegar("/sobre")}
            >
              <Ionicons
                name="information-circle-outline"
                size={20}
                color="#ccc"
              />
              <Text style={styles.menuText}>Sobre o Sobrou?</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export default function Layout() {
  return (
    <AppProvider>
      <Abas />
    </AppProvider>
  );
}

/** Abas dentro do AppProvider: o badge da aba Compras lê a lista. */
function Abas() {
  const { compras } = useApp();
  const pendentes = compras.filter((c) => !c.comprado).length;

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: "#1a1a1a" },
        headerTintColor: "#fff",
        tabBarStyle: { backgroundColor: "#1a1a1a", borderTopColor: "#333" },
        tabBarActiveTintColor: "#4CAF50",
        tabBarInactiveTintColor: "#888",
        headerRight: () => <HamburgerMenu />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ href: null, headerShown: false }}
      />
      <Tabs.Screen name="onboarding" options={{ href: null }} />

      {/* Telas do menu hamburguer: ficam fora das abas mas têm header */}
      <Tabs.Screen
        name="meu-perfil"
        options={{
          href: null,
          title: "Meu perfil",
          tabBarStyle: { display: "none" },
        }}
      />
      <Tabs.Screen
        name="sobre"
        options={{
          href: null,
          title: "Sobre o Sobrou?",
          tabBarStyle: { display: "none" },
        }}
      />
      <Tabs.Screen
        name="modo-fit"
        options={{
          href: null,
          title: "Modo Fit",
          tabBarStyle: { display: "none" },
        }}
      />

      {/* Abas principais */}
      <Tabs.Screen
        name="geladeira"
        options={{
          title: "Geladeira",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="snow-outline" size={size} color={color as string | undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="favoritos"
        options={{
          title: "Salvos",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="star-outline" size={size} color={color as string | undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="compras"
        options={{
          title: "Compras",
          tabBarBadge: pendentes > 0 ? pendentes : undefined,
          tabBarBadgeStyle: { backgroundColor: "#4CAF50" },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cart-outline" size={size} color={color as string | undefined} />
          ),
        }}
      />
      <Tabs.Screen
        name="historico"
        options={{
          title: "Histórico",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="stats-chart-outline" size={size} color={color as string | undefined} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 60,
    paddingRight: 12,
  },
  menu: {
    backgroundColor: "#2a2a2a",
    borderRadius: 12,
    padding: 8,
    minWidth: 240,
  },
  menuTitle: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  divider: {
    height: 1,
    backgroundColor: "#444",
    marginBottom: 4,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  menuText: {
    color: "#ccc",
    fontSize: 15,
  },
});
