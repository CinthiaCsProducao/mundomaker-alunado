import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { supabase } from "./supabaseClient";

const VERDE = "#39DF18";
const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";
const inp = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "2px solid #DCDDDE", borderRadius: 6, fontSize: 15, fontFamily: font, background: "#fff" };
const dt = (d) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function AcompanharSolicitacao() {
  const [qs] = useSearchParams();
  const [prot, setProt] = useState(qs.get("p") || "");
  const [email, setEmail] = useState("");
  const [res, setRes] = useState(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function buscar(ev) {
    ev.preventDefault();
    setErro(""); setRes(null); setOcupado(true);
    const { data, error } = await supabase.rpc("acompanhar_solicitacao", { p_protocolo: prot, p_email: email });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    setRes(data);
  }

  return (
    <div style={{ minHeight: "100vh", background: "#F1F2F2", fontFamily: font, color: "#111" }}>
      <div style={{ background: VERDE, padding: "22px 20px" }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>Mundo Maker · Compras Vila Madalena</div>
          <h1 style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800 }}>Acompanhar solicitação</h1>
        </div>
      </div>
      <div style={{ maxWidth: 720, margin: "20px auto", padding: "0 16px 40px" }}>
        <form onSubmit={buscar} style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16 }}>
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 4, color: "#444" }}>Protocolo</label>
          <input style={inp} value={prot} onChange={(e) => setProt(e.target.value)} placeholder="Ex.: VM-1001" />
          <label style={{ display: "block", fontSize: 12, fontWeight: 700, margin: "12px 0 4px", color: "#444" }}>E-mail usado na solicitação</label>
          <input style={inp} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {erro && <div style={{ background: "rgba(216,30,39,.1)", color: "#B3141C", borderRadius: 6, padding: "10px 12px", fontSize: 13, fontWeight: 700, marginTop: 12 }}>{erro}</div>}
          <div style={{ marginTop: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button type="submit" disabled={ocupado} style={{ background: "#111", color: "#fff", border: "none", borderRadius: 6, padding: "13px 22px", fontWeight: 800, fontSize: 14, fontFamily: font, cursor: "pointer" }}>{ocupado ? "BUSCANDO…" : "CONSULTAR"}</button>
            <Link to="/compras-vila-madalena" style={{ fontSize: 13, color: "#333" }}>Fazer nova solicitação</Link>
          </div>
        </form>

        {res && (
          <div style={{ background: "#fff", borderRadius: 8, padding: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{res.protocolo}</div>
            <div style={{ fontSize: 13, color: "#666", margin: "2px 0 10px" }}>
              Solicitado por {res.solicitante} em {dt(res.criado_em)} · {res.area} · {res.categoria} · {res.finalidade}
              {res.prazo_ideal && <> · prazo ideal: {dt(res.prazo_ideal)}</>}
            </div>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "#777" }}>Pedido</div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 14, background: "#f7f7f7", borderRadius: 6, padding: 10, margin: "4px 0 16px", overflowWrap: "anywhere" }}>{res.pedido}</div>
            {res.itens.map((it, k) => (
              <div key={k} style={{ border: "1px solid #e5e5e5", borderRadius: 8, padding: 14, marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ fontWeight: 800, overflowWrap: "anywhere", flex: 1, minWidth: 0 }}>{res.itens.length > 1 ? it.nome : "Andamento do pedido"}</div>
                  <span style={{ background: it.cancelada ? "#c62828" : it.final ? "#2e7d32" : "#111", color: it.cancelada || it.final ? "#fff" : VERDE, borderRadius: 14, padding: "4px 12px", fontSize: 12, fontWeight: 800 }}>{it.fase}</span>
                </div>
                {it.responsavel && <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>Responsável pela compra: {it.responsavel}</div>}
                <div style={{ marginTop: 10 }}>
                  {it.historico.map((h, j) => (
                    <div key={j} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, padding: "3px 0" }}>
                      <span style={{ width: 10, height: 10, borderRadius: 10, background: j === it.historico.length - 1 ? VERDE : "#bbb", marginTop: 4, flex: "none", border: "1px solid #888" }} />
                      <span style={{ fontWeight: j === it.historico.length - 1 ? 800 : 500 }}>{h.fase}</span>
                      <span style={{ marginLeft: "auto", color: "#888", fontSize: 12 }}>{dt(h.em)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
