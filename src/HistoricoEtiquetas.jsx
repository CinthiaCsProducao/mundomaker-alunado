import { useState, useEffect, useMemo } from "react";
import { supabase } from "./supabaseClient";

const font = "'Archivo', 'Segoe UI', sans-serif";
const TIPOS = {
  projeto: "Projeto", intro_parcial: "Introdutório parcial", etiqueta_fixa: "Etiqueta fixa",
  qrcode: "QR code", romaneio: "Romaneio", gesso: "Gesso",
};
const dataBR = (iso) => new Date(iso).toLocaleString("pt-BR");
const hoje = () => new Date().toISOString().slice(0, 10);
const inicioMes = () => hoje().slice(0, 8) + "01";

export default function HistoricoEtiquetas({ onVoltar }) {
  const [aba, setAba] = useState("historico");
  return (
    <div style={{ fontFamily: font, background: "#fafafa", minHeight: "100vh" }}>
      <div style={{ padding: "clamp(12px,3vw,32px) clamp(12px,3vw,32px) 0" }}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font }}>← Voltar ao Dashboard</button>
        <h2 style={{ margin: "8px 0 12px", color: "#111" }}>Etiquetas</h2>
        <div style={{ display: "flex", gap: 4, borderBottom: "2px solid #ddd" }}>
          {[["historico", "Histórico"], ["dashboard", "Dashboard mensal"]].map(([id, r]) => (
            <button key={id} onClick={() => setAba(id)} style={{ background: aba === id ? "#111" : "transparent", color: aba === id ? "#39DF18" : "#555", border: "none", borderRadius: "6px 6px 0 0", padding: "8px 18px", fontWeight: 800, fontSize: 13, fontFamily: font, cursor: "pointer" }}>{r}</button>
          ))}
        </div>
      </div>
      {aba === "historico" ? <ListaHistorico /> : <DashboardEtiquetas />}
    </div>
  );
}

function ListaHistorico() {
  const [lista, setLista] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [de, setDe] = useState(inicioMes());
  const [ate, setAte] = useState(hoje());
  const [operador, setOperador] = useState("");
  const [tipo, setTipo] = useState("");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCarregando(true); setErro("");
      const ini = new Date(de + "T00:00:00").toISOString();
      const fim = new Date(ate + "T23:59:59.999").toISOString();
      const { data, error } = await supabase.from("historico_etiquetas").select("*")
        .gte("criado_em", ini).lte("criado_em", fim).order("criado_em", { ascending: false }).limit(5000);
      if (!vivo) return;
      if (error) setErro("Erro ao carregar: " + error.message);
      setLista(data || []);
      setCarregando(false);
    })();
    return () => { vivo = false; };
  }, [de, ate]);

  const operadores = useMemo(() => [...new Set(lista.map(r => r.usuario_nome || r.usuario_email))].sort(), [lista]);

  const filtrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return lista.filter(r =>
      (!operador || (r.usuario_nome || r.usuario_email) === operador) &&
      (!tipo || r.tipo === tipo) &&
      (!q || (r.descricao || "").toLowerCase().includes(q) || (r.escola || "").toLowerCase().includes(q) || (r.projeto || "").toLowerCase().includes(q)));
  }, [lista, operador, tipo, busca]);

  const total = filtrada.reduce((a, r) => a + (r.quantidade_total || 0), 0);
  const porPessoa = useMemo(() => {
    const m = {};
    filtrada.forEach(r => {
      const k = r.usuario_nome || r.usuario_email;
      m[k] = m[k] || { trabalhos: 0, etiquetas: 0 };
      m[k].trabalhos += 1; m[k].etiquetas += r.quantidade_total || 0;
    });
    return Object.entries(m).sort((a, b) => b[1].etiquetas - a[1].etiquetas);
  }, [filtrada]);

  function exportarCSV() {
    const cab = ["Data/hora", "Operador", "E-mail", "Tipo", "Descrição", "Projeto", "Linha", "Escola", "Qtd. etiquetas", "Resultado", "Reimpressão", "Erro"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const linhas = filtrada.map(r => [dataBR(r.criado_em), r.usuario_nome, r.usuario_email, TIPOS[r.tipo] || r.tipo, r.descricao, r.projeto, r.linha, r.escola, r.quantidade_total, r.resultado, r.reimpressao ? "sim" : "", r.erro].map(esc).join(";"));
    const blob = new Blob(["\ufeff" + [cab.map(esc).join(";"), ...linhas].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Historico_Etiquetas_${de}_a_${ate}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }

  const inp = { padding: "7px 10px", border: "1px solid #ddd", borderRadius: 6, fontSize: 13, fontFamily: font };
  const th = { padding: "8px 12px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" };
  const td = { padding: "8px 12px", fontSize: 13, color: "#222", borderTop: "1px solid #f0f0f0" };

  return (
    <div style={{ fontFamily: font, padding: "clamp(12px,3vw,32px)" }}>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16, alignItems: "center" }}>
        <label style={{ fontSize: 12, color: "#666" }}>De <input type="date" value={de} onChange={e => setDe(e.target.value)} style={inp} /></label>
        <label style={{ fontSize: 12, color: "#666" }}>Até <input type="date" value={ate} onChange={e => setAte(e.target.value)} style={inp} /></label>
        <select value={operador} onChange={e => setOperador(e.target.value)} style={inp}>
          <option value="">Todos os operadores</option>
          {operadores.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={inp}>
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input placeholder="Buscar projeto, escola…" value={busca} onChange={e => setBusca(e.target.value)} style={{ ...inp, minWidth: 200 }} />
        <button onClick={exportarCSV} disabled={!filtrada.length} style={{ ...inp, background: "#111", color: "#39DF18", fontWeight: 700, cursor: "pointer" }}>⬇ Exportar Excel (CSV)</button>
      </div>

      {erro && <div style={{ color: "#c00", marginBottom: 12 }}>{erro}</div>}
      {carregando ? <div style={{ color: "#888" }}>Carregando…</div> : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
            <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: "10px 16px" }}>
              <div style={{ fontSize: 11, color: "#888" }}>ETIQUETAS</div><div style={{ fontSize: 24, fontWeight: 800 }}>{total.toLocaleString("pt-BR")}</div>
            </div>
            <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: "10px 16px" }}>
              <div style={{ fontSize: 11, color: "#888" }}>TRABALHOS</div><div style={{ fontSize: 24, fontWeight: 800 }}>{filtrada.length}</div>
            </div>
            <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: "10px 16px", flex: 1, minWidth: 240 }}>
              <div style={{ fontSize: 11, color: "#888", marginBottom: 4 }}>POR PESSOA</div>
              {porPessoa.length === 0 ? "—" : porPessoa.map(([n, v]) => (
                <div key={n} style={{ fontSize: 13 }}><b>{n}</b>: {v.etiquetas.toLocaleString("pt-BR")} etiquetas em {v.trabalhos} trabalhos</div>
              ))}
            </div>
          </div>

          <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr style={{ background: "#fafafa" }}>
                {["Data/hora", "Operador", "Tipo", "O que foi impresso", "Qtd.", "Resultado"].map(h => <th key={h} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {filtrada.length === 0 && <tr><td colSpan={6} style={{ ...td, textAlign: "center", color: "#aaa", padding: 32 }}>Nenhuma impressão no período.</td></tr>}
                {filtrada.map(r => (
                  <>
                    <tr key={r.id} onClick={() => setAberto(aberto === r.id ? null : r.id)} style={{ cursor: "pointer" }}>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{dataBR(r.criado_em)}</td>
                      <td style={td}>{r.usuario_nome || r.usuario_email}</td>
                      <td style={td}>{TIPOS[r.tipo] || r.tipo}</td>
                      <td style={td}>{r.descricao}{r.reimpressao ? " (reimpressão)" : ""}</td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{r.quantidade_total}</td>
                      <td style={{ ...td, color: r.resultado === "ok" ? "#1a8a00" : "#c00", fontWeight: 700 }}>{r.resultado === "ok" ? "OK" : "Erro"}</td>
                    </tr>
                    {aberto === r.id && (
                      <tr key={r.id + "d"}><td colSpan={6} style={{ ...td, background: "#fafafa", fontSize: 12 }}>
                        {(r.itens || []).map((i, k) => <div key={k}>{i.nome}: {i.quantidade}</div>)}
                        {r.erro && <div style={{ color: "#c00" }}>Erro: {r.erro}</div>}
                        <div style={{ color: "#888", marginTop: 4 }}>{r.usuario_email}{r.impressora ? ` · ${r.impressora}` : ""}</div>
                      </td></tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
          {lista.length >= 5000 && <div style={{ color: "#c60", fontSize: 12, marginTop: 8 }}>Mostrando só as 5.000 mais recentes. Reduza o período.</div>}
        </>
      )}
    </div>
  );
}

// ───────────── Dashboard mensal ─────────────
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const COLS = "tipo, projeto, linha, escola, descricao, quantidade_total, resultado, reimpressao, usuario_nome, usuario_email, criado_em";
const nomeProjeto = (r) => (r.projeto || "").trim() || (["projeto", "intro_parcial"].includes(r.tipo) ? (r.descricao || "").trim() : "") || `Sem projeto · ${TIPOS[r.tipo] || r.tipo}`;
const segunda = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const ddmm = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
const fmtN = (n) => Number(n).toLocaleString("pt-BR");

// o Supabase devolve no máximo 1000 linhas por vez: busca em páginas
async function buscarPeriodo(ini, fim) {
  const todas = [];
  for (let pag = 0; pag < 40; pag++) {
    const { data, error } = await supabase.from("historico_etiquetas").select(COLS)
      .gte("criado_em", ini.toISOString()).lt("criado_em", fim.toISOString()).order("criado_em", { ascending: true }).range(pag * 1000, pag * 1000 + 999);
    if (error) throw error;
    todas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return todas;
}

function Barras({ dados, cor = "#39DF18", max, formato = fmtN }) {
  const m = max || Math.max(1, ...dados.map((d) => d.v));
  return (
    <div>
      {dados.length === 0 && <div style={{ color: "#aaa", fontSize: 12 }}>Sem dados no período.</div>}
      {dados.map((d) => (
        <div key={d.k} style={{ display: "flex", alignItems: "center", gap: 8, margin: "4px 0", fontSize: 12 }}>
          <div title={d.k} style={{ width: 190, flex: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#333" }}>{d.k}</div>
          <div style={{ flex: 1, background: "#f0f0f0", borderRadius: 3, height: 16 }}><div style={{ width: `${(d.v / m) * 100}%`, background: cor, height: 16, borderRadius: 3, minWidth: d.v ? 2 : 0 }} /></div>
          <div style={{ width: 90, textAlign: "right", fontWeight: 700 }}>{formato(d.v)}{d.extra ? <span style={{ color: "#999", fontWeight: 400 }}> · {d.extra}</span> : null}</div>
        </div>
      ))}
    </div>
  );
}

function DashboardEtiquetas() {
  const [mes, setMes] = useState(hoje().slice(0, 7));   // AAAA-MM
  const [rows, setRows] = useState([]);
  const [anterior, setAnterior] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [tipo, setTipo] = useState("");
  const [linha, setLinha] = useState("");
  const [comReimp, setComReimp] = useState(true);

  const [ano, mm] = mes.split("-").map(Number);
  const ini = useMemo(() => new Date(ano, mm - 1, 1), [ano, mm]);
  const fim = useMemo(() => new Date(ano, mm, 1), [ano, mm]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCarregando(true); setErro("");
      try {
        const [a, b] = await Promise.all([buscarPeriodo(ini, fim), buscarPeriodo(new Date(ano, mm - 2, 1), ini)]);
        if (!vivo) return;
        setRows(a); setAnterior(b);
      } catch (e) { if (vivo) setErro("Erro ao carregar: " + e.message); }
      if (vivo) setCarregando(false);
    })();
    return () => { vivo = false; };
  }, [ini, fim, ano, mm]);

  const mover = (d) => { const x = new Date(ano, mm - 1 + d, 1); setMes(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`); };
  const linhas = useMemo(() => [...new Set(rows.map((r) => r.linha).filter(Boolean))].sort(), [rows]);
  const ok = (r) => r.resultado === "ok" && (comReimp || !r.reimpressao) && (!tipo || r.tipo === tipo) && (!linha || r.linha === linha);
  const dados = useMemo(() => rows.filter(ok), [rows, tipo, linha, comReimp]); // eslint-disable-line react-hooks/exhaustive-deps
  const dadosAnt = useMemo(() => anterior.filter(ok), [anterior, tipo, linha, comReimp]); // eslint-disable-line react-hooks/exhaustive-deps

  const soma = (l) => l.reduce((a, r) => a + (r.quantidade_total || 0), 0);
  const total = soma(dados), totalAnt = soma(dadosAnt);
  const variacao = totalAnt > 0 ? ((total - totalAnt) / totalAnt) * 100 : null;
  const erros = rows.filter((r) => r.resultado !== "ok").length;
  const reimps = rows.filter((r) => r.resultado === "ok" && r.reimpressao).length;
  const diasUsados = new Set(dados.map((r) => new Date(r.criado_em).toDateString())).size;

  // semanas (segunda a domingo) que tocam o mês
  const semanas = useMemo(() => {
    const l = []; let m = segunda(ini);
    while (m < fim) { const f = new Date(m); f.setDate(f.getDate() + 6); l.push({ chave: m.getTime(), rot: `${ddmm(m < ini ? ini : m)}–${ddmm(f >= fim ? new Date(fim.getTime() - 86400000) : f)}` }); m = new Date(m); m.setDate(m.getDate() + 7); }
    return l;
  }, [ini, fim]);
  const semanaDe = (r) => segunda(new Date(r.criado_em)).getTime();

  const porSemana = semanas.map((w) => ({ k: `Semana ${w.rot}`, v: soma(dados.filter((r) => semanaDe(r) === w.chave)) }));
  const agrupar = (fn) => { const m = {}; dados.forEach((r) => { const k = fn(r); m[k] = m[k] || { v: 0, n: 0 }; m[k].v += r.quantidade_total || 0; m[k].n += 1; }); return Object.entries(m).map(([k, x]) => ({ k, v: x.v, extra: `${x.n} trab.` })).sort((a, b) => b.v - a.v); };
  const porProjeto = useMemo(() => agrupar(nomeProjeto), [dados]); // eslint-disable-line react-hooks/exhaustive-deps
  const porTipo = useMemo(() => agrupar((r) => TIPOS[r.tipo] || r.tipo), [dados]); // eslint-disable-line react-hooks/exhaustive-deps
  const porPessoa = useMemo(() => agrupar((r) => r.usuario_nome || r.usuario_email), [dados]); // eslint-disable-line react-hooks/exhaustive-deps
  const porEscola = useMemo(() => agrupar((r) => r.escola || "").filter((x) => x.k), [dados]); // eslint-disable-line react-hooks/exhaustive-deps
  const porLinha = useMemo(() => agrupar((r) => r.linha || "").filter((x) => x.k), [dados]); // eslint-disable-line react-hooks/exhaustive-deps

  // matriz projeto × semana
  const topProj = porProjeto.slice(0, 15).map((x) => x.k);
  const matriz = topProj.map((p) => {
    const linhaP = dados.filter((r) => nomeProjeto(r) === p);
    return { p, sem: semanas.map((w) => soma(linhaP.filter((r) => semanaDe(r) === w.chave))), tot: soma(linhaP) };
  });

  function exportarMatriz() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const cab = ["Projeto", ...semanas.map((w) => `Sem ${w.rot}`), "Total"];
    const l = porProjeto.map((x) => { const linhaP = dados.filter((r) => nomeProjeto(r) === x.k); return [x.k, ...semanas.map((w) => soma(linhaP.filter((r) => semanaDe(r) === w.chave))), x.v]; });
    const blob = new Blob(["\ufeff" + [cab, ...l].map((r) => r.map(esc).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `Etiquetas_consumo_${mes}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href);
  }

  const inp = { padding: "7px 10px", border: "1px solid #ddd", borderRadius: 6, fontSize: 13, fontFamily: font };
  const caixa = { background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: 16 };
  const tit = { fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "#555", marginBottom: 10 };
  const tile = (rot, v, cor, sub) => (
    <div style={{ background: cor ? "#111" : "#fff", border: "1px solid #eee", borderRadius: 8, padding: "12px 18px", minWidth: 150 }}>
      <div style={{ fontSize: 26, fontWeight: 800, color: cor || "#111", lineHeight: 1 }}>{v}</div>
      <div style={{ fontSize: 11, color: cor ? "#39DF18" : "#888", textTransform: "uppercase", marginTop: 4 }}>{rot}</div>
      {sub && <div style={{ fontSize: 11, color: cor ? "#bbb" : "#777", marginTop: 2 }}>{sub}</div>}
    </div>
  );
  const th = { padding: "6px 8px", fontSize: 10, textTransform: "uppercase", color: "#888", textAlign: "right", whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", fontSize: 12, textAlign: "right", borderTop: "1px solid #f0f0f0" };
  const maxCel = Math.max(1, ...matriz.flatMap((m) => m.sem));

  return (
    <div style={{ padding: "clamp(12px,3vw,32px)" }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <button onClick={() => mover(-1)} style={{ ...inp, cursor: "pointer", fontWeight: 800 }}>◀</button>
        <div style={{ fontSize: 20, fontWeight: 800, minWidth: 170, textAlign: "center" }}>{MESES[mm - 1]} de {ano}</div>
        <button onClick={() => mover(1)} style={{ ...inp, cursor: "pointer", fontWeight: 800 }}>▶</button>
        <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} style={inp} />
        <select value={tipo} onChange={(e) => setTipo(e.target.value)} style={inp}>
          <option value="">Todos os tipos</option>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={linha} onChange={(e) => setLinha(e.target.value)} style={inp}>
          <option value="">Todas as linhas</option>{linhas.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <label style={{ fontSize: 12, color: "#555", display: "flex", gap: 5, alignItems: "center" }}><input type="checkbox" checked={comReimp} onChange={(e) => setComReimp(e.target.checked)} /> contar reimpressões</label>
        <button onClick={exportarMatriz} disabled={!dados.length} style={{ ...inp, background: "#111", color: "#39DF18", fontWeight: 700, cursor: "pointer" }}>⬇ Exportar consumo (CSV)</button>
      </div>
      {erro && <div style={{ color: "#c00", marginBottom: 12 }}>{erro}</div>}
      {carregando ? <div style={{ color: "#888" }}>Carregando…</div> : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
            {tile("etiquetas no mês", fmtN(total), "#39DF18", variacao === null ? "sem dados no mês anterior" : `${variacao >= 0 ? "▲" : "▼"} ${Math.abs(variacao).toFixed(0)}% vs. mês anterior (${fmtN(totalAnt)})`)}
            {tile("trabalhos de impressão", fmtN(dados.length))}
            {tile("dias com impressão", diasUsados, null, diasUsados ? `média de ${fmtN(Math.round(total / diasUsados))} etiquetas/dia` : "")}
            {tile("reimpressões", fmtN(reimps), null, dados.length ? `${Math.round((reimps / Math.max(1, rows.filter((r) => r.resultado === "ok").length)) * 100)}% dos trabalhos` : "")}
            {tile("impressões com erro", fmtN(erros), erros ? "#ff6b6b" : null)}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 12, marginBottom: 12 }}>
            <div style={caixa}><div style={tit}>Consumo por semana</div><Barras dados={porSemana} /></div>
            <div style={caixa}><div style={tit}>Por tipo de etiqueta</div><Barras dados={porTipo} cor="#1e88e5" /></div>
          </div>

          <div style={{ ...caixa, marginBottom: 12 }}>
            <div style={tit}>Consumo por projeto (top 15)</div>
            <Barras dados={porProjeto.slice(0, 15)} />
            {porProjeto.length > 15 && <div style={{ fontSize: 11, color: "#999", marginTop: 6 }}>+ {porProjeto.length - 15} projetos menores. Veja todos no CSV.</div>}
          </div>

          <div style={{ ...caixa, marginBottom: 12, overflowX: "auto" }}>
            <div style={tit}>Projeto × semana (etiquetas)</div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={{ ...th, textAlign: "left" }}>Projeto</th>{semanas.map((w) => <th key={w.chave} style={th}>{w.rot}</th>)}<th style={th}>Total</th></tr></thead>
              <tbody>
                {matriz.length === 0 && <tr><td colSpan={semanas.length + 2} style={{ ...td, textAlign: "center", color: "#aaa" }}>Sem dados no período.</td></tr>}
                {matriz.map((m) => (
                  <tr key={m.p}>
                    <td style={{ ...td, textAlign: "left", fontWeight: 600, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={m.p}>{m.p}</td>
                    {m.sem.map((v, i) => <td key={i} style={{ ...td, background: v ? `rgba(57,223,24,${0.12 + 0.55 * (v / maxCel)})` : "transparent" }}>{v ? fmtN(v) : "·"}</td>)}
                    <td style={{ ...td, fontWeight: 800 }}>{fmtN(m.tot)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 12 }}>
            <div style={caixa}><div style={tit}>Por pessoa</div><Barras dados={porPessoa} cor="#7e57c2" /></div>
            {porLinha.length > 0 && <div style={caixa}><div style={tit}>Por linha</div><Barras dados={porLinha} cor="#e08600" /></div>}
            {porEscola.length > 0 && <div style={caixa}><div style={tit}>Por escola (top 10)</div><Barras dados={porEscola.slice(0, 10)} cor="#00838f" /></div>}
          </div>
          <div style={{ fontSize: 11, color: "#999", marginTop: 12 }}>Conta só impressões concluídas (OK). As semanas vão de segunda a domingo; as das pontas do mês mostram só os dias dentro do mês.</div>
        </>
      )}
    </div>
  );
}
