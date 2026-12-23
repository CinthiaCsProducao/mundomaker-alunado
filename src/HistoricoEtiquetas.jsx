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
    <div style={{ fontFamily: font, padding: "clamp(12px,3vw,32px)", background: "#fafafa", minHeight: "100vh" }}>
      <button onClick={onVoltar} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font }}>← Voltar ao Dashboard</button>
      <h2 style={{ margin: "8px 0 16px", color: "#111" }}>Histórico de Etiquetas</h2>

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
