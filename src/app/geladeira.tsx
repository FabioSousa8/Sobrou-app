// src/app/geladeira.tsx
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BotaoYouTube } from "../components/BotaoYouTube";
import { MarkdownText } from "../components/MarkdownText";
import { OuvirReceita } from "../components/OuvirReceita";
import { useApp } from "../Services/AppContext";
import {
  calcularMetas,
  MacrosPorcao,
  perfilFitCompleto,
  receitaEhFit,
} from "../Services/fit";
import {
  contemAlergenico,
  gerarOpcoesReceita as gerarOpcoesReceitaIA,
  gerarQuaseLa as gerarQuaseLaIA,
  gerarReceita as gerarReceitaIA,
  identificarIngredientes,
  infoAlergias,
  infoDieta,
  OpcaoReceita,
  SugestaoQuaseLa,
} from "../Services/ia";

type IngredienteLocal = {
  nome: string;
  quantidade: string;
};

export default function Geladeira() {
  const {
    perfil,
    salvarFavorito,
    registrarNoHistorico,
    refeicaoSessao,
    setRefeicaoSessao,
    adicionarCompras,
    paraGeladeira,
    consumirParaGeladeira,
  } = useApp();

  const [ingredientes, setIngredientes] = useState<IngredienteLocal[]>([]);
  const [vencer, setVencer] = useState<string[]>([]);
  const [inputManual, setInputManual] = useState("");
  const [inputVencer, setInputVencer] = useState("");
  const [qtdSelecionada, setQtdSelecionada] = useState("médio");
  const [carregandoFoto, setCarregandoFoto] = useState(false);

  const [modalConfirmar, setModalConfirmar] = useState(false);
  const [modalReceita, setModalReceita] = useState(false);
  const [receitaGerada, setReceitaGerada] = useState("");
  const [nutricaoReceita, setNutricaoReceita] = useState<MacrosPorcao | null>(
    null,
  );
  const [gerando, setGerando] = useState(false);
  const [receitaSalva, setReceitaSalva] = useState(false);
  // A receita completa atual já foi registrada no histórico ("Fiz essa
  // receita")? Evita duplicar a mesma receita sem nova ação do usuário.
  const [receitaRegistrada, setReceitaRegistrada] = useState(false);

  // Opções de receita: a geração agora devolve 3 opções e o usuário
  // escolhe uma para ver a receita completa.
  const [opcoes, setOpcoes] = useState<OpcaoReceita[] | null>(null);
  const [mostrandoOpcoes, setMostrandoOpcoes] = useState(false);
  const [erroOpcoes, setErroOpcoes] = useState("");

  // "Quase lá": receitas a 1–3 ingredientes de distância
  const [quaseLa, setQuaseLa] = useState<SugestaoQuaseLa[] | null>(null);
  const [carregandoQuaseLa, setCarregandoQuaseLa] = useState(false);
  const [erroQuaseLa, setErroQuaseLa] = useState("");
  const [adicionadas, setAdicionadas] = useState<string[]>([]);

  const totalItens = ingredientes.length + vencer.length;

  // Itens comprados que voltaram para a geladeira entram na lista local.
  // O merge é adiado para um microtask para não chamar setState de forma
  // síncrona dentro do efeito.
  useEffect(() => {
    if (paraGeladeira.length === 0) return;
    const itens = paraGeladeira;
    queueMicrotask(() => {
      setIngredientes((atuais) => {
        const nomes = new Set(atuais.map((i) => i.nome.toLowerCase()));
        const novos = itens
          .filter((n) => !nomes.has(n.toLowerCase()))
          .map((nome) => ({ nome, quantidade: "médio" }));
        return [...atuais, ...novos];
      });
      consumirParaGeladeira();
    });
  }, [paraGeladeira, consumirParaGeladeira]);

  const adicionarManual = () => {
    const nome = inputManual.trim();
    if (!nome) return;
    setIngredientes([...ingredientes, { nome, quantidade: qtdSelecionada }]);
    setInputManual("");
  };

  const adicionarVencer = () => {
    const nome = inputVencer.trim();
    if (!nome) return;
    setVencer([...vencer, nome]);
    setInputVencer("");
  };

  const removerIngrediente = (idx: number) => {
    setIngredientes(ingredientes.filter((_, i) => i !== idx));
  };

  const removerVencer = (idx: number) => {
    setVencer(vencer.filter((_, i) => i !== idx));
  };

  const tirarFoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permissão negada",
        "Precisamos da câmera para identificar ingredientes.",
      );
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0].base64) return;

    setCarregandoFoto(true);
    try {
      const resposta = await identificarIngredientes(result.assets[0].base64);
      const novos: IngredienteLocal[] = resposta
        .split("\n")
        .filter(Boolean)
        .map((nome) => ({ nome: nome.trim(), quantidade: "médio" }));
      setIngredientes([...ingredientes, ...novos]);
    } catch (e: any) {
      Alert.alert("Erro", e.message);
    } finally {
      setCarregandoFoto(false);
    }
  };

  /** Monta o prompt da receita completa, com o contexto do perfil. */
  const montarPromptReceita = (
    opcaoTitulo?: string,
    reforcoAlergia?: string,
  ) => {
    const listaIngredientes = ingredientes
      .map((i) => `${i.nome} (${i.quantidade})`)
      .join(", ");

    const listaVencer = vencer.length
      ? `\nIngredientes perto do vencimento (priorizar): ${vencer.join(", ")}`
      : "";

    const nivelInfo = perfil?.nivel
      ? `\nNível na cozinha: ${perfil.nivel}`
      : "";
    const nomeUsuario = perfil?.nome ? `para ${perfil.nome}` : "";

    // Modo Fit: pede uma receita alinhada à meta diária, quando configurado
    const fit = perfil?.fit;
    const fitInfo =
      fit && perfilFitCompleto(fit)
        ? (() => {
            const metas = calcularMetas(fit);
            return `\nModo Fit: crie uma receita adequada a quem quer ${fit.objetivo === "perder" ? "perder peso" : fit.objetivo === "ganhar" ? "ganhar peso" : "manter o peso"} — meta diária de ${metas.metaKcal} kcal (proteína ${metas.proteinaG}g, carbo ${metas.carboG}g, gordura ${metas.gorduraG}g). Prefira uma porção com no máximo 35% da meta diária e pelo menos 20 g de proteína.`;
          })()
        : "";

    const escolha = opcaoTitulo
      ? `\nReceita escolhida: ${opcaoTitulo}\nCrie a receita completa dessa opção.`
      : "";
    const reforco = reforcoAlergia
      ? `\nATENÇÃO: NÃO use ${reforcoAlergia} nem nenhum derivado em nenhuma parte da receita.`
      : "";

    return `Você é um chef criativo. Crie uma receita deliciosa ${nomeUsuario} usando principalmente estes ingredientes: ${listaIngredientes}${listaVencer}${infoDieta(perfil)}${infoAlergias(perfil)}${nivelInfo}${fitInfo}${escolha}${reforco}\nRefeição: ${refeicaoSessao}\n\nFormate a receita com: nome, tempo de preparo, ingredientes completos e modo de preparo passo a passo. Seja detalhado e motivador!`;
  };

  /** Passo 1: busca 3 opções de receita para o usuário escolher. */
  const buscarOpcoes = async () => {
    setModalConfirmar(false);
    setGerando(true);
    setReceitaGerada("");
    setNutricaoReceita(null);
    setReceitaSalva(false);
    setReceitaRegistrada(false);
    setOpcoes(null);
    setErroOpcoes("");
    setMostrandoOpcoes(true);
    setModalReceita(true);

    try {
      const resultado = await gerarOpcoesReceitaIA({
        ingredientes: ingredientes.map((i) => i.nome),
        vencer,
        refeicao: refeicaoSessao,
        perfil: perfil ?? null,
      });
      setOpcoes(resultado);
    } catch (e: any) {
      setOpcoes([]);
      setErroOpcoes(e.message || "Não foi possível buscar opções.");
    } finally {
      setGerando(false);
    }
  };

  /** Passo 2: gera a receita completa da opção escolhida. */
  const gerarReceitaCompleta = async (opcao: OpcaoReceita) => {
    setMostrandoOpcoes(false);
    setGerando(true);
    setReceitaGerada("");
    setNutricaoReceita(null);
    setReceitaSalva(false);
    setReceitaRegistrada(false);

    try {
      let resultado = await gerarReceitaIA(montarPromptReceita(opcao.titulo));
      // Rede de segurança: se a receita completa mencionar um alergênico
      // do perfil (a lista de opções já filtra, mas o texto completo pode
      // trazer um ingrediente que a descrição curta não citava), descarta
      // e tenta de novo com o aviso reforçado. Se persistir, não exibe.
      const alergias = perfil?.alergias ?? [];
      let alergenico =
        alergias.length > 0
          ? contemAlergenico(resultado.texto, alergias)
          : null;
      if (alergenico) {
        resultado = await gerarReceitaIA(
          montarPromptReceita(opcao.titulo, alergenico),
        );
        alergenico =
          alergias.length > 0
            ? contemAlergenico(resultado.texto, alergias)
            : null;
      }
      if (alergenico) {
        setReceitaGerada(
          `A receita gerada continha ${alergenico}, que está na sua lista de alergias, e foi descartada por segurança. Tente gerar novamente.`,
        );
        setNutricaoReceita(null);
        return;
      }
      setReceitaGerada(resultado.texto);
      setNutricaoReceita(resultado.nutricao ?? null);
    } catch (e: any) {
      setReceitaGerada(`Erro ao gerar receita: ${e.message}`);
    } finally {
      setGerando(false);
    }
  };

  const buscarQuaseLa = async () => {
    if (totalItens === 0) return;
    setCarregandoQuaseLa(true);
    setErroQuaseLa("");
    try {
      const disponiveis = [
        ...ingredientes.map((i) => i.nome),
        ...vencer,
      ];
      const sugestoes = await gerarQuaseLaIA({ disponiveis, perfil });
      setQuaseLa(sugestoes);
    } catch (e: any) {
      setQuaseLa([]);
      setErroQuaseLa(e.message || "Não foi possível buscar sugestões.");
    } finally {
      setCarregandoQuaseLa(false);
    }
  };

  const handleQueroFazer = async (sugestao: SugestaoQuaseLa) => {
    const adicionados = await adicionarCompras(sugestao.faltam, sugestao.nome);
    if (adicionados > 0 || sugestao.faltam.length > 0) {
      setAdicionadas((atual) =>
        atual.includes(sugestao.nome) ? atual : [...atual, sugestao.nome]
      );
    }
  };

  const handleSalvar = () => {
    if (!receitaGerada) return;
    const titulo =
      receitaGerada.split("\n")[0].replace(/[#*]/g, "").trim() ||
      "Receita sem título";
    salvarFavorito({
      id: Date.now().toString(),
      titulo,
      conteudo: receitaGerada,
      savedAt: new Date().toISOString(),
      ...(nutricaoReceita ? { nutricao: nutricaoReceita } : {}),
    });
    setReceitaSalva(true);
    Alert.alert("✅ Salvo!", "Receita adicionada aos seus favoritos.");
  };

  /**
   * Registra a receita no histórico. O registro é uma ação explícita do
   * usuário ("Fiz essa receita"), não automática ao gerar: o histórico
   * deve refletir o que ele realmente cozinhou, sem duplicar a mesma
   * receita gerada — o botão desabilita após registrar.
   */
  const handleFizReceita = async () => {
    if (!receitaGerada || receitaRegistrada) return;
    const titulo =
      receitaGerada.split("\n")[0].replace(/[#*]/g, "").trim() ||
      "Receita sem título";
    await registrarNoHistorico({
      titulo,
      ingredientes: [...ingredientes.map((i) => i.nome), ...vencer],
      refeicao: refeicaoSessao,
      ...(nutricaoReceita ? { nutricao: nutricaoReceita } : {}),
    });
    setReceitaRegistrada(true);
    Alert.alert(
      "🍳 Registrada!",
      "Receita adicionada ao seu histórico. Veja as estatísticas na aba Histórico.",
    );
  };

  const handleCompartilhar = async () => {
    if (!receitaGerada) return;
    const titulo =
      receitaGerada.split("\n")[0].replace(/[#*]/g, "").trim() ||
      "Receita";
    const nutricaoTexto = nutricaoReceita
      ? `\n\n📊 Por porção: ${nutricaoReceita.kcal} kcal · P ${nutricaoReceita.proteinaG}g · C ${nutricaoReceita.carboG}g · G ${nutricaoReceita.gorduraG}g`
      : "";
    try {
      await Share.share({
        message: `🍽️ ${titulo}\n\n${receitaGerada}${nutricaoTexto}\n\n— Compartilhado via Sobrou?`,
        title: titulo,
      });
    } catch (e: any) {
      Alert.alert("Erro ao compartilhar", e.message);
    }
  };

  // Título da receita completa atual (primeira linha, sem Markdown) e se
  // ela é uma receita de verdade — e não uma mensagem de erro/descartada,
  // que não deve ser lida em voz alta nem virar busca no YouTube.
  const tituloReceitaGerada =
    receitaGerada.split("\n")[0].replace(/[#*]/g, "").trim();
  const receitaValida =
    receitaGerada.length > 0 &&
    !receitaGerada.startsWith("Erro ao gerar receita") &&
    !receitaGerada.startsWith("A receita gerada continha");

  const QUANTIDADES = ["pouco", "médio", "bastante"];  const REFEICOES = [
    "Café da manhã",
    "Almoço",
    "Lanche",
    "Jantar",
    "Sobremesa",
  ];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.secaoTitulo}>🧺 Ingredientes disponíveis</Text>

        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Ex: frango, arroz, cebola..."
            placeholderTextColor="#666"
            value={inputManual}
            onChangeText={setInputManual}
            onSubmitEditing={adicionarManual}
            returnKeyType="done"
          />
          <TouchableOpacity style={styles.btnAdd} onPress={adicionarManual}>
            <Text style={styles.btnAddText}>+</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.qtdRow}>
          {QUANTIDADES.map((q) => (
            <TouchableOpacity
              key={q}
              style={[
                styles.qtdBtn,
                qtdSelecionada === q && styles.qtdBtnAtivo,
              ]}
              onPress={() => setQtdSelecionada(q)}
            >
              <Text
                style={[
                  styles.qtdText,
                  qtdSelecionada === q && styles.qtdTextAtivo,
                ]}
              >
                {q}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.btnFoto}
          onPress={tirarFoto}
          disabled={carregandoFoto}
        >
          {carregandoFoto ? (
            <ActivityIndicator color="#4CAF50" />
          ) : (
            <Text style={styles.btnFotoText}>📷 Identificar por foto</Text>
          )}
        </TouchableOpacity>

        <View style={styles.tagsContainer}>
          {ingredientes.map((ing, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.tag}
              onPress={() => removerIngrediente(idx)}
            >
              <Text style={styles.tagText}>
                {ing.nome} · {ing.quantidade} ✕
              </Text>
            </TouchableOpacity>
          ))}
          {ingredientes.length === 0 && (
            <Text style={styles.vazio}>Nenhum ingrediente ainda.</Text>
          )}
        </View>

        <Text style={styles.secaoTitulo}>⚠️ Prestes a vencer</Text>
        <Text style={styles.secaoSub}>
          Esses ingredientes serão priorizados na receita
        </Text>

        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Ex: leite, tomate..."
            placeholderTextColor="#666"
            value={inputVencer}
            onChangeText={setInputVencer}
            onSubmitEditing={adicionarVencer}
            returnKeyType="done"
          />
          <TouchableOpacity style={styles.btnAdd} onPress={adicionarVencer}>
            <Text style={styles.btnAddText}>+</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tagsContainer}>
          {vencer.map((nome, idx) => (
            <TouchableOpacity
              key={idx}
              style={[styles.tag, styles.tagVencer]}
              onPress={() => removerVencer(idx)}
            >
              <Text style={styles.tagText}>{nome} ✕</Text>
            </TouchableOpacity>
          ))}
          {vencer.length === 0 && (
            <Text style={styles.vazio}>Nenhum ingrediente a vencer.</Text>
          )}
        </View>

        {/* ─── Quase lá ─── */}
        <Text style={styles.secaoTitulo}>✨ Quase lá</Text>
        <Text style={styles.secaoSub}>
          Receitas que você faria comprando só mais 1, 2 ou 3 ingredientes
        </Text>

        {totalItens === 0 ? (
          <Text style={styles.vazio}>
            Adicione ingredientes acima para ver sugestões.
          </Text>
        ) : (
          <>
            <TouchableOpacity
              style={styles.btnQuaseLa}
              onPress={buscarQuaseLa}
              disabled={carregandoQuaseLa}
            >
              {carregandoQuaseLa ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnQuaseLaTexto}>
                  🔍 Ver receitas quase lá
                </Text>
              )}
            </TouchableOpacity>

            {erroQuaseLa ? (
              <Text style={styles.erro}>{erroQuaseLa}</Text>
            ) : null}

            {quaseLa !== null && !carregandoQuaseLa && quaseLa.length === 0 ? (
              <Text style={styles.vazio}>
                Nenhuma sugestão por enquanto — tente adicionar mais
                ingredientes.
              </Text>
            ) : null}

            {quaseLa?.map((sugestao) => {
              const jaAdicionada = adicionadas.includes(sugestao.nome);
              const ehFit =
                sugestao.nutricao &&
                perfil?.fit &&
                perfilFitCompleto(perfil.fit) &&
                receitaEhFit(
                  sugestao.nutricao,
                  calcularMetas(perfil.fit),
                );
              return (
                <View key={sugestao.nome} style={styles.cardQuaseLa}>
                  <View style={styles.quaseLaTopo}>
                    <Text style={styles.quaseLaNome}>{sugestao.nome}</Text>
                    {ehFit ? (
                      <View style={styles.seloFit}>
                        <Text style={styles.seloFitTexto}>💪 Fit</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.quaseLaTem}>
                    ✅ Você tem: {sugestao.tem.join(", ")}
                  </Text>
                  <Text style={styles.quaseLaFalta}>
                    🛒 Falta: {sugestao.faltam.join(", ")}
                  </Text>
                  {sugestao.nutricao ? (
                    <Text style={styles.quaseLaNutricao}>
                      📊 Por porção: {sugestao.nutricao.kcal} kcal · P{" "}
                      {sugestao.nutricao.proteinaG}g · C{" "}
                      {sugestao.nutricao.carboG}g · G{" "}
                      {sugestao.nutricao.gorduraG}g
                    </Text>
                  ) : null}
                  {jaAdicionada ? (
                    <View style={styles.quaseLaAdicionada}>
                      <Text style={styles.quaseLaAdicionadaTexto}>
                        ✅ Na lista de compras
                      </Text>
                      <TouchableOpacity
                        onPress={() => router.replace("/compras" as any)}
                      >
                        <Text style={styles.quaseLaVerLista}>
                          Ver lista →
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.btnQueroFazer}
                      onPress={() => handleQueroFazer(sugestao)}
                    >
                      <Text style={styles.btnQueroFazerTexto}>
                        Quero fazer — adicionar falta à lista
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {totalItens > 0 && (
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.btnGerar}
            onPress={() => setModalConfirmar(true)}
          >
            <Text style={styles.btnGerarText}>
              ✨ Gerar receita ({totalItens}{" "}
              {totalItens === 1 ? "item" : "itens"})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* MODAL: Confirmar refeição */}
      <Modal
        visible={modalConfirmar}
        transparent
        animationType="slide"
        onRequestClose={() => setModalConfirmar(false)}
      >
        <Pressable
          style={styles.overlay}
          onPress={() => setModalConfirmar(false)}
        >
          <View style={styles.modalBox}>
            <Text style={styles.modalTitulo}>🍽️ Qual refeição?</Text>
            {REFEICOES.map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.refeicaoBtn,
                  refeicaoSessao === r && styles.refeicaoBtnAtivo,
                ]}
                onPress={() => setRefeicaoSessao(r)}
              >
                <Text
                  style={[
                    styles.refeicaoText,
                    refeicaoSessao === r && styles.refeicaoTextAtivo,
                  ]}
                >
                  {r}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={styles.btnConfirmar}
              onPress={buscarOpcoes}
            >
              <Text style={styles.btnConfirmarText}>Gerar opções ✨</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* MODAL: Receita gerada */}
      <Modal
        visible={modalReceita}
        transparent
        animationType="slide"
        onRequestClose={() => setModalReceita(false)}
      >
        <View style={styles.modalFullScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderText}>
              {mostrandoOpcoes ? "✨ Escolha uma receita" : "✨ Sua Receita"}
            </Text>
            <TouchableOpacity onPress={() => setModalReceita(false)}>
              <Text style={styles.fechar}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.receitaScroll}
            contentContainerStyle={{ padding: 20 }}
          >
            {gerando ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="large" color="#4CAF50" />
                <Text style={styles.loadingText}>
                  {mostrandoOpcoes
                    ? "Buscando opções de receita..."
                    : "Criando sua receita com IA..."}
                </Text>
              </View>
            ) : mostrandoOpcoes ? (
              <>
                {erroOpcoes ? (
                  <Text style={styles.erro}>{erroOpcoes}</Text>
                ) : null}

                {opcoes !== null && opcoes.length === 0 && !erroOpcoes ? (
                  <Text style={styles.vazio}>
                    Nenhuma opção por enquanto — as sugestões podem ter
                    contido ingredientes da sua lista de alergias e foram
                    descartadas. Tente gerar novamente.
                  </Text>
                ) : null}

                {opcoes?.map((opcao) => {
                  const ehFit =
                    opcao.nutricao &&
                    perfil?.fit &&
                    perfilFitCompleto(perfil.fit) &&
                    receitaEhFit(
                      opcao.nutricao,
                      calcularMetas(perfil.fit),
                    );
                  return (
                    <TouchableOpacity
                      key={opcao.titulo}
                      style={styles.cardQuaseLa}
                      onPress={() => gerarReceitaCompleta(opcao)}
                    >
                      <View style={styles.quaseLaTopo}>
                        <Text style={styles.quaseLaNome}>
                          {opcao.titulo}
                        </Text>
                        {ehFit ? (
                          <View style={styles.seloFit}>
                            <Text style={styles.seloFitTexto}>💪 Fit</Text>
                          </View>
                        ) : null}
                      </View>
                      {opcao.descricao ? (
                        <Text style={styles.opcaoDescricao}>
                          {opcao.descricao}
                        </Text>
                      ) : null}
                      {opcao.tempo ? (
                        <Text style={styles.opcaoTempo}>
                          ⏱️ {opcao.tempo}
                        </Text>
                      ) : null}
                      {opcao.nutricao ? (
                        <Text style={styles.quaseLaNutricao}>
                          📊 Por porção: {opcao.nutricao.kcal} kcal · P{" "}
                          {opcao.nutricao.proteinaG}g · C{" "}
                          {opcao.nutricao.carboG}g · G{" "}
                          {opcao.nutricao.gorduraG}g
                        </Text>
                      ) : null}
                      <Text style={styles.opcaoCta}>
                        Ver receita completa →
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {opcoes !== null ? (
                  <TouchableOpacity
                    style={styles.btnQuaseLa}
                    onPress={buscarOpcoes}
                  >
                    <Text style={styles.btnQuaseLaTexto}>
                      🔄 Gerar outras opções
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <>
                {opcoes !== null ? (
                  <TouchableOpacity
                    style={styles.btnVoltarOpcoes}
                    onPress={() => setMostrandoOpcoes(true)}
                  >
                    <Text style={styles.btnVoltarOpcoesTexto}>
                      ← Ver outras opções
                    </Text>
                  </TouchableOpacity>
                ) : null}
                {nutricaoReceita ? (
                  <View style={styles.nutricaoCard}>
                    <View style={styles.nutricaoTopo}>
                      <Text style={styles.nutricaoTitulo}>
                        📊 Por porção · {nutricaoReceita.kcal} kcal
                      </Text>
                      {perfil?.fit &&
                      perfilFitCompleto(perfil.fit) &&
                      receitaEhFit(
                        nutricaoReceita,
                        calcularMetas(perfil.fit),
                      ) ? (
                        <View style={styles.seloFit}>
                          <Text style={styles.seloFitTexto}>💪 Fit</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.nutricaoMacros}>
                      Proteína {nutricaoReceita.proteinaG}g · Carbo{" "}
                      {nutricaoReceita.carboG}g · Gordura{" "}
                      {nutricaoReceita.gorduraG}g
                    </Text>
                  </View>
                ) : null}
                {receitaValida ? (
                  <View style={styles.acoesReceitaRow}>
                    <OuvirReceita
                      texto={receitaGerada}
                      ativo={modalReceita && !mostrandoOpcoes && !gerando}
                    />
                    <BotaoYouTube
                      titulo={tituloReceitaGerada}
                      ativo={modalReceita && !mostrandoOpcoes && !gerando}
                    />
                  </View>
                ) : null}
                <MarkdownText text={receitaGerada} />
              </>
            )}
          </ScrollView>

          {!gerando && receitaGerada ? (
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[
                  styles.btnFizReceita,
                  receitaRegistrada && styles.btnFizReceitaJa,
                ]}
                onPress={handleFizReceita}
                disabled={receitaRegistrada}
              >
                <Text style={styles.btnFizReceitaText}>
                  {receitaRegistrada
                    ? "✅ Registrada no histórico"
                    : "🍳 Fiz essa receita"}
                </Text>
              </TouchableOpacity>
              <View style={styles.botoesRow}>
                <TouchableOpacity
                  style={styles.btnCompartilhar}
                  onPress={handleCompartilhar}
                >
                  <Text style={styles.btnCompartilharText}>📤 Compartilhar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnSalvar, receitaSalva && styles.btnSalvarJa]}
                  onPress={handleSalvar}
                  disabled={receitaSalva}
                >
                  <Text style={styles.btnSalvarText}>
                    {receitaSalva ? "✅ Salvo!" : "⭐ Salvar"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111" },
  scroll: { padding: 16 },
  secaoTitulo: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 20,
    marginBottom: 4,
  },
  secaoSub: { color: "#888", fontSize: 12, marginBottom: 10 },
  row: { flexDirection: "row", gap: 8, marginBottom: 8 },
  input: {
    backgroundColor: "#1e1e1e",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 10,
    color: "#fff",
    padding: 12,
    fontSize: 15,
  },
  btnAdd: {
    backgroundColor: "#4CAF50",
    borderRadius: 10,
    width: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  btnAddText: { color: "#fff", fontSize: 24, fontWeight: "700" },
  qtdRow: { flexDirection: "row", gap: 8, marginBottom: 10 },
  qtdBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 8,
    padding: 8,
    alignItems: "center",
  },
  qtdBtnAtivo: { backgroundColor: "#4CAF50", borderColor: "#4CAF50" },
  qtdText: { color: "#888", fontSize: 13 },
  qtdTextAtivo: { color: "#fff", fontWeight: "700" },
  btnFoto: {
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
    marginBottom: 12,
  },
  btnFotoText: { color: "#4CAF50", fontSize: 15, fontWeight: "600" },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  tag: {
    backgroundColor: "#2a2a2a",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#444",
  },
  tagVencer: { borderColor: "#FF9800" },
  tagText: { color: "#ddd", fontSize: 13 },
  vazio: { color: "#555", fontSize: 13, fontStyle: "italic" },
  erro: { color: "#ff6b6b", fontSize: 13, marginTop: 8 },
  btnQuaseLa: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginBottom: 12,
  },
  btnQuaseLaTexto: { color: "#4CAF50", fontSize: 15, fontWeight: "700" },
  cardQuaseLa: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  quaseLaTopo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  quaseLaNome: { color: "#fff", fontSize: 16, fontWeight: "700", flex: 1 },
  quaseLaTem: { color: "#aaa", fontSize: 13, lineHeight: 19 },
  quaseLaFalta: {
    color: "#FFB74D",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginTop: 4,
  },
  quaseLaNutricao: { color: "#888", fontSize: 12, marginTop: 6 },
  opcaoDescricao: { color: "#ccc", fontSize: 14, lineHeight: 20 },
  opcaoTempo: { color: "#888", fontSize: 13, marginTop: 6 },
  opcaoCta: {
    color: "#4CAF50",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 10,
  },
  btnVoltarOpcoes: { marginBottom: 12 },
  btnVoltarOpcoesTexto: { color: "#4CAF50", fontSize: 14, fontWeight: "700" },
  btnQueroFazer: {
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    marginTop: 12,
  },
  btnQueroFazerTexto: { color: "#fff", fontSize: 14, fontWeight: "700" },
  quaseLaAdicionada: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    backgroundColor: "#1a3d1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 12,
    padding: 12,
  },
  quaseLaAdicionadaTexto: { color: "#fff", fontSize: 14, fontWeight: "700" },
  quaseLaVerLista: { color: "#4CAF50", fontSize: 14, fontWeight: "700" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#111",
    padding: 16,
    paddingBottom: Platform.OS === "ios" ? 32 : 16,
    borderTopWidth: 1,
    borderTopColor: "#2a2a2a",
  },
  btnGerar: {
    backgroundColor: "#4CAF50",
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
  },
  btnGerarText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  modalBox: {
    backgroundColor: "#1a1a1a",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    gap: 10,
  },
  modalTitulo: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
    textAlign: "center",
  },
  refeicaoBtn: {
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
  },
  refeicaoBtnAtivo: { backgroundColor: "#4CAF50", borderColor: "#4CAF50" },
  refeicaoText: { color: "#aaa", fontSize: 15 },
  refeicaoTextAtivo: { color: "#fff", fontWeight: "700" },
  btnConfirmar: {
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  btnConfirmarText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  modalFullScreen: { flex: 1, backgroundColor: "#111" },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: Platform.OS === "ios" ? 56 : 20,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  modalHeaderText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  fechar: { color: "#888", fontSize: 20 },
  receitaScroll: { flex: 1 },
  loadingBox: { alignItems: "center", paddingTop: 80, gap: 16 },
  loadingText: { color: "#888", fontSize: 15 },
  nutricaoCard: {
    backgroundColor: "#1a3d1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  nutricaoTopo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  nutricaoTitulo: { color: "#fff", fontSize: 15, fontWeight: "700" },
  nutricaoMacros: { color: "#aaa", fontSize: 13, marginTop: 6 },
  acoesReceitaRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  seloFit: {
    backgroundColor: "#4CAF50",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  seloFitTexto: { color: "#fff", fontSize: 12, fontWeight: "700" },
  modalFooter: {
    padding: 16,
    paddingBottom: Platform.OS === "ios" ? 32 : 16,
    borderTopWidth: 1,
    borderTopColor: "#222",
  },
  botoesRow: {
    flexDirection: "row",
    gap: 10,
  },
  btnFizReceita: {
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  btnFizReceitaJa: {
    backgroundColor: "#1a3d1a",
    borderWidth: 1,
    borderColor: "#4CAF50",
  },
  btnFizReceitaText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnCompartilhar: {
    flex: 1,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  btnCompartilharText: { color: "#aaa", fontSize: 15, fontWeight: "600" },
  btnSalvar: {
    flex: 1,
    backgroundColor: "#4CAF50",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  btnSalvarJa: { backgroundColor: "#2a2a2a", borderColor: "#333", borderWidth: 1 },
  btnSalvarText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
