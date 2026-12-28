import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./supabaseClient";
import { lerPPI, qtdNecessaria, qtdCom10, projetosDoInsumo } from "./comprasPPI";

const font = "'Archivo', 'Segoe UI', sans-serif";
const COLUNAS = [
  { id: "cotar",     label: "A cotar",              cor: "#9e9e9e" },
  { id: "cotacao",   label: "Em cotação",           cor: "#1e88e5" },
  { id: "aprovacao", label: "Aguardando aprovação", cor: "#FFA300" },
  { id: "aprovado",  label: "Aprovado",             cor: "#39DF18" },
  { id: "comprado",  label: "Comprado",             cor: "#7e57c2" },
  { id: "recebido",  label: "Recebido",             cor: "#2e7d32" },
];
const brl = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)))
  ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const numFmt = (v) => (v === null || v === undefined || v === "") ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dataBR = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("pt-BR") : "—");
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

export default function Compras({ onVoltar, usuario, nome, podeAprovar }) {
  const [cards, setCards] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState("");
  const [aberto, setAberto] = useState(null);
  const [importando, setImportando] = useState(false);
  const [arrastando, setArrastando] = useState(null);

  const carregar = useCallback(async () => {
    setCarregando(true); setErro("");
    const { data, error } = await supabase.from("compras_cards").select("*").order("criado_em", { ascending: true });
    if (error) setErro("Erro ao carregar: " + error.message);
    setCards(data || []);
    setCarregando(false);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const grupos = useMemo(() => [...new Set(cards.map((c) => c.grupo).filter(Boolean))].sort(), [cards]);
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return cards.filter((c) => (!grupo || c.grupo === grupo) && (!q || (c.nome || "").toLowerCase().includes(q) || (c.mtr_id || "").includes(q)));
  }, [cards, busca, grupo]);

  async function salvarCampos(id, campos) {
    const { data, error } = await supabase.from("compras_cards").update(campos).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    setCards((l) => l.map((c) => (c.id === id ? data : c)));
    return data;
  }

  async function mover(card, status) {
    if (card.status === status) return;
    if (status === "aprovado") {
      if (!podeAprovar) { alert("Só o gestor pode aprovar a compra."); return; }
      if (!window.confirm(`Aprovar a compra de "${card.nome}"?`)) return;
      try { await salvarCampos(card.id, { status, aprovado_por: nome || usuario, aprovado_em: new Date().toISOString() }); } catch (e) { alert(e.message); }
      return;
    }
    if (["comprado", "recebido"].includes(status) && !card.aprovado_em) { alert("A compra precisa da aprovação do gestor antes de ir para esta coluna."); return; }
    try {
      const extra = (["cotar", "cotacao", "aprovacao"].includes(status) && card.aprovado_em && podeAprovar)
        ? { aprovado_por: null, aprovado_em: null } : {};
      if (["cotar", "cotacao", "aprovacao"].includes(status) && card.aprovado_em && !podeAprovar) {
        alert("Esta compra já foi aprovada. Só o gestor pode voltá-la para antes da aprovação."); return;
      }
      await salvarCampos(card.id, { status, ...extra });
    } catch (e) { alert(e.message); }
  }

  const btn = { border: "none", borderRadius: 4, padding: "7px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" };

  return (
    <div style={{ fontFamily: font, background: "#f4f5f7", minHeight: "100vh", padding: "20px clamp(12px,2vw,28px)" }}>
      <button onClick={onVoltar} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font, padding: 0 }}>← Voltar ao Dashboard</button>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, margin: "8px 0 16px" }}>
        <div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "#111" }}>Compras</div>
          <div style={{ fontSize: 12, color: "#777" }}>{cards.length} card(s) · arraste para mudar de coluna · clique para abrir</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar insumo ou código…"
            style={{ padding: "7px 12px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font, width: 220 }} />
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)} style={{ padding: "7px 10px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font }}>
            <option value="">Todos os grupos</option>
            {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <button onClick={() => setImportando(true)} style={{ ...btn, background: "#111", color: "#39DF18" }}>⬆ Importar PPI</button>
          <button onClick={carregar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", color: "#333" }}>↻</button>
        </div>
      </div>

      {erro && <div style={{ color: "#c00", marginBottom: 12 }}>{erro}</div>}
      {carregando ? <div style={{ color: "#888", padding: 30 }}>Carregando…</div> : (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${COLUNAS.length}, minmax(230px, 1fr))`, gap: 12, overflowX: "auto", alignItems: "start" }}>
          {COLUNAS.map((col) => {
            const lista = filtrados.filter((c) => c.status === col.id);
            return (
              <div key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { const c = cards.find((x) => x.id === arrastando); setArrastando(null); if (c) mover(c, col.id); }}
                style={{ background: "#ebecf0", borderRadius: 8, padding: 8, minHeight: 200 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 6px 10px", fontSize: 12, fontWeight: 800, color: "#333", textTransform: "uppercase", letterSpacing: ".04em" }}>
                  <span style={{ width: 10, height: 10, borderRadius: 10, background: col.cor }} />
                  {col.label}
                  <span style={{ marginLeft: "auto", background: "#fff", borderRadius: 10, padding: "1px 8px", fontSize: 11 }}>{lista.length}</span>
                </div>
                {lista.map((c) => <CardResumo key={c.id} c={c} onAbrir={() => setAberto(c.id)} onArrastar={() => setArrastando(c.id)} />)}
              </div>
            );
          })}
        </div>
      )}

      {aberto && cards.find((c) => c.id === aberto) && (
        <CardDetalhe card={cards.find((c) => c.id === aberto)} podeAprovar={podeAprovar} nome={nome || usuario}
          onFechar={() => setAberto(null)} onSalvar={salvarCampos} onMover={mover} />
      )}
      {importando && (
        <ImportarPPI usuario={usuario} onFechar={() => setImportando(false)} onConcluir={() => { setImportando(false); carregar(); }} />
      )}
    </div>
  );
}

function CardResumo({ c, onAbrir, onArrastar }) {
  const { melhor } = analisarCotacoes(c.cotacoes);
  const forn = melhor ? (c.cotacoes[melhor.i].fornecedor || `Cotação ${melhor.i + 1}`) : null;
  return (
    <div draggable onDragStart={onArrastar} onClick={onAbrir}
      style={{ background: "#fff", borderRadius: 6, padding: "10px 12px", marginBottom: 8, boxShadow: "0 1px 2px rgba(0,0,0,.15)", cursor: "pointer", fontSize: 12 }}>
      <div style={{ fontSize: 10, color: "#999", marginBottom: 2 }}>{c.grupo || "—"} · #MTR{c.mtr_id}</div>
      <div style={{ fontWeight: 700, color: "#111", fontSize: 13, lineHeight: 1.25, marginBottom: 6 }}>{c.nome}</div>
      <div style={{ color: "#444" }}>Comprar: <b>{numFmt(c.qtd_com_10)} {c.unidade}</b> <span style={{ color: "#999" }}>(+10%)</span></div>
      <div style={{ color: "#444" }}>Necessário até: <b>{dataBR(c.data_necessaria)}</b></div>
      {melhor && <div style={{ marginTop: 6, background: "#e8f9e3", color: "#1a8a00", borderRadius: 4, padding: "3px 6px", fontWeight: 700 }}>Melhor: {brl(melhor.geral)} · {forn}</div>}
      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        {c.aprovado_em && <span style={{ background: "#111", color: "#39DF18", borderRadius: 3, padding: "1px 6px", fontSize: 10, fontWeight: 800 }}>✔ APROVADO</span>}
        {(c.projetos || []).length > 0 && <span style={{ background: "#E8F1FB", color: "#0B6BCB", borderRadius: 3, padding: "1px 6px", fontSize: 10, fontWeight: 800 }}>{c.projetos.length} projeto(s)</span>}
      </div>
    </div>
  );
}

function Campo({ rotulo, children, largura }) {
  return (
    <label style={{ display: "block", flex: largura || "1 1 200px", minWidth: 0 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", marginBottom: 3 }}>{rotulo}</div>
      {children}
    </label>
  );
}
const inp = { width: "100%", boxSizing: "border-box", padding: "7px 9px", border: "1px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font };

function CardDetalhe({ card, podeAprovar, nome, onFechar, onSalvar, onMover }) {
  const [f, setF] = useState(() => ({
    especificacao: card.especificacao || "",
    qtd_necessaria: card.qtd_necessaria ?? 0,
    unidade: card.unidade || "",
    data_necessaria: card.data_necessaria || "",
    link: card.link || "",
    ultimo_valor: card.ultimo_valor ?? "",
    comparativo: card.comparativo || "",
    status: card.status,
    cotacoes: (card.cotacoes && card.cotacoes.length ? card.cotacoes : [COTACAO_VAZIA(), COTACAO_VAZIA(), COTACAO_VAZIA()]),
  }));
  const [salvando, setSalvando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setCot = (i, k, v) => setF((x) => ({ ...x, cotacoes: x.cotacoes.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const qNec = parseFloat(f.qtd_necessaria) || 0;
  const q10 = qtdCom10(qNec, f.unidade);
  const { linhas, melhor } = analisarCotacoes(f.cotacoes);
  const ultimo = parseFloat(f.ultimo_valor);

  async function salvar() {
    setSalvando(true);
    try {
      await onSalvar(card.id, {
        especificacao: f.especificacao, qtd_necessaria: qNec, qtd_com_10: q10, unidade: f.unidade,
        data_necessaria: f.data_necessaria || null, link: f.link, ultimo_valor: f.ultimo_valor === "" ? null : parseFloat(f.ultimo_valor),
        comparativo: f.comparativo, cotacoes: f.cotacoes,
      });
      onFechar();
    } catch (e) { alert("Não salvou: " + e.message); }
    setSalvando(false);
  }
  async function aprovar() {
    try {
      await onSalvar(card.id, { cotacoes: f.cotacoes, comparativo: f.comparativo, status: "aprovado", aprovado_por: nome, aprovado_em: new Date().toISOString() });
      onFechar();
    } catch (e) { alert(e.message); }
  }
  async function tirarAprovacao() {
    if (!window.confirm("Retirar a aprovação e voltar o card para 'Aguardando aprovação'?")) return;
    try { await onSalvar(card.id, { status: "aprovacao", aprovado_por: null, aprovado_em: null }); onFechar(); } catch (e) { alert(e.message); }
  }

  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 980, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "14px 22px", display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontSize: 10, color: "#aaa" }}>{card.grupo} · #MTR{card.mtr_id} · {card.ppi_nome}</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{card.nome}</div>
          </div>
          <button onClick={onFechar} style={{ background: "none", border: "none", color: "#fff", fontSize: 22, cursor: "pointer" }}>×</button>
        </div>

        <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 18 }}>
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
            <Campo rotulo="Valor da última compra (unit.)" largura="1 1 170px"><input type="number" step="0.0001" value={f.ultimo_valor} onChange={(e) => set("ultimo_valor", e.target.value)} style={inp} /></Campo>
          </div>

          <div style={{ background: "#f7f7f7", borderRadius: 6, padding: "10px 14px", fontSize: 12, color: "#555", display: "flex", gap: 18, flexWrap: "wrap" }}>
            <span>Demanda do PPI: <b>{numFmt(card.demanda_ppi)} {card.unidade}</b></span>
            <span>Estoque: <b>{numFmt(card.estoque)}</b></span>
            <span>Reservado: <b>{numFmt(card.reserva)}</b></span>
            <span>Saldo pós compra: <b style={{ color: "#c00" }}>{numFmt(card.saldo_pos)}</b></span>
            {card.linhas && <span>Linhas: <b>{card.linhas}</b></span>}
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "#111", marginBottom: 6 }}>Projetos que este insumo atende (pelo PPI)</div>
            {(card.projetos || []).length > 0 ? (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {card.projetos.map((p) => (
                  <span key={p.titulo} style={{ background: "#E8F1FB", color: "#0B6BCB", borderRadius: 4, padding: "3px 8px", fontSize: 12, fontWeight: 700 }}>
                    {p.titulo}{p.prj && p.prj.length ? ` (#PRJ${p.prj.join(", #PRJ")})` : ""} · {numFmt(p.qtd)} turma(s)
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
                        <td style={{ padding: 6, width: 100 }}><input type="number" step="0.0001" value={c.valor_unit} onChange={(e) => setCot(i, "valor_unit", e.target.value)} style={inp} /></td>
                        <td style={{ padding: 6, width: 100 }}><input type="number" value={c.qtd} placeholder={String(q10)} onChange={(e) => setCot(i, "qtd", e.target.value)} style={inp} /></td>
                        <td style={{ padding: 6, width: 100, fontWeight: 700 }}>{l && l.ok ? brl(l.total) : "—"}</td>
                        <td style={{ padding: 6, width: 90 }}><input type="number" step="0.01" value={c.frete} onChange={(e) => setCot(i, "frete", e.target.value)} style={inp} /></td>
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

          <Campo rotulo="Comparativo / melhor valor (justificativa)">
            <textarea value={f.comparativo} onChange={(e) => set("comparativo", e.target.value)} rows={3} style={{ ...inp, resize: "vertical" }} placeholder="Por que esta opção? Qualidade, prazo, risco…" />
          </Campo>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", borderTop: "1px solid #eee", paddingTop: 14 }}>
            <Campo rotulo="Status da compra" largura="0 1 240px">
              <select value={card.status} onChange={(e) => onMover(card, e.target.value).then(onFechar)} style={inp}>
                {COLUNAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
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
            <button onClick={salvar} disabled={salvando} style={{ background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "9px 22px", fontWeight: 800, cursor: "pointer", fontFamily: font }}>
              {salvando ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImportarPPI({ usuario, onFechar, onConcluir }) {
  const [ppi, setPpi] = useState(null);
  const [erro, setErro] = useState("");
  const [qtd, setQtd] = useState(5);
  const [todos, setTodos] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");

  async function lerArquivo(file) {
    setErro(""); setPpi(null); setMsg("");
    if (!file) return;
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
      const { data: ja, error: e1 } = await supabase.from("compras_cards").select("mtr_id").eq("ppi_nome", ppi.titulo);
      if (e1) throw new Error(e1.message);
      const existentes = new Set((ja || []).map((x) => x.mtr_id));
      const novos = vermelhos.filter((i) => !existentes.has(i.mtr_id));
      const escolhidos = todos ? novos : novos.slice(0, Math.max(1, parseInt(qtd, 10) || 5));
      if (escolhidos.length === 0) { setMsg("Todos os insumos em vermelho deste PPI já têm card."); setOcupado(false); return; }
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
          criado_por: usuario,
        };
      });
      const { error } = await supabase.from("compras_cards").insert(linhas);
      if (error) throw new Error(error.message);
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
