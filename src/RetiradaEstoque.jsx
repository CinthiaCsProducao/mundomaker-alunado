import { useState, useMemo } from "react";
import { supabase } from "./supabaseClient";

const VERDE = "#39DF18";
const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";
const inp = { width: "100%", boxSizing: "border-box", padding: "12px 14px", border: "2px solid #DCDDDE", borderRadius: 8, fontSize: 16, fontFamily: font, background: "#fff" };
const fmt = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const urlFoto = (p) => (p ? supabase.storage.from("estoque-fotos").getPublicUrl(p).data.publicUrl : "");

export default function RetiradaEstoque() {
  const [codigo, setCodigo] = useState("");
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pessoa, setPessoa] = useState(() => { try { return localStorage.getItem("facilite:retirante") || ""; } catch (e) { return ""; } });
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState(null);
  const [qtd, setQtd] = useState("");
  const [obs, setObs] = useState("");
  const [ok, setOk] = useState("");

  async function entrar(ev) {
    ev && ev.preventDefault();
    setErro(""); setOcupado(true);
    const { data, error } = await supabase.rpc("estoque_publico_dados", { p_codigo: codigo });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    setDados(data);
  }
  async function retirar() {
    setErro(""); setOk("");
    const n = parseFloat(String(qtd).replace(",", "."));
    if (!pessoa) { setErro("Escolha seu nome."); return; }
    if (!(n > 0)) { setErro("Informe a quantidade."); return; }
    setOcupado(true);
    const { data: r, error } = await supabase.rpc("estoque_publico_retirar", { p_codigo: codigo, p_pessoa: pessoa, p_item: sel.id, p_qtd: n, p_obs: obs.trim() || null });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    try { localStorage.setItem("facilite:retirante", pessoa); } catch (e) { /* sem armazenamento */ }
    setOk(`Retirada registrada: ${fmt(n)} ${sel.unidade} de ${sel.nome}. Saldo agora: ${fmt(r.saldo)}.`);
    setDados((d) => ({ ...d, itens: d.itens.map((i) => (i.id === sel.id ? { ...i, saldo: r.saldo } : i)) }));
    setSel(null); setQtd(""); setObs("");
  }
  const lista = useMemo(() => (dados ? dados.itens.filter((i) => !busca.trim() || [i.nome, i.categoria, i.local].some((x) => (x || "").toLowerCase().includes(busca.trim().toLowerCase()))) : []), [dados, busca]);

  const cab = (
    <div style={{ background: VERDE, padding: "18px 16px" }}>
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>Mundo Maker · Compras Vila Madalena</div>
        <div style={{ fontSize: 22, fontWeight: 800 }}>Retirada de material do estoque</div>
      </div>
    </div>
  );

  if (!dados) {
    return (
      <div style={{ minHeight: "100vh", background: "#F1F2F2", fontFamily: font }}>{cab}
        <form onSubmit={entrar} style={{ maxWidth: 640, margin: "20px auto", padding: "0 16px" }}>
          <div style={{ background: "#fff", borderRadius: 8, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Código de acesso</div>
            <input style={inp} value={codigo} onChange={(e) => setCodigo(e.target.value)} autoFocus autoComplete="off" />
            {erro && <div style={{ color: "#B3141C", fontWeight: 700, fontSize: 13, marginTop: 10 }}>{erro}</div>}
            <button type="submit" disabled={ocupado} style={{ marginTop: 14, background: "#111", color: "#fff", border: "none", borderRadius: 8, padding: "13px 22px", fontWeight: 800, fontSize: 14, fontFamily: font, cursor: "pointer" }}>{ocupado ? "ENTRANDO…" : "ENTRAR"}</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#F1F2F2", fontFamily: font }}>{cab}
      <div style={{ maxWidth: 640, margin: "16px auto", padding: "0 16px 40px" }}>
        <div style={{ background: "#fff", borderRadius: 8, padding: 16, marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Quem está retirando?</div>
          <select style={inp} value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
            <option value="">Escolha seu nome…</option>
            {dados.pessoas.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        {ok && <div style={{ background: "#e8f5e9", color: "#1b5e20", borderRadius: 8, padding: 12, fontWeight: 700, fontSize: 14, marginBottom: 12 }}>✓ {ok}</div>}
        <input style={{ ...inp, marginBottom: 12 }} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar item…" />
        {lista.map((i) => (
          <div key={i.id} onClick={() => { if (i.saldo > 0) { setSel(i); setQtd(""); setObs(""); setErro(""); setOk(""); } }}
            style={{ background: "#fff", borderRadius: 8, padding: 12, marginBottom: 8, display: "flex", gap: 12, alignItems: "center", cursor: i.saldo > 0 ? "pointer" : "default", opacity: i.saldo > 0 ? 1 : 0.5 }}>
            {i.foto ? <img src={urlFoto(i.foto)} alt="" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 6 }} /> : <div style={{ width: 54, height: 54, borderRadius: 6, background: "#eee" }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 15, overflowWrap: "anywhere" }}>{i.nome}</div>
              <div style={{ fontSize: 12, color: "#888" }}>{i.categoria || ""}{i.local ? ` · ${i.local}` : ""}</div>
            </div>
            <div style={{ textAlign: "right", fontWeight: 800 }}>{fmt(i.saldo)}<div style={{ fontSize: 11, color: "#888", fontWeight: 600 }}>{i.unidade}</div></div>
          </div>
        ))}
        {!lista.length && <div style={{ color: "#888", padding: 20 }}>Nenhum item encontrado.</div>}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: "14px 14px 0 0", width: "100%", maxWidth: 640, padding: 20, boxSizing: "border-box" }}>
            <div style={{ fontWeight: 800, fontSize: 17 }}>{sel.nome}</div>
            <div style={{ fontSize: 13, color: "#666", marginBottom: 10 }}>Em estoque: {fmt(sel.saldo)} {sel.unidade}</div>
            <input style={inp} value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="decimal" placeholder={`Quantidade (${sel.unidade})`} autoFocus />
            <input style={{ ...inp, marginTop: 8 }} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Para que vai usar? (opcional)" />
            {erro && <div style={{ color: "#B3141C", fontWeight: 700, fontSize: 13, marginTop: 10 }}>{erro}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button onClick={retirar} disabled={ocupado} style={{ flex: 1, background: "#111", color: VERDE, border: "none", borderRadius: 8, padding: 14, fontWeight: 800, fontSize: 15, fontFamily: font, cursor: "pointer" }}>{ocupado ? "REGISTRANDO…" : "CONFIRMAR RETIRADA"}</button>
              <button onClick={() => setSel(null)} style={{ background: "#fff", border: "2px solid #DCDDDE", borderRadius: 8, padding: "14px 18px", fontWeight: 800, fontFamily: font, cursor: "pointer" }}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
      {!sel && erro && <div style={{ position: "fixed", bottom: 12, left: 12, right: 12, background: "#B3141C", color: "#fff", borderRadius: 8, padding: 12, fontWeight: 700 }}>{erro}</div>}
    </div>
  );
}
