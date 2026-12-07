import { useState } from "react";
import { supabase } from "./supabaseClient";

const VERDE = "#39DF18";
const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";

export const PROGRAMAS = ["Oficina - Quinzenal", "Oficina - Semanal", "Class - Uno", "Class - Duo", "TechLab", "PensAÍ"];
export const SEGMENTOS_OPC = ["Infantil", "Fundamental 1", "Fundamental 2", "Ensino Médio"];
const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const VAZIO = {
  vendedor_nome: "", vendedor_email: "",
  nome: "", cnpj: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "",
  contato_nome: "", contato_cargo: "", contato_email: "", contato_telefone: "",
  num_alunos: "", segmentos: [], duracao_aula: "", programa: "", validade: "",
  usa_arquitetura: "", formacao_local: "", contexto: "",
};

const S = {
  page: { minHeight: "100vh", background: "#F1F2F2", fontFamily: font, color: "#111" },
  head: { background: VERDE, padding: "22px 20px" },
  headIn: { maxWidth: 760, margin: "0 auto" },
  box: { maxWidth: 760, margin: "20px auto", padding: "0 16px 40px" },
  card: { background: "#fff", borderRadius: 8, padding: 22, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,.06)" },
  h2: { fontSize: 13, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", margin: "0 0 14px", color: "#111" },
  label: { display: "block", fontSize: 12, fontWeight: 700, margin: "12px 0 4px", color: "#444" },
  input: { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "2px solid #DCDDDE", borderRadius: 6, fontSize: 15, fontFamily: font, background: "#fff" },
  btn: { background: "#111", color: "#fff", border: "none", borderRadius: 6, padding: "13px 22px", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: font, letterSpacing: ".04em" },
  err: { background: "rgba(216,30,39,.1)", color: "#B3141C", borderRadius: 6, padding: "10px 12px", fontSize: 13, fontWeight: 700, marginTop: 12 },
  grid2: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "0 14px" },
};

const soDigitos = (v) => String(v || "").replace(/\D/g, "");
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());

function Cabecalho() {
  return (
    <div style={S.head}>
      <div style={S.headIn}>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase" }}>Mundo Maker · Facilite</div>
        <h1 style={{ margin: "6px 0 0", fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>Documento de Transição<br />Comercial para Sucesso do Cliente</h1>
      </div>
    </div>
  );
}

export default function TransicaoComercial() {
  const [codigo, setCodigo] = useState("");
  const [liberado, setLiberado] = useState(false);
  const [msgCodigo, setMsgCodigo] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [f, setF] = useState(VAZIO);
  const [ciente, setCiente] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function verificarCodigo(ev) {
    ev.preventDefault();
    setVerificando(true); setMsgCodigo("");
    const { data, error } = await supabase.rpc("validar_codigo_transicao", { p_codigo: codigo });
    setVerificando(false);
    if (error) { setMsgCodigo("Erro ao verificar. Tente novamente."); return; }
    if (data?.ok) { setLiberado(true); return; }
    setMsgCodigo(
      data?.motivo === "bloqueado" ? "Muitas tentativas incorretas. Aguarde 15 minutos."
      : data?.motivo === "nao_configurado" ? "Acesso ainda não configurado. Fale com o Sucesso do Cliente."
      : "Código incorreto."
    );
  }

  function validar() {
    if (!f.vendedor_nome.trim()) return "Informe o seu nome.";
    if (!emailOk(f.vendedor_email)) return "Informe o seu e-mail corretamente.";
    if (!f.nome.trim()) return "Informe o nome da escola.";
    if (soDigitos(f.cnpj).length !== 14) return "CNPJ deve ter 14 números.";
    if (!f.cep.trim() || !f.logradouro.trim() || !f.numero.trim() || !f.bairro.trim() || !f.cidade.trim() || !f.uf) return "Preencha o endereço completo (CEP, rua, número, bairro, cidade e UF).";
    if (!f.contato_nome.trim()) return "Informe o contato principal.";
    if (!emailOk(f.contato_email)) return "Informe o e-mail do contato principal corretamente.";
    if (soDigitos(f.contato_telefone).length < 10) return "Informe o telefone do contato principal com DDD.";
    if (!(Number(f.num_alunos) >= 1)) return "Informe o número de alunos contratados (mínimo 1).";
    if (f.segmentos.length === 0) return "Marque ao menos um segmento de ensino.";
    if (!f.duracao_aula.trim()) return "Informe a duração de aula.";
    if (!f.programa) return "Escolha o programa que a escola utilizará.";
    if (!f.usa_arquitetura.trim()) return "Informe se a escola usará o serviço de arquitetura.";
    if (!f.formacao_local) return "Informe onde será a formação.";
    if (!f.contexto.trim()) return "Descreva o contexto de negociação da escola.";
    if (!ciente) return "Marque a ciência sobre o tratamento dos dados.";
    return "";
  }

  async function enviar(ev) {
    ev.preventDefault();
    const e = validar();
    if (e) { setErro(e); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    setErro(""); setEnviando(true);
    const { data, error } = await supabase.rpc("enviar_transicao", {
      p_codigo: codigo,
      p_dados: { ...f, num_alunos: Number(f.num_alunos), consentimento: true },
    });
    setEnviando(false);
    if (error || !data?.ok) {
      const m = data?.motivo;
      setErro(
        m === "bloqueado" ? "Muitas tentativas incorretas. Aguarde 15 minutos."
        : m === "incorreto" ? "Código incorreto. Volte e confira."
        : m === "cnpj" ? "CNPJ inválido."
        : "Não foi possível enviar. Confira os campos e tente novamente."
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setEnviado(true);
    window.scrollTo({ top: 0 });
  }

  if (enviado) {
    return (
      <div style={S.page}>
        <Cabecalho />
        <div style={S.box}>
          <div style={{ ...S.card, textAlign: "center", padding: 36 }}>
            <div style={{ fontSize: 44 }}>✅</div>
            <div style={{ fontSize: 24, fontWeight: 800, margin: "8px 0" }}>Documento enviado!</div>
            <div style={{ fontSize: 14, color: "#555", marginBottom: 20 }}>O Sucesso do Cliente foi avisado e vai criar a escola na base.</div>
            <button style={S.btn} onClick={() => { setF(VAZIO); setCiente(false); setEnviado(false); }}>PREENCHER OUTRO</button>
          </div>
        </div>
      </div>
    );
  }

  if (!liberado) {
    return (
      <div style={S.page}>
        <Cabecalho />
        <div style={S.box}>
          <form onSubmit={verificarCodigo} style={S.card}>
            <h2 style={S.h2}>Acesso</h2>
            <label style={S.label}>Código de acesso do Comercial</label>
            <input style={S.input} value={codigo} onChange={(e) => setCodigo(e.target.value)} autoFocus autoComplete="off" />
            {msgCodigo && <div style={S.err}>{msgCodigo}</div>}
            <div style={{ marginTop: 16 }}>
              <button style={S.btn} disabled={verificando || !codigo.trim()}>{verificando ? "VERIFICANDO..." : "ENTRAR"}</button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const campo = (k, rotulo, extra = {}) => (
    <div>
      <label style={S.label}>{rotulo}{extra.opcional ? "" : " *"}</label>
      <input style={S.input} value={f[k]} onChange={set(k)} {...(extra.input || {})} />
    </div>
  );

  return (
    <div style={S.page}>
      <Cabecalho />
      <div style={S.box}>
        <form onSubmit={enviar} noValidate>
          {erro && <div style={{ ...S.err, marginBottom: 16 }}>{erro}</div>}

          <div style={S.card}>
            <h2 style={S.h2}>1. Quem está preenchendo</h2>
            <div style={S.grid2}>
              {campo("vendedor_nome", "Seu nome")}
              {campo("vendedor_email", "Seu e-mail", { input: { type: "email" } })}
            </div>
          </div>

          <div style={S.card}>
            <h2 style={S.h2}>2. Escola</h2>
            {campo("nome", "Nome da escola")}
            {campo("cnpj", "CNPJ", { input: { inputMode: "numeric", placeholder: "00.000.000/0000-00" } })}
            <div style={S.grid2}>
              {campo("cep", "CEP")}
              {campo("numero", "Número")}
            </div>
            {campo("logradouro", "Rua / Avenida")}
            <div style={S.grid2}>
              {campo("complemento", "Complemento", { opcional: true })}
              {campo("bairro", "Bairro")}
              {campo("cidade", "Cidade")}
              <div>
                <label style={S.label}>UF *</label>
                <select style={S.input} value={f.uf} onChange={set("uf")}>
                  <option value="">Selecione</option>
                  {UFS.map((u) => <option key={u}>{u}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div style={S.card}>
            <h2 style={S.h2}>3. Contato principal da escola</h2>
            <div style={S.grid2}>
              {campo("contato_nome", "Nome do contato")}
              {campo("contato_cargo", "Cargo", { opcional: true })}
              {campo("contato_email", "E-mail", { input: { type: "email" } })}
              {campo("contato_telefone", "Telefone", { input: { type: "tel", placeholder: "(11) 90000-0000" } })}
            </div>
          </div>

          <div style={S.card}>
            <h2 style={S.h2}>4. Contratação</h2>
            <div style={S.grid2}>
              {campo("num_alunos", "Número de alunos contratados", { input: { type: "number", min: 1, inputMode: "numeric" } })}
              {campo("duracao_aula", "Duração de aula", { input: { placeholder: "Ex.: 50 minutos" } })}
              {campo("validade", "Validade do contrato", { opcional: true, input: { type: "date" } })}
            </div>

            <label style={S.label}>Segmento de ensino * (pode marcar mais de um)</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px" }}>
              {SEGMENTOS_OPC.map((s) => (
                <label key={s} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                  <input type="checkbox" checked={f.segmentos.includes(s)}
                    onChange={() => setF((p) => ({ ...p, segmentos: p.segmentos.includes(s) ? p.segmentos.filter((x) => x !== s) : [...p.segmentos, s] }))} />
                  {s}
                </label>
              ))}
            </div>

            <label style={S.label}>Qual programa a escola utilizará? *</label>
            <div style={{ display: "grid", gap: 6 }}>
              {PROGRAMAS.map((p) => (
                <label key={p} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input type="radio" name="programa" checked={f.programa === p} onChange={() => setF((x) => ({ ...x, programa: p }))} />
                  {p}
                </label>
              ))}
            </div>

            {campo("usa_arquitetura", "Escola usará o serviço de arquitetura?", { input: { placeholder: "Sim, Não ou detalhes" } })}

            <label style={S.label}>Formação será em São Paulo (Mundo Maker) ou na escola? *</label>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
              {["São Paulo (Mundo Maker)", "Na escola"].map((o) => (
                <label key={o} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input type="radio" name="formacao" checked={f.formacao_local === o} onChange={() => setF((x) => ({ ...x, formacao_local: o }))} />
                  {o}
                </label>
              ))}
            </div>

            <label style={S.label}>Contexto de negociação da escola *</label>
            <textarea style={{ ...S.input, minHeight: 120, resize: "vertical" }} value={f.contexto} onChange={set("contexto")} maxLength={4000} />
          </div>

          <div style={S.card}>
            <label style={{ fontSize: 13, display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer", lineHeight: 1.4 }}>
              <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} style={{ marginTop: 3 }} />
              <span>Estou ciente de que estes dados (inclusive nome, e-mail e telefone de contatos da escola) serão usados pela Mundo Maker para cadastrar e atender a escola, conforme o{" "}
                <a href="/privacidade" target="_blank" rel="noreferrer" style={{ color: "#111" }}>Aviso de Privacidade</a>.</span>
            </label>
            <div style={{ marginTop: 16 }}>
              <button style={S.btn} disabled={enviando}>{enviando ? "ENVIANDO..." : "ENVIAR"}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
