import AsyncStorage from "@react-native-async-storage/async-storage";
import { MacrosPorcao, PerfilFit } from "./fit";

export type PerfilUsuario = {
  nome: string;
  dietas: string[];
  alergias: string[];
  nivel: string;
  refeicaoPreferida: string;
  comidasFavoritas: string;
  /** Modo Fit — opcional; ausente em perfis antigos e enquanto incompleto. */
  fit?: PerfilFit;
};

export type ReceitaSalva = {
  id: string;
  titulo: string;
  conteudo: string;
  savedAt: string;
  nota?: number;
  comentario?: string;
  /** Macros estimados por porção, quando a IA devolveu. */
  nutricao?: MacrosPorcao;
};

/** Item da lista de compras — nasce de um "Quero fazer" de "Quase lá". */
export type ItemCompra = {
  id: string;
  nome: string;
  comprado: boolean;
  /** Nome da receita que motivou a compra, quando houver. */
  origem?: string;
  adicionadoEm: string;
};

/**
 * Entrada do histórico de cozinha — uma receita que o usuário marcou
 * como feita ("Fiz essa receita"). Registra os ingredientes que estavam
 * na geladeira no momento e os macros estimados, quando a IA devolveu.
 */
export type EntradaHistorico = {
  id: string;
  titulo: string;
  ingredientes: string[];
  refeicao?: string;
  nutricao?: MacrosPorcao;
  registradaEm: string;
};

const KEYS = {
  PERFIL: "@salvaalmoco:perfil",
  ONBOARDING: "@salvaalmoco:onboarding",
  FAVORITOS: "@salvaalmoco:favoritos",
  COMPRAS: "@salvaalmoco:compras",
  HISTORICO: "@salvaalmoco:historico",
  API_KEY: "@salvaalmoco:gemini_key",
};

// Legado — mantido para compatibilidade com AsyncStorage que usava outra chave
const CHAVE_PERFIL_LEGADO = "@salvaalmoço_perfil";
const CHAVE_ONBOARDING_LEGADO = "@salvaalmoço_onboarding_concluido";

export async function salvarPerfil(perfil: PerfilUsuario): Promise<void> {
  await AsyncStorage.setItem(KEYS.PERFIL, JSON.stringify(perfil));
}

export async function carregarPerfil(): Promise<PerfilUsuario | null> {
  let json = await AsyncStorage.getItem(KEYS.PERFIL);
  if (!json) {
    // tenta chave legada
    json = await AsyncStorage.getItem(CHAVE_PERFIL_LEGADO);
  }
  return json ? JSON.parse(json) : null;
}

export async function onboardingConcluido(): Promise<boolean> {
  let val = await AsyncStorage.getItem(KEYS.ONBOARDING);
  if (!val) {
    val = await AsyncStorage.getItem(CHAVE_ONBOARDING_LEGADO);
  }
  return val === "true";
}

export async function marcarOnboardingConcluido(): Promise<void> {
  await AsyncStorage.setItem(KEYS.ONBOARDING, "true");
}

export async function resetarApp(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.PERFIL,
    KEYS.ONBOARDING,
    KEYS.FAVORITOS,
    KEYS.COMPRAS,
    KEYS.HISTORICO,
    KEYS.API_KEY,
    CHAVE_PERFIL_LEGADO,
    CHAVE_ONBOARDING_LEGADO,
  ]);
}

export async function salvarComprasStorage(
  compras: ItemCompra[],
): Promise<void> {
  await AsyncStorage.setItem(KEYS.COMPRAS, JSON.stringify(compras));
}

export async function carregarComprasStorage(): Promise<ItemCompra[]> {
  const raw = await AsyncStorage.getItem(KEYS.COMPRAS);
  return raw ? JSON.parse(raw) : [];
}

export async function salvarHistoricoStorage(
  historico: EntradaHistorico[],
): Promise<void> {
  await AsyncStorage.setItem(KEYS.HISTORICO, JSON.stringify(historico));
}

export async function carregarHistoricoStorage(): Promise<
  EntradaHistorico[]
> {
  const raw = await AsyncStorage.getItem(KEYS.HISTORICO);
  return raw ? JSON.parse(raw) : [];
}

export async function salvarFavoritosStorage(
  favoritos: ReceitaSalva[]
): Promise<void> {
  await AsyncStorage.setItem(KEYS.FAVORITOS, JSON.stringify(favoritos));
}

export async function carregarFavoritosStorage(): Promise<ReceitaSalva[]> {
  const raw = await AsyncStorage.getItem(KEYS.FAVORITOS);
  return raw ? JSON.parse(raw) : [];
}

export async function salvarApiKey(key: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.API_KEY, key.trim());
}

export async function carregarApiKey(): Promise<string> {
  const val = await AsyncStorage.getItem(KEYS.API_KEY);
  return val ?? "";
}
