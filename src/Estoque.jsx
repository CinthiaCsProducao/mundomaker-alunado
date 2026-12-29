import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./supabaseClient";

const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";
export const CATEGORIAS_ESTOQUE = ["Limpeza", "MDF e madeiras", "Papelaria", "Descartáveis", "Ferramentas e consumíveis", "Eletrônica", "Embalagens", "Outros"];
const btn = { border: "none", borderRadius: 4, padding: "7px 12px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" };
const inp = { width: "100%", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #ccc", borderRadius: 4, fontSize: 13, fontFamily: font };
const lab = { display: "block", fontSize: 11, fontWeight: 700, color: "#555", margin: "10px 0 3px", textTransform: "uppercase" };
const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const fmt = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 }));
export const urlFoto = (path) => (path ? supabase.storage.from("estoque-fotos").getPublicUrl(path).data.publicUrl : "");
const nivel = (i) => (Number(i.saldo) <= 0 ? "zero" : Number(i.saldo) <= Number(i.minimo) ? "baixo" : "ok");
const COR = { zero: "#c62828", baixo: "#e08600", ok: "#2e7d32" };

function redimensionar(file, max = 640) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => { URL.revokeObjectURL(url); b ? resolve(b) : reject(new Error("Imagem inválida")); }, "image/jpeg", 0.8);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Não foi possível ler a imagem")); };
    img.src = url;
  });
}

function Modal({ titulo, onFechar, children, largura = 520 }) {
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 1200, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: largura, fontFamily: font, overflow: "hidden" }}>
        <div style={{ background: "#111", color: "#fff", padding: "12px 20px", fontWeight: 800, display: "flex", justifyContent: "space-between" }}>
          <span>{titulo}</span><span onClick={onFechar} style={{ cursor: "pointer" }}>✕</span>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
      </div>
    </div>
  );
}

export default function Estoque({ cards, fases, onAbrirCard }) {
  const [itens, setItens] = useState([]);
  const [movs, setMovs] = useState([]);
  const [pessoas, setPessoas] = useState([]);
  const [codigo, setCodigo] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [sub, setSub] = useState("itens");
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [soBaixo, setSoBaixo] = useState(false);
  const [mov, setMov] = useState(null);      // { item, tipo }
  const [edit, setEdit] = useState(null);    // item ou {} para novo
  const [buscaMov, setBuscaMov] = useState("");
  const [rev, setRev] = useState(0);
  const [ficha, setFicha] = useState(null);   // id do item aberto na ficha

  const carregar = useCallback(async () => {
    setCarregando(true); setErro("");
    const [a, b, c, d] = await Promise.all([
      supabase.from("estoque_itens").select("*").order("nome"),
      supabase.from("estoque_movimentos").select("*").order("em", { ascending: false }).limit(1000),
      supabase.from("estoque_pessoas").select("*").order("nome"),
      supabase.from("estoque_config").select("codigo").eq("id", 1).maybeSingle(),
    ]);
    const e = a.error || b.error || c.error;
    if (e) setErro("Erro ao carregar o estoque: " + e.message + " (o SQL do estoque foi rodado?)");
    setItens(a.data || []); setMovs(b.data || []); setPessoas(c.data || []); setCodigo((d.data || {}).codigo || "");
    setCarregando(false);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const cardDe = (i) => (i.card_aberto_id ? (cards || []).find((c) => c.id === i.card_aberto_id) : null);
  const fimIds = useMemo(() => new Set((fases || []).filter((f) => f.final || f.cancelada || /cancel/i.test(f.label || "")).map((f) => f.id)), [fases]);
  const cardAberto = (i) => { const c = cardDe(i); return c && !fimIds.has(c.status) ? c : null; };
  const faseNome = (id) => ((fases || []).find((f) => f.id === id) || {}).label || id;

  const ativos = itens.filter((i) => i.ativo);
  const categorias = useMemo(() => [...new Set([...CATEGORIAS_ESTOQUE, ...itens.map((i) => i.categoria).filter(Boolean)])].sort(), [itens]);
  const filtrados = ativos.filter((i) => (!cat || i.categoria === cat) && (!soBaixo || nivel(i) !== "ok") &&
    (!busca.trim() || [i.nome, i.categoria, i.local_armazenamento].some((x) => (x || "").toLowerCase().includes(busca.trim().toLowerCase()))));
  const nomeItem = (id) => (itens.find((i) => i.id === id) || {}).nome || "(item removido)";
  const consumo30 = useMemo(() => {
    const lim = Date.now() - 30 * 86400000; const m = {};
    movs.filter((x) => x.tipo === "retirada" && new Date(x.em).getTime() >= lim).forEach((x) => { m[x.item_id] = (m[x.item_id] || 0) + Math.abs(Number(x.quantidade)); });
    return m;
  }, [movs]);

  function exportarCSV() {
    const linhas = [["Data", "Item", "Tipo", "Quantidade", "Saldo após", "Pessoa", "Observação", "Origem"],
      ...movs.map((x) => [new Date(x.em).toLocaleString("pt-BR"), nomeItem(x.item_id), x.tipo, x.quantidade, x.saldo_apos, x.pessoa || "", x.obs || "", x.origem])];
    const csv = "\ufeff" + linhas.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "movimentacoes_estoque.csv"; a.click();
  }

  const tile = (rot, v, cor) => (
    <div style={{ background: "#fff", borderRadius: 8, padding: "10px 16px", minWidth: 130, borderLeft: `4px solid ${cor}` }}>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 11, color: "#777" }}>{rot}</div>
    </div>
  );

  return (
    <div style={{ fontFamily: font }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        {tile("itens cadastrados", ativos.length, "#111")}
        {tile("no mínimo ou abaixo", ativos.filter((i) => nivel(i) === "baixo").length, COR.baixo)}
        {tile("zerados", ativos.filter((i) => nivel(i) === "zero").length, COR.zero)}
        {tile("retiradas nos últimos 30 dias", movs.filter((x) => x.tipo === "retirada" && Date.now() - new Date(x.em).getTime() < 30 * 86400000).length, "#1e88e5")}
      </div>
      <div style={{ display: "flex", gap: 4, marginBottom: 12, borderBottom: "2px solid #ddd" }}>
        {[["itens", "Itens"], ["movs", "Movimentações"], ["acesso", "Pessoas e acesso"]].map(([id, r]) => (
          <button key={id} onClick={() => setSub(id)} style={{ background: sub === id ? "#39DF18" : "transparent", color: "#111", border: "none", borderRadius: "6px 6px 0 0", padding: "7px 16px", fontWeight: 800, fontSize: 12, fontFamily: font, cursor: "pointer" }}>{r}</button>
        ))}
      </div>
      {erro && <div style={{ color: "#c00", marginBottom: 10 }}>{erro}</div>}
      {carregando ? <div style={{ color: "#888", padding: 30 }}>Carregando…</div> : sub === "itens" ? (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar item, categoria ou local…" style={{ ...inp, width: 260 }} />
            <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ ...inp, width: 190 }}>
              <option value="">Todas as categorias</option>{categorias.map((c) => <option key={c}>{c}</option>)}
            </select>
            <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 5 }}><input type="checkbox" checked={soBaixo} onChange={(e) => setSoBaixo(e.target.checked)} /> só no mínimo ou abaixo</label>
            <button onClick={() => setEdit({})} style={{ ...btn, background: "#39DF18", color: "#000", marginLeft: "auto" }}>＋ Novo item</button>
            <button onClick={carregar} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>↻</button>
          </div>
          {!filtrados.length ? <div style={{ color: "#888", padding: 30, background: "#fff", borderRadius: 8 }}>{ativos.length ? "Nenhum item neste filtro." : "Nenhum item cadastrado ainda. Clique em “＋ Novo item”."}</div> : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 10 }}>
              {filtrados.map((i) => {
                const n = nivel(i); const c = cardAberto(i);
                const pct = i.minimo > 0 ? Math.min(100, (Number(i.saldo) / (Number(i.minimo) * 2)) * 100) : 100;
                return (
                  <div key={i.id} onClick={() => setFicha(i.id)} title="Abrir a ficha do item" style={{ background: "#fff", borderRadius: 8, padding: 12, borderTop: `4px solid ${COR[n]}`, minWidth: 0, cursor: "pointer" }}>
                    <div style={{ display: "flex", gap: 10 }}>
                      {i.foto_path ? <img src={urlFoto(i.foto_path)} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 6, flex: "none" }} /> :
                        <div style={{ width: 56, height: 56, borderRadius: 6, background: "#eee", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", color: "#bbb", fontSize: 22 }}>▣</div>}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: 14, overflowWrap: "anywhere" }}>{i.nome}</div>
                        <div style={{ fontSize: 11, color: "#888" }}>{i.categoria || "Sem categoria"}{i.local_armazenamento ? ` · ${i.local_armazenamento}` : ""}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6, margin: "10px 0 4px" }}>
                      <span style={{ fontSize: 24, fontWeight: 800, color: COR[n] }}>{fmt(i.saldo)}</span>
                      <span style={{ fontSize: 12, color: "#666" }}>{i.unidade} · mínimo {fmt(i.minimo)}</span>
                      {consumo30[i.id] ? <span style={{ marginLeft: "auto", fontSize: 10, color: "#888" }}>{fmt(consumo30[i.id])} em 30 dias</span> : null}
                    </div>
                    <div style={{ height: 6, background: "#eee", borderRadius: 4 }}><div style={{ width: `${pct}%`, height: 6, background: COR[n], borderRadius: 4 }} /></div>
                    {c && <div onClick={() => onAbrirCard && onAbrirCard(c.id)} style={{ marginTop: 8, fontSize: 11, background: "#fff4e0", color: "#8a5a00", borderRadius: 4, padding: "4px 8px", cursor: "pointer" }}>Compra em andamento: {c.protocolo} · {faseNome(c.status)}</div>}
                    <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                      <button onClick={() => setMov({ item: i, tipo: "retirada" })} style={{ ...btn, background: "#111", color: "#39DF18" }}>Retirar</button>
                      <button onClick={() => setMov({ item: i, tipo: "entrada" })} style={{ ...btn, background: "#e8f5e9", color: "#1b5e20" }}>＋ Entrada</button>
                      <button onClick={() => setMov({ item: i, tipo: "ajuste" })} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>Contagem</button>
                      <button onClick={() => setEdit(i)} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>Editar</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : sub === "movs" ? (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input value={buscaMov} onChange={(e) => setBuscaMov(e.target.value)} placeholder="Filtrar por item ou pessoa…" style={{ ...inp, width: 260 }} />
            <button onClick={exportarCSV} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>⬇ Exportar CSV</button>
            <span style={{ fontSize: 11, color: "#888", alignSelf: "center" }}>últimas 1000 movimentações</span>
          </div>
          <div style={{ background: "#fff", borderRadius: 8, padding: 10, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead><tr style={{ color: "#888", fontSize: 10, textTransform: "uppercase", textAlign: "left" }}>
                {["Data", "Item", "Tipo", "Qtd", "Saldo após", "Pessoa", "Observação"].map((h) => <th key={h} style={{ padding: 5 }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {movs.filter((x) => { const q = buscaMov.trim().toLowerCase(); return !q || nomeItem(x.item_id).toLowerCase().includes(q) || (x.pessoa || "").toLowerCase().includes(q); }).map((x) => (
                  <tr key={x.id} style={{ borderTop: "1px solid #f0f0f0" }}>
                    <td style={{ padding: 5, whiteSpace: "nowrap" }}>{new Date(x.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td style={{ padding: 5, fontWeight: 600 }}>{nomeItem(x.item_id)}</td>
                    <td style={{ padding: 5 }}>{x.tipo === "retirada" ? "Retirada" : x.tipo === "entrada" ? "Entrada" : "Contagem/ajuste"}{x.origem === "publico" ? " · página" : ""}</td>
                    <td style={{ padding: 5, fontWeight: 800, color: Number(x.quantidade) < 0 ? "#c62828" : "#2e7d32" }}>{Number(x.quantidade) > 0 ? "+" : ""}{fmt(x.quantidade)}</td>
                    <td style={{ padding: 5 }}>{fmt(x.saldo_apos)}</td>
                    <td style={{ padding: 5 }}>{x.pessoa || "—"}</td>
                    <td style={{ padding: 5, color: "#666", overflowWrap: "anywhere" }}>{x.obs || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!movs.length && <div style={{ color: "#888", padding: 20 }}>Nenhuma movimentação ainda.</div>}
          </div>
        </>
      ) : (
        <Acesso pessoas={pessoas} codigo={codigo} onMudou={carregar} />
      )}

      {ficha && itens.find((i) => i.id === ficha) && (
        <FichaItem rev={rev} item={itens.find((i) => i.id === ficha)} cards={cards} fases={fases} onFechar={() => setFicha(null)}
          onAbrirCard={(id) => { setFicha(null); onAbrirCard && onAbrirCard(id); }}
          onMov={(tipo) => setMov({ item: itens.find((i) => i.id === ficha), tipo })} onEditar={() => setEdit(itens.find((i) => i.id === ficha))} />
      )}
      {mov && <Movimentar cards={cards} item={mov.item} tipo={mov.tipo} onFechar={() => setMov(null)} onOk={() => { setMov(null); carregar(); setRev((x) => x + 1); }} />}
      {edit && <EditarItem item={edit} categorias={categorias} onFechar={() => setEdit(null)} onOk={() => { setEdit(null); carregar(); }} />}
    </div>
  );
}

const brl = (n) => (n === null || n === undefined || n === "" || Number.isNaN(Number(n)) ? "—" : Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

function FichaItem({ item, cards, fases, rev, onFechar, onAbrirCard, onMov, onEditar }) {
  const [movs, setMovs] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [aba, setAba] = useState("compras");
  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    supabase.from("estoque_movimentos").select("*").eq("item_id", item.id).order("em", { ascending: false }).limit(1000)
      .then(({ data }) => { if (vivo) { setMovs(data || []); setCarregando(false); } });
    return () => { vivo = false; };
  }, [item.id, item.saldo, rev]);
  const entradas = movs.filter((m) => m.tipo === "entrada");
  const retiradas = movs.filter((m) => m.tipo === "retirada");
  const ajustes = movs.filter((m) => m.tipo === "ajuste");
  const totalEnt = entradas.reduce((t, m) => t + Number(m.quantidade), 0);
  const totalGasto = entradas.reduce((t, m) => t + (m.valor_unit ? Number(m.valor_unit) * Number(m.quantidade) : 0), 0);
  const qtdComValor = entradas.filter((m) => m.valor_unit).reduce((t, m) => t + Number(m.quantidade), 0);
  const precoMedio = qtdComValor > 0 ? totalGasto / qtdComValor : null;
  const totalRet = retiradas.reduce((t, m) => t + Math.abs(Number(m.quantidade)), 0);
  const ret90 = retiradas.filter((m) => Date.now() - new Date(m.em).getTime() < 90 * 86400000).reduce((t, m) => t + Math.abs(Number(m.quantidade)), 0);
  const faseNome = (id) => ((fases || []).find((f) => f.id === id) || {}).label || id;
  const cardsItem = (cards || []).filter((c) => c.estoque_item_id === item.id).sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));
  const th = { textAlign: "left", padding: 5, fontSize: 10, textTransform: "uppercase", color: "#888" };
  const td = { padding: 5, fontSize: 12, verticalAlign: "top" };
  const data = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const tile = (r, v) => (<div style={{ background: "#f4f5f7", borderRadius: 6, padding: "8px 12px", minWidth: 120 }}><div style={{ fontSize: 17, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 10, color: "#777" }}>{r}</div></div>);
  const n = nivel(item);
  return (
    <Modal titulo={`Ficha do item — ${item.nome}`} onFechar={onFechar} largura={900}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
        {item.foto_path && <img src={urlFoto(item.foto_path)} alt="" style={{ width: 90, height: 90, objectFit: "cover", borderRadius: 8 }} />}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 12, color: "#777" }}>{item.categoria || "Sem categoria"}{item.local_armazenamento ? ` · ${item.local_armazenamento}` : ""}</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: COR[n] }}>{fmt(item.saldo)} <span style={{ fontSize: 14, color: "#666", fontWeight: 600 }}>{item.unidade} em estoque · mínimo {fmt(item.minimo)}</span></div>
          <div style={{ fontSize: 12, color: "#666" }}>Fornecedor habitual: {item.fornecedor || "—"} · Preço habitual: {brl(item.preco_habitual)}</div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button onClick={() => onMov("retirada")} style={{ ...btn, background: "#111", color: "#39DF18" }}>Retirar</button>
          <button onClick={() => onMov("entrada")} style={{ ...btn, background: "#e8f5e9", color: "#1b5e20" }}>＋ Entrada</button>
          <button onClick={() => onMov("ajuste")} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>Contagem</button>
          <button onClick={onEditar} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>Editar</button>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "14px 0" }}>
        {tile("comprado (entradas)", `${fmt(totalEnt)} ${item.unidade}`)}
        {tile("total gasto (entradas com valor)", brl(totalGasto))}
        {tile("preço médio unitário", brl(precoMedio))}
        {tile("retirado no total", `${fmt(totalRet)} ${item.unidade}`)}
        {tile("consumo médio por mês (90 dias)", `${fmt(ret90 / 3)} ${item.unidade}`)}
      </div>
      <div style={{ display: "flex", gap: 4, borderBottom: "2px solid #ddd", marginBottom: 10 }}>
        {[["compras", `Compras e entradas (${entradas.length})`], ["retiradas", `Retiradas (${retiradas.length})`], ["ajustes", `Contagens (${ajustes.length})`]].map(([id, r]) => (
          <button key={id} onClick={() => setAba(id)} style={{ background: aba === id ? "#111" : "transparent", color: aba === id ? "#39DF18" : "#555", border: "none", borderRadius: "6px 6px 0 0", padding: "7px 14px", fontWeight: 800, fontSize: 12, fontFamily: font, cursor: "pointer" }}>{r}</button>
        ))}
      </div>
      {carregando ? <div style={{ color: "#888", padding: 20 }}>Carregando…</div> : aba === "compras" ? (
        <>
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "#555", marginBottom: 4 }}>Cards de compra deste item</div>
          {cardsItem.length ? (
            <div style={{ overflowX: "auto", marginBottom: 14 }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Card</th><th style={th}>Aberto em</th><th style={th}>Fase</th><th style={th}>Qtd aprovada</th><th style={th}>Valor unit.</th><th style={th}>Valor aprovado</th></tr></thead>
                <tbody>{cardsItem.map((c) => (
                  <tr key={c.id} style={{ borderTop: "1px solid #eee" }}>
                    <td style={{ ...td, fontWeight: 800, cursor: "pointer", color: "#1e88e5" }} onClick={() => onAbrirCard(c.id)}>{c.protocolo || c.mtr_id}</td>
                    <td style={td}>{data(c.criado_em)}</td><td style={td}>{faseNome(c.status)}</td>
                    <td style={td}>{c.qtd_aprovada ? `${fmt(c.qtd_aprovada)} ${item.unidade}` : "—"}</td>
                    <td style={td}>{brl(c.valor_unit_aprovado)}</td><td style={td}>{brl(c.valor_aprovado)}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          ) : <div style={{ color: "#888", fontSize: 12, marginBottom: 14 }}>Nenhum card de compra automático ainda.</div>}
          <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "#555", marginBottom: 4 }}>Entradas (recebimentos no estoque)</div>
          {entradas.length ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>Data</th><th style={th}>Qtd</th><th style={th}>Valor unit.</th><th style={th}>Total</th><th style={th}>Nota fiscal</th><th style={th}>Fornecedor</th><th style={th}>Registrado por</th><th style={th}>Obs.</th></tr></thead>
                <tbody>{entradas.map((m) => (
                  <tr key={m.id} style={{ borderTop: "1px solid #eee" }}>
                    <td style={td}>{data(m.em)}</td><td style={{ ...td, fontWeight: 800, color: "#2e7d32" }}>+{fmt(m.quantidade)}</td>
                    <td style={td}>{brl(m.valor_unit)}</td><td style={td}>{m.valor_unit ? brl(Number(m.valor_unit) * Number(m.quantidade)) : "—"}</td>
                    <td style={td}>{m.nota_fiscal || "—"}</td><td style={td}>{m.fornecedor || "—"}</td><td style={td}>{m.pessoa || "—"}</td>
                    <td style={{ ...td, color: "#666", overflowWrap: "anywhere" }}>{m.obs || ""}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          ) : <div style={{ color: "#888", fontSize: 12 }}>Nenhuma entrada registrada.</div>}
        </>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Data</th><th style={th}>{aba === "retiradas" ? "Qtd retirada" : "Variação"}</th><th style={th}>Saldo após</th><th style={th}>Pessoa</th><th style={th}>Obs.</th></tr></thead>
            <tbody>{(aba === "retiradas" ? retiradas : ajustes).map((m) => (
              <tr key={m.id} style={{ borderTop: "1px solid #eee" }}>
                <td style={td}>{data(m.em)}{m.origem === "publico" ? " · página" : ""}</td>
                <td style={{ ...td, fontWeight: 800, color: Number(m.quantidade) < 0 ? "#c62828" : "#2e7d32" }}>{Number(m.quantidade) > 0 ? "+" : ""}{fmt(m.quantidade)}</td>
                <td style={td}>{fmt(m.saldo_apos)}</td><td style={td}>{m.pessoa || "—"}</td>
                <td style={{ ...td, color: "#666", overflowWrap: "anywhere" }}>{m.obs || ""}</td>
              </tr>))}</tbody>
          </table>
          {!(aba === "retiradas" ? retiradas : ajustes).length && <div style={{ color: "#888", fontSize: 12, padding: 10 }}>Nada registrado.</div>}
        </div>
      )}
    </Modal>
  );
}

function Movimentar({ item, tipo, cards, onFechar, onOk }) {
  const [v, setV] = useState("");
  const [obs, setObs] = useState("");
  const [nf, setNf] = useState("");
  const [vu, setVu] = useState(item.preco_habitual ?? "");
  const [forn, setForn] = useState(item.fornecedor || "");
  const [cardId, setCardId] = useState(item.card_aberto_id || "");
  const cardsItem = (cards || []).filter((c) => c.estoque_item_id === item.id);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const tit = { retirada: "Retirar do estoque", entrada: "Entrada no estoque (recebimento)", ajuste: "Contagem física (define o saldo)" }[tipo];
  async function salvar() {
    setErro("");
    const n = num(v);
    if (!Number.isFinite(n) || n < 0 || (tipo !== "ajuste" && n <= 0)) { setErro("Informe uma quantidade válida."); return; }
    const valU = vu === "" ? null : num(vu);
    if (tipo === "entrada" && valU !== null && !Number.isFinite(valU)) { setErro("Valor unitário inválido."); return; }
    setOcupado(true);
    const extra = tipo === "entrada" ? { p_nf: nf.trim() || null, p_valor_unit: valU, p_fornecedor: forn.trim() || null, p_card: cardId || null } : {};
    const { data, error } = await supabase.rpc("estoque_movimentar", { p_item: item.id, p_tipo: tipo, p_valor: n, p_obs: obs.trim() || null, ...extra });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    if (data && data.card_criado) alert(`Estoque no mínimo! Foi aberto o card ${data.protocolo} em Compras Vila Madalena.`);
    onOk();
  }
  return (
    <Modal titulo={`${tit} — ${item.nome}`} onFechar={onFechar} largura={440}>
      <div style={{ fontSize: 13, color: "#555" }}>Saldo atual: <b>{fmt(item.saldo)} {item.unidade}</b></div>
      <label style={lab}>{tipo === "ajuste" ? `Quantidade contada (${item.unidade})` : `Quantidade (${item.unidade})`}</label>
      <input style={inp} value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" autoFocus />
      {tipo === "entrada" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label style={lab}>Nota fiscal (nº)</label><input style={inp} value={nf} onChange={(e) => setNf(e.target.value)} maxLength={60} /></div>
            <div><label style={lab}>Valor unitário (R$)</label><input style={inp} value={vu} onChange={(e) => setVu(e.target.value)} inputMode="decimal" /></div>
          </div>
          <label style={lab}>Fornecedor</label>
          <input style={inp} value={forn} onChange={(e) => setForn(e.target.value)} maxLength={120} />
          <label style={lab}>Compra (card) relacionada</label>
          <select style={inp} value={cardId} onChange={(e) => setCardId(e.target.value)}>
            <option value="">Nenhuma</option>
            {cardsItem.map((c) => <option key={c.id} value={c.id}>{c.protocolo} · {new Date(c.criado_em).toLocaleDateString("pt-BR")}</option>)}
          </select>
        </>
      )}
      <label style={lab}>Observação (opcional)</label>
      <input style={inp} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder={tipo === "retirada" ? "Para que foi usado" : tipo === "entrada" ? "Ex.: chegou em 2 caixas" : "Motivo da diferença"} />
      {erro && <div style={{ color: "#c00", marginTop: 10, fontSize: 13 }}>{erro}</div>}
      <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
        <button onClick={salvar} disabled={ocupado} style={{ ...btn, background: "#111", color: "#39DF18", padding: "10px 18px" }}>{ocupado ? "Salvando…" : "Confirmar"}</button>
        <button onClick={onFechar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", padding: "10px 18px" }}>Cancelar</button>
      </div>
    </Modal>
  );
}

function EditarItem({ item, categorias, onFechar, onOk }) {
  const novo = !item.id;
  const [f, setF] = useState({
    nome: item.nome || "", categoria: item.categoria || "", unidade: item.unidade || "Un", local: item.local_armazenamento || "",
    fornecedor: item.fornecedor || "", preco: item.preco_habitual ?? "", minimo: item.minimo ?? "", saldoInicial: "", ativo: item.ativo !== false,
  });
  const [foto, setFoto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  async function salvar() {
    setErro("");
    if (!f.nome.trim()) { setErro("Informe o nome do item."); return; }
    const min = f.minimo === "" ? 0 : num(f.minimo);
    if (!Number.isFinite(min) || min < 0) { setErro("Estoque mínimo inválido."); return; }
    const preco = f.preco === "" ? null : num(f.preco);
    if (preco !== null && !Number.isFinite(preco)) { setErro("Preço inválido."); return; }
    const si = f.saldoInicial === "" ? 0 : num(f.saldoInicial);
    if (novo && (!Number.isFinite(si) || si < 0)) { setErro("Saldo inicial inválido."); return; }
    setOcupado(true);
    try {
      let foto_path = item.foto_path || null;
      if (foto) {
        const blob = await redimensionar(foto);
        const caminho = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: eu } = await supabase.storage.from("estoque-fotos").upload(caminho, blob, { contentType: "image/jpeg" });
        if (eu) throw new Error("Foto: " + eu.message);
        foto_path = caminho;
      }
      const campos = {
        nome: f.nome.trim(), categoria: f.categoria.trim() || null, unidade: f.unidade.trim() || "Un", local_armazenamento: f.local.trim() || null,
        fornecedor: f.fornecedor.trim() || null, preco_habitual: preco, minimo: min, foto_path, ativo: f.ativo,
      };
      if (novo) {
        const { data, error } = await supabase.from("estoque_itens").insert(campos).select().single();
        if (error) throw new Error(error.message);
        if (si > 0) {
          const { error: e2 } = await supabase.rpc("estoque_movimentar", { p_item: data.id, p_tipo: "ajuste", p_valor: si, p_obs: "Saldo inicial" });
          if (e2) throw new Error(e2.message);
        }
      } else {
        const { error } = await supabase.from("estoque_itens").update(campos).eq("id", item.id);
        if (error) throw new Error(error.message);
      }
      onOk();
    } catch (e) { setErro(e.message); }
    setOcupado(false);
  }
  return (
    <Modal titulo={novo ? "Novo item de estoque" : `Editar — ${item.nome}`} onFechar={onFechar} largura={560}>
      <label style={{ ...lab, marginTop: 0 }}>Nome do item *</label>
      <input style={inp} value={f.nome} onChange={set("nome")} maxLength={150} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={lab}>Categoria</label>
          <input style={inp} list="cats-estoque" value={f.categoria} onChange={set("categoria")} />
          <datalist id="cats-estoque">{categorias.map((c) => <option key={c} value={c} />)}</datalist></div>
        <div><label style={lab}>Unidade de medida</label><input style={inp} value={f.unidade} onChange={set("unidade")} placeholder="Un, kg, L, chapa, m²…" /></div>
        <div><label style={lab}>Estoque mínimo (dispara a compra)</label><input style={inp} value={f.minimo} onChange={set("minimo")} inputMode="decimal" /></div>
        {novo && <div><label style={lab}>Saldo inicial</label><input style={inp} value={f.saldoInicial} onChange={set("saldoInicial")} inputMode="decimal" /></div>}
        <div><label style={lab}>Local de armazenamento</label><input style={inp} value={f.local} onChange={set("local")} placeholder="Armário 2, prateleira B…" /></div>
        <div><label style={lab}>Fornecedor habitual</label><input style={inp} value={f.fornecedor} onChange={set("fornecedor")} /></div>
        <div><label style={lab}>Preço habitual (R$ por unidade)</label><input style={inp} value={f.preco} onChange={set("preco")} inputMode="decimal" /></div>
      </div>
      <label style={lab}>Foto do item</label>
      {item.foto_path && !foto && <img src={urlFoto(item.foto_path)} alt="" style={{ width: 70, height: 70, objectFit: "cover", borderRadius: 6, display: "block", marginBottom: 6 }} />}
      <input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files[0] || null)} style={{ fontSize: 12 }} />
      {!novo && <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6, marginTop: 12 }}><input type="checkbox" checked={f.ativo} onChange={(e) => setF((p) => ({ ...p, ativo: e.target.checked }))} /> Item ativo (desmarque para tirar da lista sem perder o histórico)</label>}
      {erro && <div style={{ color: "#c00", marginTop: 10, fontSize: 13 }}>{erro}</div>}
      <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
        <button onClick={salvar} disabled={ocupado} style={{ ...btn, background: "#111", color: "#39DF18", padding: "10px 18px" }}>{ocupado ? "Salvando…" : "Salvar"}</button>
        <button onClick={onFechar} style={{ ...btn, background: "#fff", border: "1px solid #ccc", padding: "10px 18px" }}>Cancelar</button>
      </div>
    </Modal>
  );
}

function Acesso({ pessoas, codigo, onMudou }) {
  const [nome, setNome] = useState("");
  const [cod, setCod] = useState(codigo);
  const [msg, setMsg] = useState("");
  const link = `${window.location.origin}/retirada-estoque`;
  async function addPessoa() {
    if (!nome.trim()) return;
    const { error } = await supabase.from("estoque_pessoas").insert({ nome: nome.trim() });
    if (error) { setMsg(error.message); return; }
    setNome(""); onMudou();
  }
  async function alternar(p) { await supabase.from("estoque_pessoas").update({ ativo: !p.ativo }).eq("id", p.id); onMudou(); }
  async function salvarCodigo() {
    if (cod.trim().length < 4) { setMsg("O código precisa ter pelo menos 4 caracteres."); return; }
    const { error } = await supabase.from("estoque_config").update({ codigo: cod.trim() }).eq("id", 1);
    setMsg(error ? error.message : "Código salvo."); onMudou();
  }
  const caixa = { background: "#fff", borderRadius: 8, padding: 16, marginBottom: 12 };
  return (
    <div>
      <div style={caixa}>
        <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>Página de retirada (sem login)</div>
        <div style={{ fontSize: 12, color: "#666", marginBottom: 8 }}>Compartilhe este link e o código de acesso com quem retira materiais. A pessoa escolhe o nome, o item e a quantidade.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input readOnly value={link} style={{ ...inp, width: 340 }} onFocus={(e) => e.target.select()} />
          <button onClick={() => navigator.clipboard && navigator.clipboard.writeText(link).then(() => setMsg("Link copiado."))} style={{ ...btn, background: "#fff", border: "1px solid #ccc" }}>Copiar link</button>
        </div>
        <label style={lab}>Código de acesso</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={cod} onChange={(e) => setCod(e.target.value)} style={{ ...inp, width: 180 }} maxLength={30} />
          <button onClick={salvarCodigo} style={{ ...btn, background: "#111", color: "#39DF18" }}>Salvar código</button>
        </div>
        <div style={{ fontSize: 11, color: "#888", marginTop: 6 }}>Troque o código quando alguém sair da equipe.</div>
        {msg && <div style={{ fontSize: 12, color: "#2e7d32", marginTop: 6 }}>{msg}</div>}
      </div>
      <div style={caixa}>
        <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 6 }}>Pessoas que podem retirar</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <input value={nome} onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPessoa()} placeholder="Nome completo" style={{ ...inp, width: 260 }} maxLength={120} />
          <button onClick={addPessoa} style={{ ...btn, background: "#39DF18", color: "#000" }}>＋ Adicionar</button>
        </div>
        {pessoas.map((p) => (
          <div key={p.id} style={{ display: "flex", gap: 10, padding: "5px 0", borderTop: "1px solid #f0f0f0", fontSize: 13, alignItems: "center", opacity: p.ativo ? 1 : 0.5 }}>
            <span style={{ flex: 1 }}>{p.nome}</span>
            <button onClick={() => alternar(p)} style={{ ...btn, background: "#fff", border: "1px solid #ccc", padding: "3px 10px" }}>{p.ativo ? "Desativar" : "Reativar"}</button>
          </div>
        ))}
        {!pessoas.length && <div style={{ color: "#888", fontSize: 12 }}>Ninguém cadastrado. Sem pessoas na lista, a página de retirada não permite retirar.</div>}
      </div>
    </div>
  );
}
