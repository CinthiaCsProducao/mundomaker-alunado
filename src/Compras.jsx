import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Estoque from "./Estoque";
import { LOGO_COTACAO } from "./logoCotacao";
import { supabase } from "./supabaseClient";
import { lerPPI, qtdNecessaria, qtdCom10, projetosDoInsumo } from "./comprasPPI";

const font = "'Archivo', 'Segoe UI', sans-serif";
// Fases padrão (usadas só se a tabela de fases ainda não existir). O administrador edita as fases na tela.
const FASES_PADRAO = [
  { id: "cotar",     label: "A cotar",              cor: "#9e9e9e", ordem: 1 },
  { id: "cotacao",   label: "Em cotação",           cor: "#1e88e5", ordem: 2 },
  { id: "aprovacao", label: "Aguardando aprovação", cor: "#FFA300", ordem: 3, espera_aprovacao: true },
  { id: "aprovado",  label: "Aprovado",             cor: "#39DF18", ordem: 4, libera_aprovacao: true, exige_aprovacao: true },
  { id: "comprado",  label: "Comprado",             cor: "#7e57c2", ordem: 5, exige_aprovacao: true },
  { id: "recebido",  label: "Recebido",             cor: "#2e7d32", ordem: 6, exige_aprovacao: true, final: true },
];
const brl = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)))
  ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const numFmt = (v) => (v === null || v === undefined || v === "") ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dataBR = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");
const dias = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : 0);
const corParado = (d) => (d >= 14 ? "#c62828" : d >= 7 ? "#e08600" : "#777");
const rotuloDias = (d) => (d === 0 ? "hoje" : d === 1 ? "1 dia" : `${d} dias`);
const nomeFase = (id, fases) => ((fases || FASES_PADRAO).find((c) => c.id === id) || {}).label || id || "—";
const ehCancelada = (f) => !!(f && (f.cancelada || /cancel/i.test(f.label || "")));
const fasesFim = (fases) => new Set((fases || []).filter((f) => f.final || ehCancelada(f)).map((f) => f.id));
const fmtDur = (d) => (d === null || d === undefined ? "—" : d < 1 ? `${Math.max(1, Math.round(d * 24))} h` : `${d.toFixed(1).replace(".", ",")} d`);
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const inicioMesAtual = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };
const mesAtualRotulo = () => `${MESES[new Date().getMonth()]}/${new Date().getFullYear()}`;
// Vila Madalena: entra no dashboard do mês o que foi criado no mês, o que ainda está aberto e o que foi finalizado no mês
const noMesAtual = (c, fases) => {
  const ini = inicioMesAtual().getTime();
  const fim = fasesFim(fases);
  return new Date(c.criado_em).getTime() >= ini || !fim.has(c.status) || new Date(c.fase_desde || c.atualizado_em).getTime() >= ini;
};
const refCard = (c) => (c.protocolo ? c.protocolo : String(c.mtr_id || "").startsWith("MANUAL") ? "manual" : `#MTR${c.mtr_id}`);
const iniciais = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
const CORES_AVATAR = ["#1e88e5", "#7e57c2", "#e08600", "#2e7d32", "#c62828", "#00838f", "#6d4c41"];
const corAvatar = (txt) => CORES_AVATAR[[...String(txt || "")].reduce((a, ch) => a + ch.charCodeAt(0), 0) % CORES_AVATAR.length];
function Avatar({ nome, email, tam = 24 }) {
  return (
    <span title={nome || email} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: tam, height: tam, borderRadius: "50%", background: corAvatar(email || nome), color: "#fff", fontSize: tam * 0.42, fontWeight: 800, flexShrink: 0 }}>{iniciais(nome || email)}</span>
  );
}
// Campo em reais: só dígitos; a vírgula entra sozinha (digitou 1250 = R$ 12,50)
function MoedaInput({ value, onChange, style, placeholder }) {
  const n = value === "" || value === null || value === undefined ? null : parseFloat(value);
  const vazio = n === null || Number.isNaN(n);
  let casas = 2;
  if (!vazio) {
    const t = String(n); const i = t.indexOf(".");
    if (i >= 0) casas = Math.min(5, Math.max(2, t.length - i - 1)); // preserva valores importados com mais casas
  }
  const texto = vazio ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return (
    <div style={{ position: "relative", width: "100%" }}>
      <span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", fontSize: 13, fontWeight: 700, color: "#555", pointerEvents: "none" }}>R$</span>
      <input inputMode="numeric" value={texto} placeholder={placeholder || "0,00"} style={{ ...style, paddingLeft: 32 }}
        onChange={(e) => {
          const dig = e.target.value.replace(/\D/g, "");
          onChange(dig ? parseInt(dig, 10) / Math.pow(10, casas) : "");
        }} />
    </div>
  );
}
const COTACAO_VAZIA = () => ({ fornecedor: "", link: "", valor_unit: "", qtd: "", frete: "", prazo: "" });

// Melhor cotação = menor (valor unitário × quantidade + frete) entre as preenchidas
function analisarCotacoes(cotacoes) {
  const linhas = (cotacoes || []).map((c, i) => {
    const vu = parseFloat(c.valor_unit), q = parseFloat(c.qtd), f = parseFloat(c.frete) || 0;
    const ok = vu > 0 && q > 0;
    const total = ok ? vu * q : null;
    return { i, ok, total, geral: ok ? total + f : null };
  });
  const validas = linhas.filter((l) => l.ok);
  const melhor = validas.length ? validas.reduce((a, b) => (b.geral < a.geral ? b : a)) : null;
  return { linhas, melhor };
}

export default function Compras({ quadro = "producao", onVoltar, semVoltar, usuario, nome, podeAprovar, isAdmin }) {
  const [cards, setCards] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("");
  const [aberto, setAberto] = useState(null);
  const [importando, setImportando] = useState(false);
  const [arrastando, setArrastando] = useState(null);
  const [aba, setAba] = useState("quadro");
  const vm = quadro === "vila_madalena";
  const [fases, setFases] = useState(vm ? [] : FASES_PADRAO);
  const [editandoFases, setEditandoFases] = useState(false);
  const [novo, setNovo] = useState(false);
  const [encerrando, setEncerrando] = useState(false);
  const [cotacaoCfg, setCotacaoCfg] = useState(false);
  const [versaoHist, setVersaoHist] = useState(0);
  const [responsaveis, setResponsaveis] = useState([]);
  const [respFiltro, setRespFiltro] = useState("");
  const [movimentos, setMovimentos] = useState([]);

  const carregar = useCallback(async () => {
    setCarregando(true); setErro("");
    supabase.rpc("compras_responsaveis").then(({ data }) => setResponsaveis(data || []));
    const [r1, r2] = await Promise.all([
      supabase.from("compras_cards").select("*").eq("quadro", quadro).is("ciclo_hist_id", null).order("criado_em", { ascending: true }),
      supabase.from("compras_fases").select("*").eq("quadro", quadro).order("ordem", { ascending: true }),
    ]);
    if (r1.error) setErro("Erro ao carregar: " + r1.error.message);
    setCards(r1.data || []);
    if (!r2.error && r2.data && r2.data.length) setFases(r2.data);
    setCarregando(false);
  }, [quadro]);
  const carregarMovs = useCallback(async () => {
    const { data } = await supabase.from("compras_movimentos").select("card_id, para, em").limit(50000);
    setMovimentos(data || []);
  }, []);
  useEffect(() => { carregar(); carregarMovs(); }, [carregar, carregarMovs]);
  // Vila Madalena: fecha o dashboard dos meses que já terminaram (só cria o que ainda não existe)
  useEffect(() => {
    if (quadro !== "vila_madalena") return;
    supabase.rpc("compras_fechar_meses_pendentes").then(({ data }) => { if (data > 0) setVersaoHist((v) => v + 1); });
  }, [quadro]);
  useEffect(() => { if (aba === "dashboard") carregarMovs(); }, [aba, carregarMovs]);

  const grupos = useMemo(() => [...new Set(cards.map((c) => c.grupo).filter(Boolean))].sort(), [cards]);
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return cards.filter((c) => (!grupo || c.grupo === grupo) &&
      (!respFiltro || (respFiltro === "__sem" ? !c.responsavel_email : respFiltro === "__eu" ? (c.responsavel_email || "").toLowerCase() === (usuario || "").toLowerCase() : c.responsavel_email === respFiltro)) && (!q || (c.nome || "").toLowerCase().includes(q) || (c.nome_fantasia || "").toLowerCase().includes(q) || (c.mtr_id || "").includes(q)));
  }, [cards, busca, grupo, respFiltro, usuario]);

  async function salvarCampos(id, campos) {
    const { data, error } = await supabase.from("compras_cards").update(campos).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    setCards((l) => l.map((c) => (c.id === id ? data : c)));
    if (campos.status) carregarMovs();
    return data;
  }

  // Planilha de "Solicitação de Orçamento" (modelo da Mundo Maker): itens do filtro atual, quantidade já com os 10%
  async function gerarPlanilhaCotacao(cfg) {
    const fim = fasesFim(fases);
    const lista = filtrados.filter((c) => !fim.has(c.status))
      .sort((a, b) => (a.grupo || "").localeCompare(b.grupo || "", "pt-BR") || (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
    if (!lista.length) { alert("Não há itens em aberto neste filtro para cotar."); return; }
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Orçamento", { views: [{ showGridLines: false }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      [1.4, 19.6, 26, 100, 17, 15.7, 15, 16, 1.7].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
      const fino = { style: "thin", color: { argb: "FF000000" } };
      const MOEDA = '_-"R$" * #,##0.00_-;-"R$" * #,##0.00_-;_-"R$" * "-"??_-;_-@_-';

      // faixa verde com o título e o logo
      ws.mergeCells("B2:H4");
      const t = ws.getCell("B2");
      t.value = "Solicitação de Orçamento";
      t.font = { bold: true, size: 14 };
      t.alignment = { horizontal: "center", vertical: "middle" };
      ["B2", "C2", "D2", "E2", "F2", "G2", "H2", "B3", "H3", "B4", "C4", "D4", "E4", "F4", "G4", "H4"].forEach((a) => { ws.getCell(a).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00E80F" } }; });
      const img = wb.addImage({ base64: LOGO_COTACAO, extension: "jpeg" });
      ws.addImage(img, { tl: { col: 7.35, row: 1.08 }, ext: { width: 58, height: 58 } });

      // dados do pedido (esquerda, valores na coluna C) e Dados de Faturamento / Entrega (direita)
      const esq = [["Data: ", new Date()], ["Solicitante: ", nome || usuario || ""], ["Fornecedor:", cfg.fornecedor], ["Prazo de Entrega: ", cfg.prazoEntrega],
        ["Forma de Pagamento: ", cfg.formaPgto], ["Prazo de Pagamento: ", cfg.prazoPgto], ["Qtde Parcelas: ", cfg.parcelas === "" ? "" : Number(cfg.parcelas) || cfg.parcelas]];
      esq.forEach(([rot, v], i) => {
        const l = ws.getCell(`B${6 + i}`); l.value = rot; l.font = { bold: true };
        const c = ws.getCell(`C${6 + i}`); c.value = v; c.alignment = { horizontal: "left", indent: 1 };
        if (v instanceof Date) c.numFmt = "dd/mm/yyyy hh:mm";
      });
      const dirD = ["Dados de Faturamento ", `RAZÃO SOCIAL: ${EMPRESA_COTACAO.razao}`, `CNPJ: ${EMPRESA_COTACAO.cnpj}`, `IE: ${EMPRESA_COTACAO.ie}`, EMPRESA_COTACAO.endereco];
      dirD.forEach((txt, i) => { const c = ws.getCell(`D${6 + i}`); c.value = txt; c.alignment = { horizontal: "right" }; if (i === 0) c.font = { bold: true }; });
      const em = ws.getCell("D11"); em.value = { text: EMPRESA_COTACAO.email, hyperlink: `mailto:${EMPRESA_COTACAO.email}` }; em.font = { underline: true, color: { argb: "FF0563C1" } }; em.alignment = { horizontal: "right" };
      const entrega = ["Dados de Entrega", ...EMPRESA_COTACAO.entrega];
      entrega.forEach((txt, i) => { const c = ws.getCell(`F${6 + i}`); c.value = txt; c.alignment = { horizontal: "right" }; if (i === 0) c.font = { bold: true }; });
      for (let r = 6; r <= 12; r++) {
        for (let col = 2; col <= 8; col++) {
          const c = ws.getCell(r, col);
          c.border = { top: r === 6 ? fino : undefined, bottom: r === 12 ? fino : undefined, left: col === 2 ? fino : undefined, right: col === 8 ? fino : undefined };
        }
      }

      // faixa preta "Dados da solicitação"
      ws.mergeCells("B14:H14");
      const f = ws.getCell("B14");
      f.value = "Dados da solicitação";
      f.font = { bold: true, color: { argb: "FFFFFFFF" } };
      f.alignment = { horizontal: "center", vertical: "middle" };
      f.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };

      // tabela
      const cab = ["Código Interno", "Código Fornecedor", "Descrição", "Qtde de Compra", "Medida", "Custo Unitário", "Custo Total"];
      cab.forEach((h, i) => {
        const c = ws.getCell(16, 2 + i); c.value = h; c.font = { bold: true, size: 10 };
        c.alignment = { horizontal: i === 2 ? "left" : "center", vertical: "middle" };
        c.border = { top: fino, bottom: fino, left: fino, right: fino };
      });
      const ini = 17;
      const linhasTotal = lista.length + 3;   // algumas linhas em branco no fim, como no modelo
      for (let i = 0; i < linhasTotal; i++) {
        const r = ini + i; const c = lista[i];
        const vals = c ? [String(c.mtr_id || "").startsWith("MANUAL") ? c.mtr_id : `#MTR${c.mtr_id}`, "", c.nome, Number(c.qtd_com_10) || Number(c.qtd_necessaria) || 0, c.unidade || "Un", "", null] : ["", "", "", "", "", "", null];
        vals.forEach((v, k) => {
          const cell = ws.getCell(r, 2 + k);
          if (k === 6) cell.value = { formula: `G${r}*E${r}` }; else if (v !== "") cell.value = v;
          cell.border = { top: fino, bottom: fino, left: fino, right: fino };
          cell.alignment = { horizontal: k === 5 || k === 6 ? "right" : "center", vertical: "middle", wrapText: k === 2 };
        });
        const q = ws.getCell(r, 5); if (c) { q.numFmt = Number.isInteger(Number(q.value)) ? "#,##0" : "#,##0.00"; } q.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF92D050" } };
        ws.getCell(r, 7).numFmt = MOEDA; ws.getCell(r, 8).numFmt = MOEDA;
      }
      const ultima = ini + linhasTotal - 1;
      const rf = ultima + 1, rt = ultima + 2;
      [[rf, "Frete"], [rt, "Total Geral"]].forEach(([r, rot]) => {
        const g = ws.getCell(r, 7); g.value = rot; g.alignment = { horizontal: "right" }; g.border = { top: fino, bottom: fino, left: fino, right: fino };
        const h = ws.getCell(r, 8); h.numFmt = MOEDA; h.border = { top: fino, bottom: fino, left: fino, right: fino };
      });
      ws.getCell(rt, 8).value = { formula: `SUM(H${ini}:H${ultima})+H${rf}` };

      const buffer = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `Orcamento_${(grupo || cfg.fornecedor || "Geral").toString().replace(/[^A-Za-z0-9À-ú]+/g, "_")}_${new Date().toLocaleDateString("pt-BR").replace(/\//g, "-")}.xlsx`);
      return true;
    } catch (e) { console.error(e); alert("Erro ao gerar a planilha: " + e.message); return false; }
  }

  function copiarLink() {
    const url = `${window.location.origin}/compras-vila-madalena`;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => alert("Link copiado:\n" + url), () => window.prompt("Copie o link:", url));
    else window.prompt("Copie o link:", url);
  }

  async function adicionarItem(base) {
    const nomeItem = window.prompt("Nome do novo item desta solicitação (" + base.protocolo + "):");
    if (!nomeItem || !nomeItem.trim()) return;
    const irmaos = cards.filter((c) => c.protocolo === base.protocolo).length;
    const { data, error } = await supabase.from("compras_cards").insert({
      quadro: "vila_madalena", ppi_nome: "Formulário", mtr_id: `FORM-${base.protocolo}-${irmaos + 1}`, nome: nomeItem.trim(), grupo: base.grupo,
      especificacao: base.especificacao, unidade: "Un", qtd_necessaria: 0, qtd_com_10: 0, data_necessaria: base.data_necessaria,
      link: base.link, cotacoes: [COTACAO_VAZIA(), COTACAO_VAZIA(), COTACAO_VAZIA()], status: (fases[0] || {}).id || "cotar",
      criado_por: usuario, origem: "formulario", protocolo: base.protocolo, solicitante_nome: base.solicitante_nome,
      solicitante_email: base.solicitante_email, area: base.area, gestor_email: base.gestor_email, categoria: base.categoria,
      finalidade: base.finalidade, prazo_ideal: base.prazo_ideal, pedido_original: base.pedido_original, anexos: base.anexos || [],
      responsavel_email: base.responsavel_email, responsavel_nome: base.responsavel_nome,
    }).select().single();
    if (error) { alert(error.message); return; }
    setCards((l) => [...l, data]);
    setAberto(data.id);
  }

  async function mover(card, status) {
    if (card.status === status) return;
    const alvo = fases.find((f) => f.id === status) || {};
    if (alvo.libera_aprovacao && !card.aprovado_em) {
      if (!podeAprovar) { alert("Só o gestor pode aprovar a compra."); return; }
      if (!window.confirm(`Aprovar a compra de "${card.nome_fantasia || card.nome}"?`)) return;
      try { await salvarCampos(card.id, { status, aprovado_por: nome || usuario, aprovado_em: new Date().toISOString() }); } catch (e) { alert(e.message); }
      return;
    }
    if (alvo.exige_aprovacao && !card.aprovado_em) { alert("A compra precisa da aprovação do gestor antes de ir para esta coluna."); return; }
    try {
      let extra = {};
      if (!alvo.exige_aprovacao && !ehCancelada(alvo) && card.aprovado_em) {
        if (!podeAprovar) { alert("Esta compra já foi aprovada. Só o gestor pode voltá-la para antes da aprovação."); return; }
        extra = { aprovado_por: null, aprovado_em: null, valor_aprovado: null, valor_unit_aprovado: null, qtd_aprovada: null, frete_aprovado: null };
      }
      if (ehCancelada(alvo) && !window.confirm(`Cancelar "${card.nome_fantasia || card.nome}"? Ele sai do dashboard e fica só como histórico.`)) return;
      await salvarCampos(card.id, { status, ...extra });
    } catch (e) { alert(e.message); }
  }


  return (
    <div style={{ fontFamily: font, background: "#f4f5f7", minHeight: "100vh", padding: "20px clamp(12px,2vw,28px)" }}>
      {!semVoltar && <button onClick={onVoltar} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font, padding: 0 }}>← Voltar ao Dashboard</button>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, margin: "8px 0 16px" }}>
        <div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "#111" }}>{vm ? "Compras Vila Madalena" : "Compras Produção"}</div>
          <div style={{ fontSize: 12, color: "#777" }}>{cards.length} card(s) · arraste para mudar de coluna · clique para abrir</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar insumo ou código…"
            style={{ padding: "7px 12px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font, width: 220 }} />
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)} style={{ padding: "7px 10px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font }}>
            <option value="">Todos os grupos</option>
            {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <select value={respFiltro} onChange={(e) => setRespFiltro(e.target.value)} style={{ padding: "7px 10px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font }}>
            <option value="">Todos os responsáveis</option>
            <option value="__eu">Meus cards</option>
            <option value="__sem">Sem responsável</option>
            {responsaveis.map((r) => <option key={r.email} value={r.email}>{r.nome}</option>)}
          </select>
          <button onClick={() => setNovo(true)} style={{ ...btn, background: "#39DF18", color: "#000" }}>＋ Novo card</button>
          {isAdmin && <button onClick={() => setEditandoFases(true)} style={{ ...btn, background: "#fff", border: "1px solid #ccc", color: "#333" }}>⚙ Fases</button>}
          {vm && <button onClick={copiarLink} title="Link do formulário público de solicitação" style={{ ...btn, background: "#fff", border: "1px solid #ccc", color: "#333" }}>🔗 Link do formulário</button>}
          {!vm && <button onClick={() => setCotacaoCfg(true)} title="Excel para enviar ao fornecedor: itens do filtro atual, quantidade já com os 10%" style={{ ...btn, background: "#FFA300", color: "#000" }}>📄 Planilha de cotação</button>}
          {!vm && podeAprovar && <button onClick={() => setEncerrando(true)} title="Arquiva os cards finalizados e o dashboard deste ciclo e começa um quadro novo" style={{ ...btn, background: "#fff", border: "1px solid #c62828", color: "#c62828" }}>⏹ Encerrar ciclo</button>}
          {!vm && <button onClick={() => setImportando(true)} style={{ ...btn, background: "#111", color: "#39DF18" }}>⬆ Importar PPI</button>}
          <button onClick={carregar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", color: "#333" }}>↻</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 14, borderBottom: "2px solid #ddd" }}>
        {[["quadro", "Quadro"], ...(vm ? [["solicitacoes", "Solicitações"], ["estoque", "Estoque"]] : []), ["dashboard", "Dashboard"], ["historico", vm ? "Histórico mensal" : "Histórico de ciclos"], ...(vm ? [] : [["arquivos", "Arquivos do PPI"]])].map(([id, rot]) => (
          <button key={id} onClick={() => setAba(id)}
            style={{ background: aba === id ? "#111" : "transparent", color: aba === id ? "#39DF18" : "#555", border: "none", borderRadius: "6px 6px 0 0", padding: "8px 18px", fontWeight: 800, fontSize: 13, fontFamily: font, cursor: "pointer" }}>{rot}</button>
        ))}
      </div>

      {erro && <div style={{ color: "#c00", marginBottom: 12 }}>{erro}</div>}
      {aba === "arquivos" ? <ArquivosPPI /> : aba === "historico" ? <HistoricoCompras quadro={quadro} versao={versaoHist} /> : carregando ? <div style={{ color: "#888", padding: 30 }}>Carregando…</div> : aba === "estoque" && vm ? (
        <Estoque cards={cards} fases={fases} onAbrirCard={(id) => { setAberto(id); }} />
      ) : aba === "solicitacoes" ? (
        <Solicitacoes cards={cards} fases={fases} onAbrir={setAberto} onAdicionar={adicionarItem} />
      ) : aba === "dashboard" ? (
        <>
          {vm && <div style={{ background: "#fff", borderLeft: "4px solid #39DF18", borderRadius: 6, padding: "8px 14px", marginBottom: 12, fontSize: 12, color: "#555" }}>Dashboard de <b>{mesAtualRotulo()}</b>: cards criados no mês + os de meses anteriores ainda abertos. Ele é encerrado e guardado no histórico mensal no último dia do mês.</div>}
          {!vm && <div style={{ background: "#fff", borderLeft: "4px solid #39DF18", borderRadius: 6, padding: "8px 14px", marginBottom: 12, fontSize: 12, color: "#555" }}>Dashboard do <b>ciclo atual</b>. Ao encerrar o ciclo, ele vai para o histórico e este quadro recomeça.</div>}
          <DashboardCompras cards={vm ? cards.filter((c) => noMesAtual(c, fases)) : cards} fases={fases} movimentos={movimentos} onAbrir={setAberto} />
        </>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${fases.length}, minmax(230px, 1fr))`, gap: 12, overflowX: "auto", alignItems: "start" }}>
          {fases.map((col) => {
            const lista = filtrados.filter((c) => c.status === col.id);
            return (
              <div key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { const c = cards.find((x) => x.id === arrastando); setArrastando(null); if (c) mover(c, col.id); }}
                style={{ background: "#ebecf0", borderRadius: 8, padding: 8, minHeight: 200, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 6px 10px", fontSize: 12, fontWeight: 800, color: "#333", textTransform: "uppercase", letterSpacing: ".04em" }}>
                  <span style={{ width: 10, height: 10, borderRadius: 10, background: col.cor }} />
                  {col.label}
                  <span style={{ marginLeft: "auto", background: "#fff", borderRadius: 10, padding: "1px 8px", fontSize: 11 }}>{lista.length}</span>
                </div>
                {lista.map((c) => <CardResumo key={c.id} c={c} fases={fases} onAbrir={() => setAberto(c.id)} onArrastar={() => setArrastando(c.id)} />)}
              </div>
            );
          })}
        </div>
      )}

      {aberto && cards.find((c) => c.id === aberto) && (
        <CardDetalhe card={cards.find((c) => c.id === aberto)} fases={fases} responsaveis={responsaveis} podeAprovar={podeAprovar} nome={nome || usuario}
          onFechar={() => setAberto(null)} onSalvar={salvarCampos} onMover={mover} />
      )}
      {novo && <NovoCard quadro={quadro} fases={fases} grupos={grupos} usuario={usuario} nome={nome} onFechar={() => setNovo(false)}
        onCriado={(c) => { setCards((l) => [...l, c]); setNovo(false); setAba("quadro"); setAberto(c.id); }} />}
      {cotacaoCfg && <ConfigCotacao qtd={filtrados.filter((c) => !fasesFim(fases).has(c.status)).length} grupo={grupo} onFechar={() => setCotacaoCfg(false)} onGerar={async (cfg) => { const ok = await gerarPlanilhaCotacao(cfg); if (ok) setCotacaoCfg(false); }} />}
      {encerrando && <EncerrarCiclo cards={cards} fases={fases} onFechar={() => setEncerrando(false)} onOk={() => { setEncerrando(false); setVersaoHist((v) => v + 1); setAba("historico"); carregar(); carregarMovs(); }} />}
      {editandoFases && <EditarFases quadro={quadro} fases={fases} cards={cards} onFechar={() => setEditandoFases(false)} onSalvo={() => { setEditandoFases(false); carregar(); }} />}
      {importando && (
        <ImportarPPI fases={fases} usuario={usuario} nome={nome} onFechar={() => setImportando(false)} onConcluir={() => { setImportando(false); carregar(); }} />
      )}
    </div>
  );
}

function CardResumo({ c, fases, onAbrir, onArrastar }) {
  const final = fasesFim(fases).has(c.status);
  const { melhor } = analisarCotacoes(c.cotacoes);
  const forn = melhor ? (c.cotacoes[melhor.i].fornecedor || `Cotação ${melhor.i + 1}`) : null;
  return (
    <div draggable onDragStart={onArrastar} onClick={onAbrir}
      style={{ background: "#fff", borderRadius: 6, padding: "10px 12px", marginBottom: 8, boxShadow: "0 1px 2px rgba(0,0,0,.15)", cursor: "pointer", fontSize: 12, overflow: "hidden", overflowWrap: "anywhere", minWidth: 0 }}>
      <div style={{ fontSize: 10, color: "#999", marginBottom: 2 }}>{c.grupo || "—"} · {refCard(c)}</div>
      <div title={c.nome} style={{ fontWeight: 700, color: "#111", fontSize: 13, lineHeight: 1.25, marginBottom: 4, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{c.nome_fantasia || c.nome}</div>
      {(c.projetos || []).length > 0 && (
        <div style={{ display: "flex", gap: 3, flexWrap: "wrap", marginBottom: 6 }}>
          {c.projetos.slice(0, 4).map((p) => (
            <span key={p.titulo} title={p.titulo} style={{ background: "#E8F1FB", color: "#0B6BCB", borderRadius: 3, padding: "0 5px", fontSize: 9, fontWeight: 800, lineHeight: "15px", maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.titulo}</span>
          ))}
          {c.projetos.length > 4 && <span style={{ background: "#eee", color: "#666", borderRadius: 3, padding: "0 5px", fontSize: 9, fontWeight: 800, lineHeight: "15px" }}>+{c.projetos.length - 4}</span>}
        </div>
      )}
      <div style={{ color: "#444" }}>Comprar: <b>{numFmt(c.qtd_com_10)} {c.unidade}</b> <span style={{ color: "#999" }}>(+10%)</span></div>
      <div style={{ color: "#444" }}>Necessário até: <b>{dataBR(c.data_necessaria)}</b></div>
      <div style={{ marginTop: 6, paddingTop: 5, borderTop: "1px dashed #e5e5e5", fontSize: 11, color: "#777" }}>
        Aberto há <b>{rotuloDias(dias(c.criado_em))}</b>
        {!final && <> · nesta fase há <b style={{ color: corParado(dias(c.fase_desde)) }}>{rotuloDias(dias(c.fase_desde))}</b></>}
      </div>
      {melhor && <div style={{ marginTop: 6, background: "#e8f9e3", color: "#1a8a00", borderRadius: 4, padding: "3px 6px", fontWeight: 700 }}>Melhor: {brl(melhor.geral)} · {forn}</div>}
      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
        {c.aprovado_em && <span style={{ background: "#111", color: "#39DF18", borderRadius: 3, padding: "1px 6px", fontSize: 10, fontWeight: 800 }}>✔ APROVADO</span>}
        {c.responsavel_email && <span style={{ marginLeft: "auto" }}><Avatar nome={c.responsavel_nome} email={c.responsavel_email} /></span>}
      </div>
    </div>
  );
}

function Campo({ rotulo, children, largura }) {
  return (
    <label style={{ display: "block", flex: largura, minWidth: 0 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", marginBottom: 3 }}>{rotulo}</div>
      {children}
    </label>
  );
}
const inp = { width: "100%", boxSizing: "border-box", padding: "7px 9px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font };

function CardDetalhe({ card, fases, responsaveis, podeAprovar, nome, onFechar, onSalvar, onMover }) {
  const final = fasesFim(fases).has(card.status);
  const faseAprova = (fases.find((x) => x.libera_aprovacao) || fases.find((x) => x.exige_aprovacao) || {}).id;
  const faseEspera = (fases.find((x) => x.espera_aprovacao) || fases[0] || {}).id;
  const [f, setF] = useState(() => ({
    nome_fantasia: card.nome_fantasia || "",
    especificacao: card.especificacao || "",
    qtd_necessaria: card.qtd_necessaria ?? 0,
    unidade: card.unidade || "",
    data_necessaria: card.data_necessaria || "",
    link: card.link || "",
    ultimo_valor: card.ultimo_valor ?? "",
    comparativo: card.comparativo || "",
    vu_aprov: card.valor_unit_aprovado ?? "",
    qtd_aprov: card.qtd_aprovada ?? "",
    frete_aprov: card.frete_aprovado ?? "",
    status: card.status,
    cotacoes: (card.cotacoes && card.cotacoes.length ? card.cotacoes : [COTACAO_VAZIA(), COTACAO_VAZIA(), COTACAO_VAZIA()]),
  }));
  const [salvando, setSalvando] = useState(false);
  const [movs, setMovs] = useState([]);
  const [alts, setAlts] = useState([]);
  useEffect(() => {
    let vivo = true;
    supabase.from("compras_movimentos").select("*").eq("card_id", card.id).order("em", { ascending: true })
      .then(({ data }) => { if (vivo) setMovs(data || []); });
    return () => { vivo = false; };
  }, [card.id, card.status]);
  useEffect(() => {
    let vivo = true;
    supabase.from("compras_alteracoes").select("*").eq("card_id", card.id).order("em", { ascending: true })
      .then(({ data }) => { if (vivo) setAlts(data || []); });
    return () => { vivo = false; };
  }, [card.id, card.qtd_necessaria, card.valor_aprovado]);
  const quem = (email) => (email ? ((responsaveis || []).find((r) => r.email === email) || {}).nome || email : "");
  const historico = [
    ...movs.map((m) => ({ id: "m" + m.id, em: m.em, txt: <>{m.de ? `${nomeFase(m.de, fases)} → ` : "criado em "}<b>{nomeFase(m.para, fases)}</b></>, por: m.por })),
    ...alts.map((a) => ({ id: "a" + a.id, em: a.em, txt: a.campo === "valor_aprovado"
      ? <>Valor aprovado: <b>{a.de ? brl(a.de) : "—"}</b> → <b>{a.para ? brl(a.para) : "—"}</b></>
      : <>Qtd necessária: <b>{numFmt(a.de)}</b> → <b>{numFmt(a.para)}</b></>, por: a.por })),
  ].sort((x, y) => new Date(x.em) - new Date(y.em));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setCot = (i, k, v) => setF((x) => ({ ...x, cotacoes: x.cotacoes.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const qNec = parseFloat(f.qtd_necessaria) || 0;
  const q10 = qtdCom10(qNec, f.unidade);
  const { linhas, melhor } = analisarCotacoes(f.cotacoes);
  const ultimo = parseFloat(f.ultimo_valor);
  // saldo após a compra = necessidade − quantidade comprada (quantidade cotada real da melhor cotação)
  const vuA = parseFloat(f.vu_aprov) || 0, qtdA = parseFloat(f.qtd_aprov) || 0, freteA = parseFloat(f.frete_aprov) || 0;
  const totalAprov = vuA > 0 && qtdA > 0 ? Math.round((vuA * qtdA + freteA) * 100) / 100
    : (card.valor_aprovado !== null && card.valor_aprovado !== undefined && !card.valor_unit_aprovado ? Number(card.valor_aprovado) : null);
  const camposAprov = () => ({
    valor_aprovado: totalAprov, valor_unit_aprovado: vuA > 0 ? vuA : null, qtd_aprovada: qtdA > 0 ? qtdA : null, frete_aprovado: freteA > 0 ? freteA : null,
  });
  const usarMelhor = () => {
    if (!melhor) return;
    const c = f.cotacoes[melhor.i];
    setF((x) => ({ ...x, vu_aprov: parseFloat(c.valor_unit) || "", qtd_aprov: parseFloat(c.qtd) || "", frete_aprov: parseFloat(c.frete) || "" }));
  };
  const qComprada = melhor ? (parseFloat(f.cotacoes[melhor.i].qtd) || 0) : 0;
  const saldoApos = Math.round((qNec - qComprada) * 100) / 100;

  // Campos que o botão Salvar e o salvamento automático gravam (o valor aprovado só vai se a pessoa for gestor)
  const camposParaSalvar = () => ({
    nome_fantasia: f.nome_fantasia.trim() || null, especificacao: f.especificacao, qtd_necessaria: qNec, qtd_com_10: q10, unidade: f.unidade,
    data_necessaria: f.data_necessaria || null, link: f.link, ultimo_valor: f.ultimo_valor === "" ? null : parseFloat(f.ultimo_valor),
    comparativo: f.comparativo, cotacoes: f.cotacoes,
    ...(podeAprovar ? camposAprov() : {}),
  });
  const payloadAtual = camposParaSalvar();
  const jsonAtual = JSON.stringify(payloadAtual);
  const salvoRef = useRef(null);          // último conteúdo gravado
  const payloadRef = useRef(payloadAtual);
  const jsonRef = useRef(jsonAtual);
  const onSalvarRef = useRef(onSalvar);
  const semFlushRef = useRef(false);
  payloadRef.current = payloadAtual; jsonRef.current = jsonAtual; onSalvarRef.current = onSalvar;
  const [auto, setAuto] = useState({ estado: "", em: null, msg: "" });

  // salvamento automático: 2 s depois da última digitação
  useEffect(() => {
    if (salvoRef.current === null) { salvoRef.current = jsonAtual; return undefined; }
    if (jsonAtual === salvoRef.current) return undefined;
    const t = setTimeout(async () => {
      const enviado = jsonRef.current;
      setAuto({ estado: "salvando", em: null, msg: "" });
      try {
        await onSalvarRef.current(card.id, payloadRef.current);
        salvoRef.current = enviado;
        setAuto({ estado: "salvo", em: new Date(), msg: "" });
      } catch (e) { setAuto({ estado: "erro", em: null, msg: e.message }); }
    }, 2000);
    return () => clearTimeout(t);
  }, [jsonAtual, card.id]);
  // ao fechar com alteração ainda não gravada, grava antes de sair
  useEffect(() => () => {
    if (!semFlushRef.current && salvoRef.current !== null && jsonRef.current !== salvoRef.current) {
      onSalvarRef.current(card.id, payloadRef.current).catch(() => {});
    }
  }, [card.id]);

  async function salvar() {
    setSalvando(true);
    try {
      await onSalvar(card.id, payloadAtual);
      salvoRef.current = jsonAtual;
      onFechar();
    } catch (e) { alert("Não salvou: " + e.message); }
    setSalvando(false);
  }
  async function aprovar() {
    semFlushRef.current = true;
    try {
      await onSalvar(card.id, { cotacoes: f.cotacoes, comparativo: f.comparativo, ...(totalAprov !== null || !melhor ? camposAprov() : { valor_aprovado: Math.round(melhor.geral * 100) / 100, valor_unit_aprovado: parseFloat(f.cotacoes[melhor.i].valor_unit) || null, qtd_aprovada: parseFloat(f.cotacoes[melhor.i].qtd) || null, frete_aprovado: parseFloat(f.cotacoes[melhor.i].frete) || null }), status: faseAprova, aprovado_por: nome, aprovado_em: new Date().toISOString() });
      onFechar();
    } catch (e) { alert(e.message); }
  }
  async function tirarAprovacao() {
    if (!window.confirm("Retirar a aprovação e voltar o card para a fase de espera da aprovação?")) return;
    semFlushRef.current = true;
    try { await onSalvar(card.id, { status: faseEspera, aprovado_por: null, aprovado_em: null, valor_aprovado: null, valor_unit_aprovado: null, qtd_aprovada: null, frete_aprovado: null }); onFechar(); } catch (e) { alert(e.message); }
  }

  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 980, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "14px 22px", display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 10, color: "#aaa" }}>{card.grupo || "—"} · {refCard(card)} · {card.ppi_nome}</div>
            <div style={{ fontSize: 18, fontWeight: 800, overflowWrap: "anywhere" }}>{card.nome_fantasia || card.nome}</div>
            {card.nome_fantasia && <div style={{ fontSize: 11, color: "#aaa", overflowWrap: "anywhere" }}>Nome no sistema: {card.nome}</div>}
            {card.origem === "formulario" && (
              <div style={{ fontSize: 11, color: "#39DF18", marginTop: 4, overflowWrap: "anywhere" }}>
                Solicitado por {card.solicitante_nome} ({card.solicitante_email}) · {card.area} · {card.categoria} · {card.finalidade} · gestor: {card.gestor_email}
                {card.prazo_ideal && <> · prazo ideal: {new Date(card.prazo_ideal).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</>}
              </div>
            )}
            <div style={{ fontSize: 12, color: "#ccc", marginTop: 4 }}>
              Aberto há <b style={{ color: "#fff" }}>{rotuloDias(dias(card.criado_em))}</b> (desde {new Date(card.criado_em).toLocaleDateString("pt-BR")})
              {!final && <> · na fase <b style={{ color: "#fff" }}>{nomeFase(card.status, fases)}</b> há <b style={{ color: dias(card.fase_desde) >= 7 ? "#FFA300" : "#39DF18" }}>{rotuloDias(dias(card.fase_desde))}</b></>}
            </div>
          </div>
          <button onClick={onFechar} style={{ background: "none", border: "none", color: "#fff", fontSize: 22, cursor: "pointer" }}>×</button>
        </div>

        <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 18 }}>
          <Campo rotulo="Responsável">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {card.responsavel_email ? <Avatar nome={card.responsavel_nome} email={card.responsavel_email} tam={30} /> : <span style={{ width: 30, height: 30, borderRadius: "50%", border: "2px dashed #bbb", display: "inline-block" }} />}
              <select value={card.responsavel_email || ""} style={{ ...inp, maxWidth: 340 }}
                onChange={async (e) => {
                  const r = responsaveis.find((x) => x.email === e.target.value);
                  try { await onSalvar(card.id, { responsavel_email: r ? r.email : null, responsavel_nome: r ? r.nome : null }); } catch (er) { alert(er.message); }
                }}>
                <option value="">Sem responsável</option>
                {card.responsavel_email && !responsaveis.some((x) => x.email === card.responsavel_email) && <option value={card.responsavel_email}>{card.responsavel_nome || card.responsavel_email}</option>}
                {responsaveis.map((r) => <option key={r.email} value={r.email}>{r.nome}</option>)}
              </select>
            </div>
          </Campo>
          <Campo rotulo="Nome fantasia (nome curto que aparece no card)">
            <input value={f.nome_fantasia} onChange={(e) => set("nome_fantasia", e.target.value)} maxLength={60} style={inp}
              placeholder={card.nome.length > 40 ? card.nome.slice(0, 40) + "…" : card.nome} />
          </Campo>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Campo rotulo="Especificação / descrição" largura="2 1 360px">
              <textarea value={f.especificacao} onChange={(e) => set("especificacao", e.target.value)} rows={2} style={{ ...inp, resize: "vertical" }} />
            </Campo>
            <Campo rotulo="Link / referência" largura="1 1 260px">
              <input value={f.link} onChange={(e) => set("link", e.target.value)} style={inp} />
              {f.link && <a href={f.link} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: "#0B6BCB" }}>abrir ↗</a>}
            </Campo>
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Campo rotulo="Qtd necessária" largura="1 1 130px"><input type="number" value={f.qtd_necessaria} onChange={(e) => set("qtd_necessaria", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Qtd com 10%" largura="1 1 130px"><div style={{ ...inp, background: "#f3fbf1", fontWeight: 800, color: "#1a8a00" }}>{numFmt(q10)}</div></Campo>
            <Campo rotulo="Unidade de medida" largura="1 1 110px"><input value={f.unidade} onChange={(e) => set("unidade", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Data necessária" largura="1 1 150px"><input type="date" value={f.data_necessaria} onChange={(e) => set("data_necessaria", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Valor da última compra (unit.)" largura="1 1 170px"><MoedaInput value={f.ultimo_valor} onChange={(v) => set("ultimo_valor", v)} style={inp} /></Campo>
          </div>

          <div style={{ background: "#f7f7f7", borderRadius: 6, padding: "10px 14px", fontSize: 12, color: "#555", display: "flex", gap: 18, flexWrap: "wrap" }}>
            <span>Demanda do PPI: <b>{numFmt(card.demanda_ppi)} {card.unidade}</b></span>
            <span>Estoque: <b>{numFmt(card.estoque)}</b></span>
            <span>Qtd comprada (melhor cotação): <b>{numFmt(qComprada)} {f.unidade}</b></span>
            <span>Saldo após a compra: <b style={{ color: saldoApos === 0 ? "#1a8a00" : saldoApos > 0 ? "#c00" : "#b36f00" }}>{numFmt(saldoApos)}</b>
              <span style={{ color: "#999" }}> {saldoApos === 0 ? "(atende)" : saldoApos > 0 ? "(ainda falta)" : "(sobra)"}</span></span>
            {card.linhas && <span>Linhas: <b>{card.linhas}</b></span>}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "#111", marginBottom: 6 }}>Projetos que este insumo atende (pelo PPI)</div>
            {(card.projetos || []).length > 0 ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {card.projetos.map((p) => (
                  <span key={p.titulo} title={p.prj && p.prj.length ? `#PRJ${p.prj.join(", #PRJ")}` : ""} style={{ background: "#E8F1FB", color: "#0B6BCB", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 800 }}>
                    {p.titulo} <span style={{ fontWeight: 600, color: "#5a8fd0" }}>· {numFmt(p.qtd)} turma(s)</span>
                  </span>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "#888" }}>O arquivo do PPI não liga este insumo a um projeto pelo nome. Linhas de uso: {card.linhas || "—"}. Veja o detalhe do insumo no sistema de compras.</div>
            )}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "#111", marginBottom: 6 }}>Quadro comparativo de cotações</div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 760 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5" }}>
                    {["#", "Fornecedor / site", "Valor unit.", "Qtd cotada real", "Valor total", "Frete", "Prazo de entrega", "Total + frete"].map((h) => (
                      <th key={h} style={{ padding: "6px 8px", textAlign: "left", fontSize: 10, color: "#888", textTransform: "uppercase" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {f.cotacoes.map((c, i) => {
                    const l = linhas[i];
                    const eMelhor = melhor && melhor.i === i;
                    return (
                      <tr key={i} style={{ background: eMelhor ? "#e8f9e3" : "#fff", borderTop: "1px solid #eee" }}>
                        <td style={{ padding: 6, fontWeight: 800 }}>{i + 1}</td>
                        <td style={{ padding: 6, minWidth: 200 }}>
                          <input value={c.fornecedor} onChange={(e) => setCot(i, "fornecedor", e.target.value)} placeholder="Fornecedor" style={{ ...inp, marginBottom: 4 }} />
                          <input value={c.link} onChange={(e) => setCot(i, "link", e.target.value)} placeholder="Link do site (opcional)" style={{ ...inp, fontSize: 11 }} />
                        </td>
                        <td style={{ padding: 6, width: 100 }}><MoedaInput value={c.valor_unit} onChange={(v) => setCot(i, "valor_unit", v)} style={inp} /></td>
                        <td style={{ padding: 6, width: 100 }}><input type="number" value={c.qtd} placeholder={String(q10)} onChange={(e) => setCot(i, "qtd", e.target.value)} style={inp} /></td>
                        <td style={{ padding: 6, width: 100, fontWeight: 700 }}>{l && l.ok ? brl(l.total) : "—"}</td>
                        <td style={{ padding: 6, width: 90 }}><MoedaInput value={c.frete} onChange={(v) => setCot(i, "frete", v)} style={inp} /></td>
                        <td style={{ padding: 6, width: 120 }}><input value={c.prazo} onChange={(e) => setCot(i, "prazo", e.target.value)} placeholder="ex.: 5 dias" style={inp} /></td>
                        <td style={{ padding: 6, width: 110, fontWeight: 800, color: eMelhor ? "#1a8a00" : "#111" }}>{l && l.ok ? brl(l.geral) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button onClick={() => set("cotacoes", [...f.cotacoes, COTACAO_VAZIA()])}
              style={{ marginTop: 6, background: "none", border: "1px dashed #aaa", borderRadius: 4, padding: "4px 12px", fontSize: 12, cursor: "pointer", fontFamily: font }}>＋ adicionar cotação</button>
          </div>

          <div style={{ background: melhor ? "#e8f9e3" : "#f7f7f7", borderRadius: 8, padding: "12px 16px" }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: "#555", textTransform: "uppercase", marginBottom: 4 }}>Melhor valor</div>
            {melhor ? (() => {
              const c = f.cotacoes[melhor.i];
              const vu = parseFloat(c.valor_unit);
              const dif = ultimo > 0 ? ((vu - ultimo) / ultimo) * 100 : null;
              return (
                <div style={{ fontSize: 14, color: "#111" }}>
                  <b>{c.fornecedor || `Cotação ${melhor.i + 1}`}</b> — total com frete <b>{brl(melhor.geral)}</b> ({brl(vu)} por {f.unidade || "unid."}{c.prazo ? ` · prazo ${c.prazo}` : ""})
                  {dif !== null && <span style={{ marginLeft: 8, fontWeight: 700, color: dif > 0 ? "#c00" : "#1a8a00" }}>{dif > 0 ? "▲" : "▼"} {Math.abs(dif).toFixed(1).replace(".", ",")}% em relação à última compra</span>}
                </div>
              );
            })() : <div style={{ fontSize: 13, color: "#888" }}>Preencha valor unitário e quantidade em pelo menos uma cotação.</div>}
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", marginBottom: 3 }}>Valor aprovado para compra{podeAprovar ? "" : " — definido pelo gestor"}</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", background: "#f7fbf6", border: "1px solid #dcefd8", borderRadius: 8, padding: 12 }}>
              <Campo rotulo="Valor unitário" largura="1 1 150px">
                <MoedaInput value={f.vu_aprov} onChange={(v) => podeAprovar && set("vu_aprov", v)} style={{ ...inp, background: podeAprovar ? "#fff" : "#f3f3f3" }} />
              </Campo>
              <Campo rotulo="Quantidade" largura="1 1 110px">
                <input type="number" value={f.qtd_aprov} disabled={!podeAprovar} onChange={(e) => set("qtd_aprov", e.target.value)} style={{ ...inp, background: podeAprovar ? "#fff" : "#f3f3f3" }} />
              </Campo>
              <Campo rotulo="Frete (se houver)" largura="1 1 140px">
                <MoedaInput value={f.frete_aprov} onChange={(v) => podeAprovar && set("frete_aprov", v)} style={{ ...inp, background: podeAprovar ? "#fff" : "#f3f3f3" }} />
              </Campo>
              <Campo rotulo="Valor total aprovado" largura="1 1 170px">
                <div style={{ ...inp, background: "#e8f9e3", fontWeight: 800, color: "#1a8a00", fontSize: 15 }}>{totalAprov === null ? "—" : brl(totalAprov)}</div>
              </Campo>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
              {podeAprovar && melhor && (
                <button onClick={usarMelhor} style={{ background: "none", border: "1px solid #bbb", borderRadius: 4, padding: "4px 10px", fontSize: 12, cursor: "pointer", fontFamily: font }}>
                  usar a melhor cotação ({f.cotacoes[melhor.i].fornecedor || `cotação ${melhor.i + 1}`})
                </button>
              )}
              <span style={{ fontSize: 11, color: "#888" }}>Total = valor unitário × quantidade + frete. Alimenta o "valor real de compra" do dashboard.</span>
            </div>
          </div>

          <Campo rotulo="Comparativo / melhor valor (justificativa)">
            <textarea value={f.comparativo} onChange={(e) => set("comparativo", e.target.value)} rows={3} style={{ ...inp, resize: "vertical" }} placeholder="Por que esta opção? Qualidade, prazo, risco…" />
          </Campo>

          {historico.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "#111", marginBottom: 6 }}>Histórico do card (fases e alterações)</div>
              <div style={{ fontSize: 12, color: "#555", display: "flex", flexDirection: "column", gap: 2 }}>
                {historico.map((h) => (
                  <div key={h.id}>{new Date(h.em).toLocaleString("pt-BR")} — {h.txt}{h.por ? ` · ${quem(h.por)}` : ""}</div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", borderTop: "1px solid #eee", paddingTop: 14 }}>
            <Campo rotulo="Status da compra" largura="0 1 240px">
              <select value={card.status} onChange={(e) => onMover(card, e.target.value).then(onFechar)} style={inp}>
                {fases.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </Campo>
            <div style={{ flex: "1 1 280px", fontSize: 13 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", marginBottom: 3 }}>Aprovação do gestor</div>
              {card.aprovado_em
                ? <div><b style={{ color: "#1a8a00" }}>✔ Aprovado</b> por {card.aprovado_por} em {new Date(card.aprovado_em).toLocaleString("pt-BR")}
                    {podeAprovar && <button onClick={tirarAprovacao} style={{ marginLeft: 10, background: "none", border: "1px solid #ccc", borderRadius: 4, fontSize: 11, cursor: "pointer", padding: "2px 8px" }}>retirar</button>}</div>
                : podeAprovar
                  ? <button onClick={aprovar} style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "8px 16px", fontWeight: 800, cursor: "pointer", fontFamily: font }}>✔ Aprovar e liberar a compra</button>
                  : <span style={{ color: "#888" }}>Aguardando o gestor. Só ele libera a compra.</span>}
            </div>
            <span style={{ fontSize: 11, color: auto.estado === "erro" ? "#c00" : "#888", marginLeft: "auto", marginRight: 4, paddingBottom: 10 }}>
              {auto.estado === "salvando" ? "Salvando automaticamente…" : auto.estado === "salvo" ? `✓ Salvo automaticamente às ${auto.em.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : auto.estado === "erro" ? `Não salvou automaticamente: ${auto.msg}` : "As alterações são salvas automaticamente"}
            </span>
            <button onClick={salvar} disabled={salvando} style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "9px 22px", fontWeight: 800, cursor: "pointer", fontFamily: font }}>
              {salvando ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImportarPPI({ fases, usuario, nome, onFechar, onConcluir }) {
  const [arquivo, setArquivo] = useState(null);
  const [ppi, setPpi] = useState(null);
  const [erro, setErro] = useState("");
  const [qtd, setQtd] = useState(5);
  const [todos, setTodos] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");

  async function lerArquivo(file) {
    setErro(""); setPpi(null); setMsg("");
    if (!file) return;
    setArquivo(file);
    try {
      const html = await file.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      setPpi(lerPPI(doc));
    } catch (e) { setErro(e.message); }
  }
  const vermelhos = ppi ? ppi.insumos.filter((i) => i.vermelho) : [];

  async function criar() {
    setOcupado(true); setMsg(""); setErro("");
    try {
      // não duplica: insumo que já tem card em andamento (qualquer PPI) ou card deste mesmo PPI
      const { data: ja, error: e1 } = await supabase.from("compras_cards").select("mtr_id, ppi_nome, status");
      if (e1) throw new Error(e1.message);
      const existentes = new Set((ja || []).filter((x) => !fasesFim(fases).has(x.status) || x.ppi_nome === ppi.titulo).map((x) => x.mtr_id));
      const novos = vermelhos.filter((i) => !existentes.has(i.mtr_id));
      const escolhidos = todos ? novos : novos.slice(0, Math.max(1, parseInt(qtd, 10) || 5));
      if (escolhidos.length === 0) { setMsg("Todos os insumos em vermelho deste arquivo já têm card em andamento."); setOcupado(false); return; }

      // guarda o arquivo e registra no histórico
      const seguro = (arquivo.name || "ppi.html").replace(/[^a-zA-Z0-9._-]/g, "_");
      const caminho = `${Date.now()}_${seguro}`;
      const up = await supabase.storage.from("compras-ppi").upload(caminho, arquivo, { contentType: "text/html" });
      if (up.error) throw new Error("Não consegui guardar o arquivo: " + up.error.message);
      const { data: reg, error: e2 } = await supabase.from("compras_ppi_uploads").insert({
        nome_arquivo: arquivo.name, ppi_nome: ppi.titulo, arquivo_path: caminho, enviado_por_email: usuario, enviado_por_nome: nome || usuario,
        total_projetos: ppi.projetos.length, total_insumos: ppi.insumos.length, total_vermelhos: vermelhos.length,
      }).select().single();
      if (e2) throw new Error(e2.message);
      const linhas = escolhidos.map((i) => {
        const nec = qtdNecessaria(i.saldo_pos);
        return {
          ppi_nome: ppi.titulo, mtr_id: i.mtr_id, nome: i.nome, grupo: i.grupo,
          especificacao: `Grupo: ${i.grupo}${i.linhas.length ? ` · Linhas: ${i.linhas.join(", ")}` : ""}`,
          linhas: i.linhas.join(", "), unidade: i.unidade, qtd_necessaria: nec, qtd_com_10: qtdCom10(nec, i.unidade),
          link: i.link || null, ultimo_valor: i.ultimo_valor || null, demanda_ppi: i.demanda_ppi,
          estoque: i.estoque, reserva: i.reserva, saldo_pos: i.saldo_pos,
          projetos: projetosDoInsumo(i.nome, ppi.projetos),
          cotacoes: [COTACAO_VAZIA(), COTACAO_VAZIA(), COTACAO_VAZIA()],
          criado_por: usuario, ppi_upload_id: reg.id, status: (fases[0] || {}).id || "cotar",
        };
      });
      const { error } = await supabase.from("compras_cards").insert(linhas);
      if (error) throw new Error(error.message);
      await supabase.from("compras_ppi_uploads").update({ cards_criados: linhas.length }).eq("id", reg.id);
      onConcluir();
    } catch (e) { setErro(e.message); }
    setOcupado(false);
  }

  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "center", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 560, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "14px 22px", fontWeight: 800 }}>Importar PPI</div>
        <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14, fontSize: 13 }}>
          <div>Escolha o arquivo do PPI (a página salva do sistema de compras, <b>.html</b>).</div>
          <input type="file" accept=".html,.htm,text/html" onChange={(e) => lerArquivo(e.target.files && e.target.files[0])} />
          {erro && <div style={{ color: "#c00" }}>{erro}</div>}
          {ppi && (
            <div style={{ background: "#f7f7f7", borderRadius: 6, padding: "10px 14px" }}>
              <div><b>PPI {ppi.titulo}</b></div>
              <div>{ppi.projetos.length} projetos · {ppi.insumos.length} insumos · <b style={{ color: "#c00" }}>{vermelhos.length} em vermelho</b> (precisam de compra)</div>
            </div>
          )}
          {ppi && vermelhos.length > 0 && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <label>Quantos cards abrir: <input type="number" min={1} value={qtd} disabled={todos} onChange={(e) => setQtd(e.target.value)} style={{ ...inp, width: 80, display: "inline-block" }} /></label>
              <label><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} /> abrir todos ({vermelhos.length})</label>
            </div>
          )}
          {msg && <div style={{ color: "#b36f00" }}>{msg}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button onClick={onFechar} style={{ background: "#eee", border: "none", borderRadius: 4, padding: "8px 16px", cursor: "pointer", fontFamily: font }}>Cancelar</button>
            <button onClick={criar} disabled={!ppi || vermelhos.length === 0 || ocupado}
              style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "8px 18px", fontWeight: 800, cursor: "pointer", fontFamily: font, opacity: !ppi || ocupado ? 0.5 : 1 }}>
              {ocupado ? "Criando…" : "Criar cards"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ArquivosPPI() {
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true;
    supabase.from("compras_ppi_uploads").select("*").order("enviado_em", { ascending: false }).then(({ data, error }) => {
      if (!vivo) return;
      if (error) setErro("Erro ao carregar: " + error.message);
      setLista(data || []); setCarregando(false);
    });
    return () => { vivo = false; };
  }, []);
  async function baixar(u) {
    const { data, error } = await supabase.storage.from("compras-ppi").createSignedUrl(u.arquivo_path, 600, { download: u.nome_arquivo });
    if (error) { alert("Não foi possível baixar: " + error.message); return; }
    window.open(data.signedUrl, "_blank");
  }
  const th = { padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" };
  const td = { padding: "8px 12px", fontSize: 13, borderTop: "1px solid #f0f0f0" };
  if (carregando) return <div style={{ color: "#888", padding: 30 }}>Carregando…</div>;
  return (
    <div style={{ background: "#fff", borderRadius: 8, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,.1)" }}>
      {erro && <div style={{ color: "#c00", padding: 12 }}>{erro}</div>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr style={{ background: "#fafafa" }}>
          {["Enviado em", "Quem enviou", "PPI", "Arquivo", "Projetos", "Insumos", "Em vermelho", "Cards criados", ""].map((h) => <th key={h} style={th}>{h}</th>)}
        </tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={9} style={{ ...td, textAlign: "center", color: "#aaa", padding: 30 }}>Nenhum arquivo enviado ainda. Use “Importar PPI”.</td></tr>}
          {lista.map((u) => (
            <tr key={u.id}>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{new Date(u.enviado_em).toLocaleString("pt-BR")}</td>
              <td style={td}>{u.enviado_por_nome || u.enviado_por_email}</td>
              <td style={td}>{u.ppi_nome}</td>
              <td style={td}>{u.nome_arquivo}</td>
              <td style={td}>{u.total_projetos}</td>
              <td style={td}>{u.total_insumos}</td>
              <td style={{ ...td, color: "#c00", fontWeight: 700 }}>{u.total_vermelhos}</td>
              <td style={{ ...td, fontWeight: 700 }}>{u.cards_criados}</td>
              <td style={td}><button onClick={() => baixar(u)} style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: font }}>⬇ Baixar</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Valor estimado = valor da última compra (unitário) × quantidade necessária
function valorEstimado(c) {
  const u = parseFloat(c.ultimo_valor);
  const q = parseFloat(c.qtd_necessaria) || 0;
  return { v: u > 0 ? u * q : 0 };
}

function DashboardCompras({ cards: todosCards, fases: todasFases, movimentos, onAbrir }) {
  // fase de cancelados não conta em nada do dashboard (o card fica lá só como histórico)
  const fases = todasFases.filter((f) => !ehCancelada(f));
  const idsOk = new Set(fases.map((f) => f.id));
  const cards = todosCards.filter((c) => idsOk.has(c.status));
  const nCancelados = todosCards.length - cards.length;
  const fim = new Set(fases.filter((f) => f.final).map((f) => f.id));
  const espera = new Set(fases.filter((f) => f.espera_aprovacao).map((f) => f.id));
  const liberadas = new Set(fases.filter((f) => f.libera_aprovacao).map((f) => f.id));
  const inicio = new Set(fases.slice(0, 2).map((f) => f.id));
  const [limite, setLimite] = useState(7);
  const abertos = cards.filter((c) => !fim.has(c.status));
  const recebidos = cards.filter((c) => fim.has(c.status));
  const parados = abertos.filter((c) => dias(c.fase_desde) >= limite);
  const hoje = new Date().toISOString().slice(0, 10);
  const atrasados = abertos.filter((c) => c.data_necessaria && c.data_necessaria < hoje);
  const semCotacao = cards.filter((c) => inicio.has(c.status) && !analisarCotacoes(c.cotacoes).melhor);
  const somaEst = (lista) => lista.reduce((t, c) => t + valorEstimado(c).v, 0);
  const cicloMedio = recebidos.length ? recebidos.reduce((t, c) => t + (new Date(c.atualizado_em) - new Date(c.criado_em)) / 86400000, 0) / recebidos.length : null;
  const previsto = somaEst(cards);
  const comAprov = cards.filter((c) => c.aprovado_em && parseFloat(c.valor_aprovado) > 0);
  const real = comAprov.reduce((t, c) => t + parseFloat(c.valor_aprovado), 0);
  const dif = real - somaEst(comAprov);
  const primeiraEspera = {};
  (movimentos || []).forEach((m) => {
    if (!espera.has(m.para)) return;
    const t = new Date(m.em).getTime();
    if (!(m.card_id in primeiraEspera) || t < primeiraEspera[m.card_id]) primeiraEspera[m.card_id] = t;
  });
  const dAteAprov = []; const dAprov = [];
  cards.forEach((c) => {
    const t = primeiraEspera[c.id];
    if (t === undefined) return;
    dAteAprov.push(Math.max(0, (t - new Date(c.criado_em).getTime()) / 86400000));
    if (c.aprovado_em) dAprov.push(Math.max(0, (new Date(c.aprovado_em).getTime() - t) / 86400000));
  });
  const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const maxQtd = Math.max(1, ...fases.map((col) => cards.filter((c) => c.status === col.id).length));
  const grupos = [...new Set(cards.map((c) => c.grupo || "—"))].sort();
  const maisAntigos = [...abertos].sort((a, b) => dias(b.fase_desde) - dias(a.fase_desde)).slice(0, 10);

  const tile = (valor, rot, cor, fundo) => (
    <div style={{ background: fundo || "#fff", borderRadius: 8, padding: "16px 20px", boxShadow: "0 1px 3px rgba(0,0,0,.1)" }}>
      <div style={{ fontSize: 30, fontWeight: 800, color: cor || "#111", lineHeight: 1 }}>{valor}</div>
      <div style={{ fontSize: 11, color: fundo === "#111" ? "#39DF18" : fundo ? "#333" : "#888", textTransform: "uppercase", marginTop: 4 }}>{rot}</div>
    </div>
  );
  const caixa = { background: "#fff", borderRadius: 8, padding: 18, boxShadow: "0 1px 3px rgba(0,0,0,.1)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
        {tile(cards.length, "Itens no total", "#39DF18", "#111")}
        {tile(abertos.length, "Em andamento")}
        {tile(cards.filter((c) => espera.has(c.status)).length, "Aguardando aprovação", "#000", "#FFA300")}
        {tile(cards.filter((c) => liberadas.has(c.status)).length, "Aprovados para comprar")}
        {tile(parados.length, `Parados há ${limite}+ dias`, parados.length ? "#c62828" : "#111")}
        {tile(atrasados.length, "Passou da data necessária", atrasados.length ? "#c62828" : "#111")}
        {tile(semCotacao.length, "Sem cotação preenchida")}
        {tile(brl(somaEst(abertos)), "Valor estimado em andamento (últ. compra × qtd. necessária)")}
        {tile(cicloMedio === null ? "—" : `${cicloMedio.toFixed(1).replace(".", ",")} d`, "Tempo médio até receber")}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        {tile(brl(previsto), `Valor previsto das compras (${cards.length} itens)`, "#111")}
        {tile(brl(real), `Valor real de compra (${comAprov.length} aprovado${comAprov.length === 1 ? "" : "s"})`, "#1a8a00", "#e8f9e3")}
        {tile(comAprov.length ? `${dif > 0 ? "+" : dif < 0 ? "−" : ""}${brl(Math.abs(dif))}` : "—", "Real × previsto (itens aprovados)", dif > 0 ? "#c62828" : "#1a8a00")}
        {tile(fmtDur(media(dAteAprov)), `Tempo médio até ir para aprovação (${dAteAprov.length} item${dAteAprov.length === 1 ? "" : "s"})`)}
        {tile(fmtDur(media(dAprov)), `Tempo médio de aprovação para compra (${dAprov.length} item${dAprov.length === 1 ? "" : "s"})`)}
      </div>

      <div style={caixa}>
        <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", marginBottom: 12 }}>Itens por fase</div>
        {fases.map((col) => {
          const lista = cards.filter((c) => c.status === col.id);
          const media = lista.length ? lista.reduce((t, c) => t + dias(c.fase_desde), 0) / lista.length : 0;
          return (
            <div key={col.id} style={{ display: "grid", gridTemplateColumns: "170px 1fr 230px", gap: 12, alignItems: "center", marginBottom: 8, fontSize: 13 }}>
              <div style={{ fontWeight: 700 }}>{col.label}</div>
              <div style={{ background: "#eee", borderRadius: 4, height: 18 }}>
                <div style={{ width: `${(lista.length / maxQtd) * 100}%`, background: col.cor, height: 18, borderRadius: 4, minWidth: lista.length ? 6 : 0 }} />
              </div>
              <div style={{ color: "#555" }}><b style={{ color: "#111" }}>{lista.length}</b> item(ns) · {brl(somaEst(lista))}{lista.length > 0 && !col.final ? ` · média ${media.toFixed(1).replace(".", ",")} d na fase` : ""}</div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 16 }}>
        <div style={caixa}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase" }}>Parados há mais tempo na fase</div>
            <select value={limite} onChange={(e) => setLimite(parseInt(e.target.value, 10))} style={{ fontSize: 12, padding: "3px 6px" }}>
              {[3, 7, 14, 30].map((n) => <option key={n} value={n}>alerta: {n}+ dias</option>)}
            </select>
          </div>
          {maisAntigos.length === 0 && <div style={{ color: "#aaa", fontSize: 13 }}>Nada em andamento.</div>}
          {maisAntigos.map((c) => (
            <div key={c.id} onClick={() => onAbrir(c.id)} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: "1px solid #f0f0f0", fontSize: 13, cursor: "pointer" }}>
              <span style={{ overflowWrap: "anywhere" }}><b>{c.nome_fantasia || c.nome}</b> <span style={{ color: "#999" }}>· {nomeFase(c.status, fases)}</span></span>
              <span style={{ fontWeight: 800, color: corParado(dias(c.fase_desde)), whiteSpace: "nowrap" }}>{rotuloDias(dias(c.fase_desde))}</span>
            </div>
          ))}
        </div>

        <div style={caixa}>
          <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", marginBottom: 10 }}>Por grupo de insumo</div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead><tr style={{ color: "#888", fontSize: 10, textTransform: "uppercase" }}>
                <th style={{ textAlign: "left", padding: 4 }}>Grupo</th>
                {fases.map((col) => <th key={col.id} title={col.label} style={{ padding: 4, color: col.cor }}>●</th>)}
                <th style={{ padding: 4 }}>Total</th>
              </tr></thead>
              <tbody>
                {grupos.map((g) => (
                  <tr key={g} style={{ borderTop: "1px solid #f0f0f0" }}>
                    <td style={{ padding: 4, fontWeight: 600 }}>{g}</td>
                    {fases.map((col) => <td key={col.id} style={{ padding: 4, textAlign: "center", color: "#444" }}>{cards.filter((c) => (c.grupo || "—") === g && c.status === col.id).length || "·"}</td>)}
                    <td style={{ padding: 4, textAlign: "center", fontWeight: 800 }}>{cards.filter((c) => (c.grupo || "—") === g).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 10, color: "#999", marginTop: 6 }}>Colunas na ordem das fases: {fases.map((c) => c.label).join(" → ")}.</div>
        </div>
      </div>
      {[["area", "Por área demandante"], ["finalidade", "Por finalidade"]].map(([campo, titulo]) => {
        const valores = [...new Set(cards.filter((c) => c[campo]).map((c) => c[campo]))].sort();
        if (!valores.length) return null;
        return (
          <div key={campo} style={caixa}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", marginBottom: 10 }}>{titulo} (solicitações do formulário)</div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr style={{ color: "#888", fontSize: 10, textTransform: "uppercase" }}>
                  <th style={{ textAlign: "left", padding: 4 }}>{campo === "area" ? "Área" : "Finalidade"}</th>
                  {fases.map((col) => <th key={col.id} title={col.label} style={{ padding: 4, color: col.cor }}>●</th>)}
                  <th style={{ padding: 4 }}>Total</th>
                  <th style={{ padding: 4 }}>Valor previsto</th>
                </tr></thead>
                <tbody>
                  {valores.map((g) => {
                    const lista = cards.filter((c) => c[campo] === g);
                    return (
                      <tr key={g} style={{ borderTop: "1px solid #f0f0f0" }}>
                        <td style={{ padding: 4, fontWeight: 600 }}>{g}</td>
                        {fases.map((col) => <td key={col.id} style={{ padding: 4, textAlign: "center", color: "#444" }}>{lista.filter((c) => c.status === col.id).length || "·"}</td>)}
                        <td style={{ padding: 4, textAlign: "center", fontWeight: 800 }}>{lista.length}</td>
                        <td style={{ padding: 4, textAlign: "center" }}>{somaEst(lista).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <div style={caixa}>
        <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", marginBottom: 10 }}>Por responsável (em andamento)</div>
        {(() => {
          const mapa = {};
          abertos.forEach((c) => {
            const k = c.responsavel_email || "__sem";
            const m = mapa[k] || (mapa[k] = { email: c.responsavel_email, nome: c.responsavel_nome || "Sem responsável", total: 0, parados: 0, valor: 0 });
            m.total += 1; m.valor += valorEstimado(c).v;
            if (dias(c.fase_desde) >= limite) m.parados += 1;
          });
          const lista = Object.values(mapa).sort((a, b) => b.total - a.total);
          if (!lista.length) return <div style={{ color: "#aaa", fontSize: 13 }}>Nada em andamento.</div>;
          return lista.map((m) => (
            <div key={m.email || "sem"} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderTop: "1px solid #f0f0f0", fontSize: 13 }}>
              {m.email ? <Avatar nome={m.nome} email={m.email} /> : <span style={{ width: 24, height: 24, borderRadius: "50%", border: "2px dashed #bbb", display: "inline-block" }} />}
              <b style={{ flex: 1 }}>{m.nome}</b>
              <span>{m.total} card(s)</span>
              <span style={{ color: m.parados ? "#c62828" : "#999", minWidth: 110, textAlign: "right" }}>{m.parados} parado(s) {limite}+ d</span>
              <span style={{ minWidth: 110, textAlign: "right", color: "#555" }}>{brl(m.valor)}</span>
            </div>
          ));
        })()}
      </div>
      <div style={{ fontSize: 11, color: "#999" }}>Valor previsto = melhor cotação com frete (sem cotação: última compra × quantidade com 10%). Valor real = valor aprovado para compra pelo gestor. Tempo até aprovação = da criação do card até chegar na fase que espera aprovação; tempo de aprovação = dali até o gestor aprovar.{nCancelados > 0 ? ` ${nCancelados} card(s) cancelado(s) não são contados.` : ""}</div>
    </div>
  );
}

function Solicitacoes({ cards, fases, onAbrir, onAdicionar }) {
  const lista = cards.filter((c) => c.origem === "formulario").sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
  const th = { textAlign: "left", padding: "6px 8px", fontSize: 10, textTransform: "uppercase", color: "#888" };
  const td = { padding: "6px 8px", fontSize: 12, verticalAlign: "top" };
  if (!lista.length) return <div style={{ color: "#888", padding: 30 }}>Nenhuma solicitação recebida pelo formulário ainda. Use o botão “Link do formulário” para compartilhar.</div>;
  return (
    <div style={{ background: "#fff", borderRadius: 8, padding: 12, overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th style={th}>Protocolo</th><th style={th}>Data</th><th style={th}>Solicitante</th><th style={th}>Área</th><th style={th}>Finalidade</th><th style={th}>Categoria</th><th style={th}>Pedido</th><th style={th}>Fase</th><th style={th}></th></tr></thead>
        <tbody>
          {lista.map((c) => (
            <tr key={c.id} style={{ borderTop: "1px solid #eee" }}>
              <td style={{ ...td, fontWeight: 800, cursor: "pointer" }} onClick={() => onAbrir(c.id)}>{c.protocolo}</td>
              <td style={td}>{new Date(c.criado_em).toLocaleDateString("pt-BR")}</td>
              <td style={td}>{c.solicitante_nome}<div style={{ color: "#999", fontSize: 10 }}>{c.solicitante_email}</div></td>
              <td style={td}>{c.area}</td><td style={td}>{c.finalidade}</td><td style={td}>{c.categoria}</td>
              <td style={{ ...td, maxWidth: 280, overflowWrap: "anywhere" }}>{c.nome_fantasia || c.nome}</td>
              <td style={td}>{nomeFase(c.status, fases)}</td>
              <td style={td}><button onClick={() => onAdicionar(c)} title="Criar outro card (item) para a mesma solicitação" style={{ border: "1px solid #ccc", background: "#fff", borderRadius: 4, padding: "3px 8px", fontSize: 11, cursor: "pointer", fontFamily: font }}>＋ item</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const btn = { border: "none", borderRadius: 4, padding: "7px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" };

// Dados fixos de faturamento e entrega que vão no cabeçalho da planilha de cotação
const EMPRESA_COTACAO = {
  razao: "ÓRBITA VALVERDE CRIATIVIDADE LTDA", cnpj: "62.158.894/000280", ie: "278.574.381.110",
  endereco: "Rua Vaticano, 92  Jd. Fontana  Cotia  SP 06713040", email: "financeiro@orbitamaker.cc",
  entrega: ["Rua Indochina, 143 ", "Jd. Fontana Cotia  SP 06713040"],
};

function ConfigCotacao({ qtd, grupo, onFechar, onGerar }) {
  const guardado = (() => { try { return JSON.parse(localStorage.getItem("facilite:cotacaoCfg") || "{}"); } catch (e) { return {}; } })();
  const [c, setC] = useState({ fornecedor: "", prazoEntrega: "", formaPgto: "Boleto", prazoPgto: "30/60/90", parcelas: "3", ...guardado });
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  const inp = { width: "100%", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #ccc", borderRadius: 4, fontSize: 13, fontFamily: font };
  const lab = { display: "block", fontSize: 11, fontWeight: 700, color: "#555", margin: "10px 0 3px", textTransform: "uppercase" };
  async function gerar() {
    setOcupado(true);
    try { localStorage.setItem("facilite:cotacaoCfg", JSON.stringify({ formaPgto: c.formaPgto, prazoPgto: c.prazoPgto, parcelas: c.parcelas })); } catch (e) { /* sem armazenamento */ }
    await onGerar(c);
    setOcupado(false);
  }
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1200, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 480, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "12px 20px", fontWeight: 800 }}>Planilha de cotação (Solicitação de Orçamento)</div>
        <div style={{ padding: 20, fontSize: 13, color: "#444" }}>
          <div>{qtd} item(ns) em aberto{grupo ? ` do grupo “${grupo}”` : ""} (usa os filtros da tela). A quantidade já inclui os 10%.</div>
          <label style={lab}>Fornecedor</label><input style={inp} value={c.fornecedor} onChange={set("fornecedor")} placeholder="Nome do fornecedor" />
          <label style={lab}>Prazo de entrega</label><input style={inp} value={c.prazoEntrega} onChange={set("prazoEntrega")} placeholder="Ex.: 15 dias úteis" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <div><label style={lab}>Forma de pagamento</label><input style={inp} value={c.formaPgto} onChange={set("formaPgto")} /></div>
            <div><label style={lab}>Prazo de pagamento</label><input style={inp} value={c.prazoPgto} onChange={set("prazoPgto")} /></div>
            <div><label style={lab}>Qtde parcelas</label><input style={inp} value={c.parcelas} onChange={set("parcelas")} inputMode="numeric" /></div>
          </div>
          <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
            <button onClick={gerar} disabled={ocupado} style={{ ...btn, background: "#111", color: "#39DF18", padding: "10px 18px" }}>{ocupado ? "Gerando…" : "Gerar Excel"}</button>
            <button onClick={onFechar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", padding: "10px 18px" }}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EncerrarCiclo({ cards, fases, onFechar, onOk }) {
  const hoje = new Date().toLocaleDateString("pt-BR");
  const [nome, setNome] = useState(`Ciclo até ${hoje}`);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const fim = fasesFim(fases);
  const arquivar = cards.filter((c) => fim.has(c.status)).length;
  const seguem = cards.length - arquivar;
  async function confirmar() {
    setErro(""); setOcupado(true);
    const { error } = await supabase.rpc("compras_encerrar_ciclo", { p_nome: nome.trim() });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    onOk();
  }
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1200, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 480, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#c62828", color: "#fff", padding: "12px 20px", fontWeight: 800 }}>Encerrar ciclo de Compras Produção</div>
        <div style={{ padding: 20, fontSize: 13, color: "#444" }}>
          <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#555", marginBottom: 4, textTransform: "uppercase" }}>Nome do ciclo</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} style={{ width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #ccc", borderRadius: 4, fontSize: 14, fontFamily: font }} />
          <div style={{ marginTop: 14, lineHeight: 1.5 }}>
            O dashboard e o quadro deste ciclo serão guardados no histórico (com uma foto de todos os {cards.length} cards).<br />
            <b>{arquivar}</b> card(s) finalizado(s) ou cancelado(s) saem do quadro.<br />
            <b>{seguem}</b> card(s) em andamento continuam no quadro novo.<br />
            O dashboard recomeça em branco. Esta ação não pode ser desfeita.
          </div>
          {erro && <div style={{ color: "#c00", marginTop: 10 }}>{erro}</div>}
          <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
            <button onClick={confirmar} disabled={ocupado || nome.trim().length < 2} style={{ ...btn, background: "#c62828", color: "#fff", padding: "10px 18px" }}>{ocupado ? "Encerrando…" : "Encerrar ciclo"}</button>
            <button onClick={onFechar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", padding: "10px 18px" }}>Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HistoricoCompras({ quadro, versao }) {
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState(null);   // { h, snap }
  const [abrindo, setAbrindo] = useState("");
  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    supabase.from("compras_ciclos_hist").select("id, tipo, nome, periodo_inicio, periodo_fim, encerrado_em, encerrado_por, resumo").eq("quadro", quadro).order("periodo_fim", { ascending: false })
      .then(({ data, error }) => { if (!vivo) return; if (error) setErro(error.message + " (o SQL do histórico foi rodado?)"); setLista(data || []); setCarregando(false); });
    return () => { vivo = false; };
  }, [quadro, versao]);
  async function abrir(h) {
    setAbrindo(h.id);
    const { data, error } = await supabase.from("compras_ciclos_hist").select("snapshot").eq("id", h.id).single();
    setAbrindo("");
    if (error) { setErro(error.message); return; }
    setAberto({ h, snap: data.snapshot });
  }
  const d = (x) => new Date(x).toLocaleDateString("pt-BR");
  if (carregando) return <div style={{ color: "#888", padding: 30 }}>Carregando…</div>;
  return (
    <div>
      {erro && <div style={{ color: "#c00", marginBottom: 10 }}>{erro}</div>}
      {!lista.length ? (
        <div style={{ color: "#888", padding: 30, background: "#fff", borderRadius: 8 }}>
          {quadro === "producao" ? "Nenhum ciclo encerrado ainda. Use “Encerrar ciclo” para guardar o dashboard e começar um quadro novo." : "Nenhum mês encerrado ainda. O dashboard de cada mês é guardado aqui automaticamente no último dia do mês."}
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))", gap: 10 }}>
          {lista.map((h) => (
            <div key={h.id} style={{ background: "#fff", borderRadius: 8, padding: 14, borderTop: "4px solid #111" }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{h.nome}</div>
              <div style={{ fontSize: 11, color: "#888", marginBottom: 8 }}>{d(h.periodo_inicio)} a {d(h.periodo_fim)}{h.tipo === "ciclo" ? ` · encerrado por ${h.encerrado_por || "—"}` : ""}</div>
              <div style={{ display: "flex", gap: 12, fontSize: 12, flexWrap: "wrap" }}>
                <span><b>{h.resumo.total ?? 0}</b> cards</span>
                <span style={{ color: "#2e7d32" }}><b>{h.resumo.finalizados ?? 0}</b> finalizados</span>
                <span style={{ color: "#e08600" }}><b>{h.resumo.em_andamento ?? 0}</b> em andamento</span>
                <span style={{ color: "#c62828" }}><b>{h.resumo.cancelados ?? 0}</b> cancelados</span>
              </div>
              <button onClick={() => abrir(h)} disabled={abrindo === h.id} style={{ ...btn, background: "#111", color: "#39DF18", marginTop: 10 }}>{abrindo === h.id ? "Abrindo…" : "Ver dashboard e cards"}</button>
            </div>
          ))}
        </div>
      )}
      {aberto && <VerHistorico h={aberto.h} snap={aberto.snap} onFechar={() => setAberto(null)} />}
    </div>
  );
}

function VerHistorico({ h, snap, onFechar }) {
  const [aba, setAba] = useState("dash");
  const cards = snap.cards || [];
  const fases = snap.fases || [];
  const nomeF = (id) => ((fases.find((f) => f.id === id)) || {}).label || id;
  const th = { textAlign: "left", padding: 5, fontSize: 10, textTransform: "uppercase", color: "#888" };
  const td = { padding: 5, fontSize: 12, verticalAlign: "top" };
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1100, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#f4f5f7", borderRadius: 10, width: "100%", maxWidth: 1100, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "12px 20px", display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontWeight: 800 }}>{h.tipo === "mes" ? "Dashboard encerrado" : "Ciclo encerrado"} — {h.nome} <span style={{ fontWeight: 500, color: "#aaa", fontSize: 12 }}>(somente leitura)</span></span>
          <span onClick={onFechar} style={{ cursor: "pointer" }}>✕</span>
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", gap: 4, marginBottom: 12, borderBottom: "2px solid #ddd" }}>
            {[["dash", "Dashboard"], ["cards", `Cards (${cards.length})`]].map(([id, r]) => (
              <button key={id} onClick={() => setAba(id)} style={{ background: aba === id ? "#111" : "transparent", color: aba === id ? "#39DF18" : "#555", border: "none", borderRadius: "6px 6px 0 0", padding: "7px 16px", fontWeight: 800, fontSize: 12, fontFamily: font, cursor: "pointer" }}>{r}</button>
            ))}
          </div>
          {aba === "dash" ? <DashboardCompras cards={cards} fases={fases} movimentos={snap.movimentos || []} onAbrir={() => {}} /> : (
            <div style={{ background: "#fff", borderRadius: 8, padding: 10, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Card</th><th style={th}>Insumo / pedido</th><th style={th}>Fase</th><th style={th}>Criado</th><th style={th}>Responsável</th><th style={th}>Valor aprovado</th></tr></thead>
                <tbody>{cards.map((c) => (
                  <tr key={c.id} style={{ borderTop: "1px solid #eee" }}>
                    <td style={{ ...td, fontWeight: 800 }}>{refCard(c)}</td>
                    <td style={{ ...td, overflowWrap: "anywhere" }}>{c.nome_fantasia || c.nome}</td>
                    <td style={td}>{nomeF(c.status)}</td>
                    <td style={td}>{new Date(c.criado_em).toLocaleDateString("pt-BR")}</td>
                    <td style={td}>{c.responsavel_nome || "—"}</td>
                    <td style={td}>{c.valor_aprovado ? Number(c.valor_aprovado).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EditarFases({ quadro, fases, cards, onFechar, onSalvo }) {
  const [lista, setLista] = useState(() => fases.map((f) => ({ ...f })));
  const [apagar, setApagar] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const set = (i, k, v) => setLista((l) => l.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  const mover = (i, d) => setLista((l) => {
    const n = [...l]; const j = i + d;
    if (j < 0 || j >= n.length) return l;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const unica = (i, k, v) => setLista((l) => l.map((f, j) => ({ ...f, [k]: j === i ? v : (v ? false : f[k]) })));
  function nova() {
    const id = "fase_" + Math.random().toString(36).slice(2, 8);
    setLista((l) => [...l, { id, label: "Nova fase", cor: "#607d8b", ordem: l.length + 1, espera_aprovacao: false, libera_aprovacao: false, exige_aprovacao: false, final: false, _nova: true }]);
  }
  function remover(i) {
    const f = lista[i];
    const usados = cards.filter((c) => c.status === f.id).length;
    if (usados > 0) { alert(`Há ${usados} card(s) nesta fase. Mova-os para outra fase antes de apagar.`); return; }
    if (!window.confirm(`Apagar a fase "${f.label}"?`)) return;
    if (!f._nova) setApagar((a) => [...a, f.id]);
    setLista((l) => l.filter((_, j) => j !== i));
  }
  async function salvar() {
    setErro("");
    if (lista.length < 2) { setErro("Deixe pelo menos 2 fases."); return; }
    if (lista.some((f) => !f.label.trim())) { setErro("Toda fase precisa de nome."); return; }
    if (!lista.some((f) => f.final && !f.cancelada)) { setErro("Marque uma fase como final (compra concluída)."); return; }
    setOcupado(true);
    try {
      const linhas = lista.map((f, i) => ({
        id: f.id, label: f.label.trim(), cor: f.cor || "#9e9e9e", ordem: i + 1,
        espera_aprovacao: !!f.espera_aprovacao, libera_aprovacao: !!f.libera_aprovacao, exige_aprovacao: !!f.exige_aprovacao, final: !!f.final, cancelada: !!f.cancelada, quadro,
      }));
      const { error } = await supabase.from("compras_fases").upsert(linhas);
      if (error) throw new Error(error.message);
      if (apagar.length) {
        const { error: e2 } = await supabase.from("compras_fases").delete().in("id", apagar);
        if (e2) throw new Error(e2.message);
      }
      onSalvo();
    } catch (e) { setErro(e.message); }
    setOcupado(false);
  }
  const mini = { background: "#eee", border: "none", borderRadius: 3, width: 24, height: 24, cursor: "pointer" };
  const flag = (i, k, rot) => (
    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: "#444" }}>
      <input type="checkbox" checked={!!lista[i][k]} onChange={(e) => (k === "libera_aprovacao" ? unica(i, k, e.target.checked) : set(i, k, e.target.checked))} /> {rot}
    </label>
  );
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1100, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 760, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "14px 22px", fontWeight: 800 }}>Fases do quadro de compras</div>
        <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12, color: "#777" }}>A ordem aqui é a ordem das colunas. As marcações dizem ao sistema como a aprovação do gestor funciona em cada fase.</div>
          {lista.map((f, i) => (
            <div key={f.id} style={{ border: "1px solid #e3e3e3", borderRadius: 8, padding: 10, borderLeft: `6px solid ${f.cor}` }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <button onClick={() => mover(i, -1)} style={mini} title="subir">↑</button>
                <button onClick={() => mover(i, 1)} style={mini} title="descer">↓</button>
                <input value={f.label} onChange={(e) => set(i, "label", e.target.value)} style={{ ...inp, flex: "1 1 220px", fontWeight: 700 }} />
                <input type="color" value={f.cor || "#9e9e9e"} onChange={(e) => set(i, "cor", e.target.value)} style={{ width: 40, height: 32, border: "none", background: "none", cursor: "pointer" }} />
                <button onClick={() => remover(i)} style={{ ...mini, width: "auto", padding: "0 10px", color: "#c00" }}>apagar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 4, marginTop: 8 }}>
                {flag(i, "espera_aprovacao", "Aqui o card espera a aprovação do gestor")}
                {flag(i, "libera_aprovacao", "Quando o gestor aprova, o card vem para esta fase")}
                {flag(i, "exige_aprovacao", "Só entra aqui com a aprovação do gestor")}
                {flag(i, "final", "Fase final (compra concluída)")}
                {flag(i, "cancelada", "Cancelado: o card sai do dashboard e fica só como histórico")}
              </div>
            </div>
          ))}
          <button onClick={nova} style={{ background: "none", border: "1px dashed #999", borderRadius: 6, padding: "8px", cursor: "pointer", fontFamily: font }}>＋ Nova fase</button>
          {erro && <div style={{ color: "#c00", fontSize: 13 }}>{erro}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button onClick={onFechar} style={{ background: "#eee", border: "none", borderRadius: 4, padding: "8px 16px", cursor: "pointer", fontFamily: font }}>Cancelar</button>
            <button onClick={salvar} disabled={ocupado} style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "8px 20px", fontWeight: 800, cursor: "pointer", fontFamily: font }}>{ocupado ? "Salvando…" : "Salvar fases"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NovoCard({ quadro, fases, grupos, usuario, nome, onFechar, onCriado }) {
  const [f, setF] = useState({ nome: "", fantasia: "", grupo: "", codigo: "", especificacao: "", unidade: "Un", qtd: "", data: "", link: "", ultimo: "" });
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const nec = parseFloat(f.qtd) || 0;
  async function criar() {
    setErro("");
    if (!f.nome.trim()) { setErro("Informe o nome do insumo."); return; }
    if (!(nec > 0)) { setErro("Informe a quantidade necessária."); return; }
    setOcupado(true);
    try {
      const { data, error } = await supabase.from("compras_cards").insert({
        quadro, origem: "manual", ppi_nome: "Manual", mtr_id: f.codigo.trim() || `MANUAL-${Date.now().toString(36)}`,
        nome: f.nome.trim(), nome_fantasia: f.fantasia.trim() || null, grupo: f.grupo.trim() || null, especificacao: f.especificacao.trim() || null,
        unidade: f.unidade.trim() || "Un", qtd_necessaria: nec, qtd_com_10: qtdCom10(nec, f.unidade),
        data_necessaria: f.data || null, link: f.link.trim() || null, ultimo_valor: f.ultimo === "" ? null : parseFloat(f.ultimo),
        cotacoes: [COTACAO_VAZIA(), COTACAO_VAZIA(), COTACAO_VAZIA()], status: (fases[0] || {}).id || "cotar", criado_por: usuario,
        responsavel_email: usuario || null, responsavel_nome: nome || null,
      }).select().single();
      if (error) throw new Error(error.message.includes("duplicate") ? "Já existe um card manual com este código." : error.message);
      onCriado(data);
    } catch (e) { setErro(e.message); }
    setOcupado(false);
  }
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1100, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 640, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "14px 22px", fontWeight: 800 }}>Novo card de compra (manual)</div>
        <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <Campo rotulo="Nome do insumo *"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} style={inp} autoFocus /></Campo>
          <Campo rotulo="Nome fantasia (nome curto para o card, opcional)"><input value={f.fantasia} onChange={(e) => set("fantasia", e.target.value)} maxLength={60} style={inp} /></Campo>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Campo rotulo="Grupo" largura="1 1 200px">
              <input list="grupos-compras" value={f.grupo} onChange={(e) => set("grupo", e.target.value)} style={inp} placeholder="escolha ou digite" />
              <datalist id="grupos-compras">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
            </Campo>
            <Campo rotulo="Código do insumo (se houver)" largura="1 1 160px"><input value={f.codigo} onChange={(e) => set("codigo", e.target.value)} style={inp} placeholder="ex.: 279" /></Campo>
          </div>
          <Campo rotulo="Especificação / descrição"><textarea value={f.especificacao} onChange={(e) => set("especificacao", e.target.value)} rows={2} style={{ ...inp, resize: "vertical" }} /></Campo>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Campo rotulo="Qtd necessária *" largura="1 1 120px"><input type="number" value={f.qtd} onChange={(e) => set("qtd", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Qtd com 10%" largura="1 1 120px"><div style={{ ...inp, background: "#f3fbf1", fontWeight: 800, color: "#1a8a00" }}>{numFmt(qtdCom10(nec, f.unidade))}</div></Campo>
            <Campo rotulo="Unidade" largura="1 1 100px"><input value={f.unidade} onChange={(e) => set("unidade", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Data necessária" largura="1 1 150px"><input type="date" value={f.data} onChange={(e) => set("data", e.target.value)} style={inp} /></Campo>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Campo rotulo="Link / referência" largura="2 1 260px"><input value={f.link} onChange={(e) => set("link", e.target.value)} style={inp} /></Campo>
            <Campo rotulo="Valor da última compra (unit.)" largura="1 1 170px"><MoedaInput value={f.ultimo} onChange={(v) => set("ultimo", v)} style={inp} /></Campo>
          </div>
          {erro && <div style={{ color: "#c00", fontSize: 13 }}>{erro}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button onClick={onFechar} style={{ background: "#eee", border: "none", borderRadius: 4, padding: "8px 16px", cursor: "pointer", fontFamily: font }}>Cancelar</button>
            <button onClick={criar} disabled={ocupado} style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "8px 20px", fontWeight: 800, cursor: "pointer", fontFamily: font }}>{ocupado ? "Criando…" : "Criar card"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
