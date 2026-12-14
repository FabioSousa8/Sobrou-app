// src/Services/AppContext.tsx
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  carregarComprasStorage,
  carregarFavoritosStorage,
  carregarHistoricoStorage,
  carregarPerfil,
  EntradaHistorico,
  ItemCompra,
  PerfilUsuario,
  ReceitaSalva,
  salvarComprasStorage,
  salvarFavoritosStorage,
  salvarHistoricoStorage,
} from "./storage";

export type { EntradaHistorico, ItemCompra, ReceitaSalva };

export type Ingrediente = {
  nome: string;
  qty: string;
};

export type AppState = {
  perfil: PerfilUsuario | null;
  setPerfil: (v: PerfilUsuario) => void;
  perfilCarregado: boolean;

  ingredientes: Ingrediente[];
  setIngredientes: (v: Ingrediente[]) => void;
  vencer: string[];
  setVencer: (v: string[]) => void;
  tempo: string;
  setTempo: (v: string) => void;
  refeicaoSessao: string;
  setRefeicaoSessao: (v: string) => void;

  /** Histórico de receitas feitas (mais recentes primeiro). */
  historico: EntradaHistorico[];
  /** Registra uma receita como feita. Sem id/data: são gerados aqui. */
  registrarNoHistorico: (
    entrada: Omit<EntradaHistorico, "id" | "registradaEm">,
  ) => Promise<void>;
  limparHistorico: () => Promise<void>;

  favoritos: ReceitaSalva[];
  salvarFavorito: (r: ReceitaSalva) => Promise<void>;
  removerFavorito: (id: string) => Promise<void>;
  atualizarFavorito: (
    id: string,
    updates: Partial<ReceitaSalva>
  ) => Promise<void>;

  /** Lista de compras ("Quase lá" → "Quero fazer"). */
  compras: ItemCompra[];
  /** Adiciona nomes à lista, sem duplicar itens já presentes (comprados ou não). Retorna quantos foram adicionados. */
  adicionarCompras: (nomes: string[], origem?: string) => Promise<number>;
  alternarComprado: (id: string) => Promise<void>;
  removerCompra: (id: string) => Promise<void>;
  limparComprados: () => Promise<void>;
  /**
   * Move um item comprado para a geladeira: remove da lista e o coloca na
   * fila `paraGeladeira`, que a tela da geladeira consome ao abrir.
   */
  moverCompraParaGeladeira: (id: string) => Promise<void>;
  paraGeladeira: string[];
  consumirParaGeladeira: () => void;

  ultimaReceita: string;
  setUltimaReceita: (v: string) => void;
};

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [perfil, setPerfilState] = useState<PerfilUsuario | null>(null);
  const [perfilCarregado, setPerfilCarregado] = useState(false);
  const [ingredientes, setIngredientes] = useState<Ingrediente[]>([]);
  const [vencer, setVencer] = useState<string[]>([]);
  const [tempo, setTempo] = useState("30");
  const [refeicaoSessao, setRefeicaoSessao] = useState("almoço");
  const [historico, setHistorico] = useState<EntradaHistorico[]>([]);
  const [favoritos, setFavoritos] = useState<ReceitaSalva[]>([]);
  const [compras, setCompras] = useState<ItemCompra[]>([]);
  const [paraGeladeira, setParaGeladeira] = useState<string[]>([]);
  const [ultimaReceita, setUltimaReceita] = useState("");

  useEffect(() => {
    Promise.all([
      carregarPerfil(),
      carregarFavoritosStorage(),
      carregarComprasStorage(),
      carregarHistoricoStorage(),
    ]).then(([p, favs, comp, hist]) => {
      if (p) {
        setPerfilState(p);
        setRefeicaoSessao(p.refeicaoPreferida || "almoço");
      }
      setFavoritos(favs);
      setCompras(comp);
      setHistorico(hist);
      setPerfilCarregado(true);
    });
  }, []);

  function setPerfil(p: PerfilUsuario) {
    setPerfilState(p);
    setRefeicaoSessao(p.refeicaoPreferida || "almoço");
  }

  async function salvarFavorito(r: ReceitaSalva): Promise<void> {
    const novaLista = [r, ...favoritos];
    setFavoritos(novaLista);
    await salvarFavoritosStorage(novaLista);
  }

  async function removerFavorito(id: string): Promise<void> {
    const novaLista = favoritos.filter((f) => f.id !== id);
    setFavoritos(novaLista);
    await salvarFavoritosStorage(novaLista);
  }

  async function atualizarFavorito(
    id: string,
    updates: Partial<ReceitaSalva>
  ): Promise<void> {
    const novaLista = favoritos.map((f) =>
      f.id === id ? { ...f, ...updates } : f
    );
    setFavoritos(novaLista);
    await salvarFavoritosStorage(novaLista);
  }

  function normalizarNome(nome: string): string {
    return nome.trim().toLowerCase();
  }

  async function adicionarCompras(
    nomes: string[],
    origem?: string
  ): Promise<number> {
    const existentes = new Set(compras.map((c) => normalizarNome(c.nome)));
    const novos: ItemCompra[] = [];
    for (const nome of nomes) {
      const limpo = nome.trim();
      if (!limpo || existentes.has(normalizarNome(limpo))) continue;
      existentes.add(normalizarNome(limpo));
      novos.push({
        id: `${Date.now()}-${novos.length}`,
        nome: limpo,
        comprado: false,
        ...(origem ? { origem } : {}),
        adicionadoEm: new Date().toISOString(),
      });
    }
    if (novos.length === 0) return 0;
    const novaLista = [...compras, ...novos];
    setCompras(novaLista);
    await salvarComprasStorage(novaLista);
    return novos.length;
  }

  async function alternarComprado(id: string): Promise<void> {
    const novaLista = compras.map((c) =>
      c.id === id ? { ...c, comprado: !c.comprado } : c
    );
    setCompras(novaLista);
    await salvarComprasStorage(novaLista);
  }

  async function removerCompra(id: string): Promise<void> {
    const novaLista = compras.filter((c) => c.id !== id);
    setCompras(novaLista);
    await salvarComprasStorage(novaLista);
  }

  async function limparComprados(): Promise<void> {
    const novaLista = compras.filter((c) => !c.comprado);
    setCompras(novaLista);
    await salvarComprasStorage(novaLista);
  }

  async function moverCompraParaGeladeira(id: string): Promise<void> {
    const item = compras.find((c) => c.id === id);
    if (!item) return;
    const novaLista = compras.filter((c) => c.id !== id);
    setCompras(novaLista);
    await salvarComprasStorage(novaLista);
    setParaGeladeira((atual) =>
      atual.some((n) => normalizarNome(n) === normalizarNome(item.nome))
        ? atual
        : [...atual, item.nome]
    );
  }

  function consumirParaGeladeira(): void {
    setParaGeladeira([]);
  }

  async function registrarNoHistorico(
    entrada: Omit<EntradaHistorico, "id" | "registradaEm">,
  ): Promise<void> {
    const nova: EntradaHistorico = {
      ...entrada,
      id: Date.now().toString(),
      registradaEm: new Date().toISOString(),
    };
    const novaLista = [nova, ...historico];
    setHistorico(novaLista);
    await salvarHistoricoStorage(novaLista);
  }

  async function limparHistorico(): Promise<void> {
    setHistorico([]);
    await salvarHistoricoStorage([]);
  }

  return (
    <AppContext.Provider
      value={{
        perfil,
        setPerfil,
        perfilCarregado,
        ingredientes,
        setIngredientes,
        vencer,
        setVencer,
        tempo,
        setTempo,
        refeicaoSessao,
        setRefeicaoSessao,
        historico,
        registrarNoHistorico,
        limparHistorico,
        favoritos,
        salvarFavorito,
        removerFavorito,
        atualizarFavorito,
        compras,
        adicionarCompras,
        alternarComprado,
        removerCompra,
        limparComprados,
        moverCompraParaGeladeira,
        paraGeladeira,
        consumirParaGeladeira,
        ultimaReceita,
        setUltimaReceita,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be inside AppProvider");
  return ctx;
}
