import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "./supabaseClient";

const VERDE = "#39DF18";
const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";

export const AREAS_COMPRA = ["Oficina", "Produção", "Núcleo", "CS", "RH", "Marketing", "Comercial", "Predial"];
export const CATEGORIAS_COMPRA = ["Produto", "Serviço"];
export const FINALIDADES_COMPRA = ["Uso cotidiano", "Evento", "Oficina de férias", "Frete/Correio", "Estoque", "Manutenção", "Viagem"];

const S = {
  page: { minHeight: "100vh", background: "#F1F2F2", fontFamily: font, color: "#111" },
  head: { background: VERDE, padding: "22px 20px" },
  headIn: { maxWidth: 720, margin: "0 auto" },
  box: { maxWidth: 720, margin: "20px auto", padding: "0 16px 40px" },
  card: { background: "#fff", borderRadius: 8, padding: 22, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,.06)" },
  label: { display: "block", fontSize: 12, fontWeight: 700, margin: "14px 0 4px", color: "#444" },
  input: { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "2px solid #DCDDDE", borderRadius: 6, fontSize: 15, fontFamily: font, background: "#fff" },
  btn: { background: "#111", color: "#fff", border: "none", borderRadius: 6, padding: "13px 22px", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: font, letterSpacing: ".04em" },
  err: { background: "rgba(216,30,39,.1)", color: "#B3141C", borderRadius: 6, padding: "10px 12px", fontSize: 13, fontWeight: 700, marginTop: 12 },
};
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
const VAZIO = { nome: "", email: "", area: "", gestor_email: "", categoria: "", finalidade: "", prazo: "", pedido: "", l1: "", l2: "", l3: "", site: "" };

function Cabecalho() {
  return (
    <div style={S.head}>
      <div style={S.headIn}>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>Mundo Maker · Compras Vila Madalena</div>
        <h1 style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>Solicitação de compra</h1>
      </div>
    </div>
  );
}

function Escolha({ valor, opcoes, onChange }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {opcoes.map((o) => (
        <button type="button" key={o} onClick={() => onChange(o)}
          style={{ padding: "8px 14px", borderRadius: 20, border: "2px solid " + (valor === o ? "#111" : "#DCDDDE"), background: valor === o ? "#111" : "#fff", color: valor === o ? VERDE : "#333", fontWeight: 700, fontSize: 13, fontFamily: font, cursor: "pointer" }}>{o}</button>
      ))}
    </div>
  );
}

export default function SolicitacaoCompra() {
  const [f, setF] = useState(VAZIO);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [protocolo, setProtocolo] = useState("");
  const [copiado, setCopiado] = useState(false);
  const linkAcomp = `${window.location.origin}/compras-vila-madalena/acompanhar?p=${encodeURIComponent(protocolo)}`;
  function copiarLink() {
    const fim = () => { setCopiado(true); setTimeout(() => setCopiado(false), 2500); };
    if (navigator.clipboard) navigator.clipboard.writeText(linkAcomp).then(fim, () => window.prompt("Copie o link:", linkAcomp));
    else window.prompt("Copie o link:", linkAcomp);
  }
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function enviar(ev) {
    ev.preventDefault();
    setErro("");
    if (f.nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!emailOk(f.email)) return setErro("Informe um e-mail válido.");
    if (!f.area) return setErro("Escolha a área demandante.");
    if (!emailOk(f.gestor_email)) return setErro("Informe o e-mail do gestor.");
    if (!f.categoria) return setErro("Escolha a categoria.");
    if (!f.finalidade) return setErro("Escolha a finalidade.");
    if (!f.prazo) return setErro("Informe o prazo ideal de entrega.");
    if (f.pedido.trim().length < 3) return setErro("Descreva o pedido.");
    setEnviando(true);
    const { data, error } = await supabase.rpc("enviar_solicitacao_compra", {
      p_dados: {
        nome: f.nome, email: f.email, area: f.area, gestor_email: f.gestor_email, categoria: f.categoria,
        finalidade: f.finalidade, prazo: new Date(f.prazo).toISOString(), pedido: f.pedido,
        links: [f.l1, f.l2, f.l3].filter((x) => x.trim()), site: f.site,
      },
    });
    setEnviando(false);
    if (error) return setErro(error.message || "Não foi possível enviar. Tente novamente.");
    setProtocolo(data);
  }

  if (protocolo) {
    return (
      <div style={S.page}><Cabecalho />
        <div style={S.box}><div style={{ ...S.card, textAlign: "center" }}>
          <div style={{ fontSize: 40 }}>✓</div>
          <div style={{ fontSize: 20, fontWeight: 800, margin: "6px 0" }}>Solicitação enviada!</div>
          <div style={{ fontSize: 14, color: "#555" }}>Seu protocolo é</div>
          <div style={{ fontSize: 28, fontWeight: 800, margin: "6px 0 14px" }}>{protocolo}</div>
          <div style={{ fontSize: 13, color: "#777", marginBottom: 14 }}>Guarde este número: com ele você pode consultar o andamento do seu pedido quando quiser.</div>
          <div style={{ background: "#f4f5f7", borderRadius: 8, padding: 12, margin: "0 auto 18px", maxWidth: 560 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#444", marginBottom: 6 }}>Acompanhe seu pedido a qualquer momento por este link. Para consultar, informe o protocolo e o e-mail que você usou na solicitação:</div>
            <input readOnly value={linkAcomp} onFocus={(e) => e.target.select()} style={{ ...S.input, fontSize: 13, textAlign: "center" }} />
            <button type="button" onClick={copiarLink} style={{ ...S.btn, marginTop: 8, padding: "9px 16px", fontSize: 12 }}>{copiado ? "LINK COPIADO ✓" : "COPIAR LINK"}</button>
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Link to={`/compras-vila-madalena/acompanhar?p=${encodeURIComponent(protocolo)}`} style={{ ...S.btn, textDecoration: "none", display: "inline-block", background: VERDE, color: "#000" }}>ACOMPANHAR ESTA SOLICITAÇÃO</Link>
            <button style={S.btn} onClick={() => { setF(VAZIO); setProtocolo(""); }}>NOVA SOLICITAÇÃO</button>
          </div>
        </div></div>
      </div>
    );
  }

  return (
    <div style={S.page}><Cabecalho />
      <form style={S.box} onSubmit={enviar}>
        <div style={S.card}>
          <label style={{ ...S.label, marginTop: 0 }}>Seu nome *</label>
          <input style={S.input} value={f.nome} onChange={set("nome")} maxLength={120} />
          <label style={S.label}>Seu e-mail *</label>
          <input style={S.input} type="email" value={f.email} onChange={set("email")} maxLength={160} />
          <label style={S.label}>Área demandante *</label>
          <Escolha valor={f.area} opcoes={AREAS_COMPRA} onChange={(v) => setF((p) => ({ ...p, area: v }))} />
          <label style={S.label}>E-mail do gestor *</label>
          <input style={S.input} type="email" value={f.gestor_email} onChange={set("gestor_email")} maxLength={160} />
          <label style={S.label}>Categoria *</label>
          <Escolha valor={f.categoria} opcoes={CATEGORIAS_COMPRA} onChange={(v) => setF((p) => ({ ...p, categoria: v }))} />
          <label style={S.label}>Finalidade *</label>
          <Escolha valor={f.finalidade} opcoes={FINALIDADES_COMPRA} onChange={(v) => setF((p) => ({ ...p, finalidade: v }))} />
          <label style={S.label}>Prazo ideal de entrega *</label>
          <input style={S.input} type="datetime-local" value={f.prazo} onChange={set("prazo")} />
          <div style={{ fontSize: 11, color: "#777", marginTop: 4 }}>Emergencial: 1 dia útil · Material: 3 a 5 dias úteis · Serviço: 7 dias úteis · Evento: 10 dias úteis</div>
          <label style={S.label}>Pedido / especificações *</label>
          <textarea style={{ ...S.input, minHeight: 130, resize: "vertical" }} value={f.pedido} onChange={set("pedido")} maxLength={5000}
            placeholder={"QUANTIDADE - ITEM - MARCA PREFERÍVEL\nEx.: 10 - Caneta azul - BIC"} />
          <label style={S.label}>Links de referência (opcional)</label>
          {["l1", "l2", "l3"].map((k, i) => (
            <input key={k} style={{ ...S.input, marginBottom: 6 }} value={f[k]} onChange={set(k)} maxLength={500} placeholder={`Link de referência ${i + 1}`} />
          ))}
          {/* isca anti-robô: pessoas não veem este campo */}
          <input tabIndex={-1} autoComplete="off" value={f.site} onChange={set("site")} style={{ position: "absolute", left: -9999, opacity: 0, height: 0 }} aria-hidden="true" />
          {erro && <div style={S.err}>{erro}</div>}
          <div style={{ marginTop: 18, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}><button type="submit" style={{ ...S.btn, opacity: enviando ? 0.6 : 1 }} disabled={enviando}>{enviando ? "ENVIANDO…" : "ENVIAR SOLICITAÇÃO"}</button><Link to="/compras-vila-madalena/acompanhar" style={{ fontSize: 13, color: "#333" }}>Já enviei, quero acompanhar</Link></div>
        </div>
      </form>
    </div>
  );
}
