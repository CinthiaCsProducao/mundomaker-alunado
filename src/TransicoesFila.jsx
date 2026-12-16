import { useState, useEffect, useCallback } from "react";
import { supabase } from "./supabaseClient";
import { abrirPDFTransicao } from "./transicaoPdf";

const font  = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";
const fontB = "'Barlow','DIN Round Pro','Segoe UI',system-ui,sans-serif";
const VERDE = "#39DF18";
const PRETO = "#231F20";

const dig = (v) => String(v || "").replace(/\D/g, "");
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const fmtQuando = (iso) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

function Linha({ r, v }) {
  if (v === undefined || v === null || v === "") return null;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 700, fontFamily: font, letterSpacing: ".05em", textTransform: "uppercase", color: "#6D6E71" }}>{r}</div>
      <div style={{ fontSize: 14, fontFamily: fontB, fontWeight: 600, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{v}</div>
    </div>
  );
}

// Fila de "Documento de Transição" enviados pelo Comercial. Sucesso do Cliente confere e cria a escola.
export default function TransicoesFila({ escolas, onFechar, onCriar, onMudou, onAbrir }) {
  const [lista, setLista] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mostrar, setMostrar] = useState("pendente");
  const [ocupado, setOcupado] = useState(null);

  // Link público e código de acesso do formulário (o código só aparece/muda para administradores)
  const linkForm = `${window.location.origin}/comercial`;
  const [copiado, setCopiado] = useState(false);
  const [codigo, setCodigo] = useState(null);        // null = sem permissão ou carregando
  const [mostrarCod, setMostrarCod] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [novoCod, setNovoCod] = useState("");
  const [salvandoCod, setSalvandoCod] = useState(false);
  const [msgCod, setMsgCod] = useState("");

  useEffect(() => {
    supabase.rpc("obter_codigo_transicao").then(({ data, error }) => { if (!error && data) setCodigo(String(data)); });
  }, []);

  async function copiarLink() {
    try { await navigator.clipboard.writeText(linkForm); } catch (e) { window.prompt("Copie o link:", linkForm); }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  async function salvarCodigo() {
    const v = novoCod.trim();
    if (v.length < 4 || v.length > 30) { setMsgCod("O código precisa ter de 4 a 30 caracteres."); return; }
    if (!window.confirm("Trocar o código de acesso do formulário? Quem tinha o código antigo deixa de entrar.")) return;
    setSalvandoCod(true); setMsgCod("");
    const { data, error } = await supabase.rpc("trocar_codigo_transicao", { p_novo: v });
    setSalvandoCod(false);
    if (error || !data?.ok) { setMsgCod("Não foi possível trocar: " + (error?.message || "confira o código.")); return; }
    setCodigo(v); setTrocando(false); setNovoCod(""); setMostrarCod(false);
    alert("Código trocado. Avise o Comercial e atualize o POP.");
  }

  const carregar = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from("transicoes_comercial").select("*").order("criado_em", { ascending: false }).limit(200);
    if (error) alert("Não foi possível carregar a fila: " + error.message);
    setLista(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const duplicada = (d) => {
    const c = dig(d.cnpj);
    const porCnpj = c.length === 14 ? escolas.find((e) => dig(e.cnpj).includes(c)) : null;
    if (porCnpj) return { tipo: "CNPJ", escola: porCnpj };
    const n = norm(d.nome);
    const porNome = n ? escolas.find((e) => norm(e.nome) === n) : null;
    return porNome ? { tipo: "nome", escola: porNome } : null;
  };

  async function criar(t) {
    const dup = duplicada(t.dados);
    if (dup && !window.confirm(`Já existe uma escola com o mesmo ${dup.tipo}: "${dup.escola.nome}". Criar mesmo assim?`)) return;
    setOcupado(t.id);
    try {
      await onCriar(t);
      await carregar();
      if (onMudou) onMudou();
    } catch (e) {
      alert("Erro ao criar a escola: " + (e.message || "tente novamente."));
    }
    setOcupado(null);
  }

  async function recusar(t) {
    if (!window.confirm(`Marcar o envio de "${t.dados?.nome}" como recusado? Ele sai da fila, mas fica guardado.`)) return;
    setOcupado(t.id);
    const { data: s } = await supabase.auth.getSession();
    const { error } = await supabase.from("transicoes_comercial")
      .update({ status: "recusada", tratado_por: s?.session?.user?.email || null, tratado_em: new Date().toISOString() }).eq("id", t.id);
    if (error) alert("Não foi possível recusar: " + error.message);
    await carregar();
    if (onMudou) onMudou();
    setOcupado(null);
  }

  const visiveis = lista.filter((t) => mostrar === "todas" || t.status === mostrar);
  const pend = lista.filter((t) => t.status === "pendente").length;

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 clamp(16px,4vw,40px) 40px" }}>
      <div style={{ background: "#fff", borderRadius: 6, padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, fontFamily: font }}>Documentos de transição (Comercial)</h2>
          <span style={{ fontSize: 12, fontWeight: 700, fontFamily: font, color: "#6D6E71" }}>{pend} aguardando</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            {[["pendente", "Aguardando"], ["criada", "Criadas"], ["recusada", "Recusadas"], ["todas", "Todas"]].map(([k, l]) => (
              <button key={k} onClick={() => setMostrar(k)}
                style={{ background: mostrar === k ? PRETO : "#fff", color: mostrar === k ? "#fff" : PRETO, border: "2px solid " + (mostrar === k ? PRETO : "#DCDDDE"), borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>{l}</button>
            ))}
            <button onClick={onFechar} style={{ background: "none", border: "none", fontSize: 22, cursor: "pointer", color: "#6D6E71" }}>×</button>
          </div>
        </div>
        <div style={{ fontSize: 13, color: "#6D6E71", fontFamily: fontB, marginBottom: 12 }}>
          Ao criar, a escola entra na Base Escolas com os campos preenchidos e todas as respostas ficam no Histórico dela.
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: "#F1F2F2", borderRadius: 6, padding: "10px 14px", marginBottom: 16 }}>
          <span style={{ fontSize: 12, fontWeight: 800, fontFamily: font, textTransform: "uppercase", letterSpacing: ".05em", color: "#6D6E71" }}>Formulário do Comercial</span>
          <span style={{ fontSize: 13, fontFamily: fontB, fontWeight: 600, overflowWrap: "anywhere" }}>{linkForm}</span>
          <button onClick={copiarLink}
            style={{ background: copiado ? VERDE : PRETO, color: copiado ? PRETO : "#fff", border: "none", borderRadius: 6, padding: "7px 14px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>
            {copiado ? "✔ Link copiado" : "Copiar link"}
          </button>
          {codigo !== null && !trocando && (
            <>
              <span style={{ marginLeft: "auto", fontSize: 13, fontFamily: fontB }}>
                Código de acesso: <b style={{ letterSpacing: ".1em" }}>{mostrarCod ? codigo : "••••"}</b>
              </span>
              <button onClick={() => setMostrarCod(v => !v)}
                style={{ background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontSize: 12, fontWeight: 700, fontFamily: font }}>
                {mostrarCod ? "ocultar" : "mostrar"}
              </button>
              <button onClick={() => { setTrocando(true); setNovoCod(""); setMsgCod(""); }}
                style={{ background: "#fff", border: "2px solid #DCDDDE", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>
                Trocar código
              </button>
            </>
          )}
          {codigo !== null && trocando && (
            <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input value={novoCod} onChange={e => setNovoCod(e.target.value)} placeholder="Novo código (4 a 30 caracteres)" maxLength={30} autoFocus
                style={{ border: "2px solid #DCDDDE", borderRadius: 6, padding: "7px 10px", fontSize: 13, fontFamily: fontB, width: 230 }} />
              <button disabled={salvandoCod} onClick={salvarCodigo}
                style={{ background: VERDE, color: PRETO, border: "none", borderRadius: 6, padding: "7px 14px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>
                {salvandoCod ? "Salvando..." : "Salvar"}
              </button>
              <button onClick={() => { setTrocando(false); setMsgCod(""); }}
                style={{ background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontSize: 12, fontWeight: 700, fontFamily: font }}>
                cancelar
              </button>
              {msgCod && <span style={{ width: "100%", textAlign: "right", color: "#B3141C", fontSize: 12, fontWeight: 700, fontFamily: fontB }}>{msgCod}</span>}
            </div>
          )}
        </div>

        {loading && <div style={{ color: "#aaa", padding: 20 }}>Carregando...</div>}
        {!loading && visiveis.length === 0 && <div style={{ color: "#6D6E71", fontStyle: "italic", padding: 12 }}>Nenhum envio nesta lista.</div>}

        {visiveis.map((t) => {
          const d = t.dados || {};
          const dup = t.status === "pendente" ? duplicada(d) : null;
          const cor = t.status === "pendente" ? "#FFA300" : t.status === "criada" ? "#148A00" : "#D81E27";
          return (
            <div key={t.id} style={{ border: "1px solid #DCDDDE", borderLeft: `5px solid ${cor}`, borderRadius: 6, padding: 16, marginBottom: 14 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                <b style={{ fontSize: 18, fontFamily: font }}>{d.nome}</b>
                <span style={{ fontSize: 11, fontWeight: 800, fontFamily: font, textTransform: "uppercase", padding: "3px 9px", borderRadius: 999, background: cor, color: "#fff" }}>
                  {t.status === "pendente" ? "Aguardando" : t.status === "criada" ? "Escola criada" : "Recusada"}
                </span>
                <span style={{ fontSize: 12, color: "#6D6E71", fontFamily: fontB }}>
                  {fmtQuando(t.criado_em)} · por {d.vendedor_nome} {d.vendedor_email ? `(${d.vendedor_email})` : ""}
                </span>
                <button onClick={() => abrirPDFTransicao(d, t.criado_em)}
                  style={{ marginLeft: "auto", background: "#F1F2F2", border: "none", borderRadius: 6, padding: "5px 12px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>⬇ PDF</button>
              </div>

              {dup && (
                <div style={{ background: "rgba(255,163,0,.14)", color: "#8A5700", borderRadius: 6, padding: "8px 12px", fontSize: 13, fontWeight: 700, fontFamily: fontB, marginBottom: 10 }}>
                  Atenção: já existe na Base Escolas uma escola com o mesmo {dup.tipo} ("{dup.escola.nome}").
                  {onAbrir && <button onClick={() => onAbrir(dup.escola)} style={{ marginLeft: 8, background: "none", border: "none", color: "#8A5700", textDecoration: "underline", cursor: "pointer", fontWeight: 800 }}>abrir</button>}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: "12px 22px" }}>
                <Linha r="CNPJ" v={d.cnpj} />
                <Linha r="Endereço" v={[d.logradouro && `${d.logradouro}${d.numero ? ", " + d.numero : ""}${d.complemento ? " — " + d.complemento : ""}`, d.bairro, [d.cidade, d.uf].filter(Boolean).join("/"), d.cep].filter(Boolean).join(" · ")} />
                <Linha r="Contato principal da escola" v={[d.contato_nome, d.contato_cargo].filter(Boolean).join(" — ")} />
                <Linha r="E-mail do contato" v={d.contato_email} />
                <Linha r="Telefone do contato" v={d.contato_telefone} />
                <Linha r="Alunos contratados" v={d.num_alunos} />
                <Linha r="Segmento" v={(d.segmentos || []).join(", ")} />
                <Linha r="Duração de aula" v={d.duracao_aula} />
                <Linha r="Programa" v={d.programa} />
                <Linha r="Validade do contrato" v={d.validade ? new Date(d.validade + "T12:00:00").toLocaleDateString("pt-BR") : ""} />
                <Linha r="Serviço de arquitetura" v={d.usa_arquitetura} />
                <Linha r="Formação" v={d.formacao_local} />
              </div>
              <div style={{ marginTop: 12 }}><Linha r="Contexto de negociação" v={d.contexto} /></div>

              {t.status === "pendente" && (
                <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                  <button disabled={ocupado === t.id} onClick={() => criar(t)}
                    style={{ background: VERDE, color: PRETO, border: "none", borderRadius: 6, padding: "9px 18px", fontSize: 13, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>
                    {ocupado === t.id ? "Criando..." : "Criar escola na base"}
                  </button>
                  <button disabled={ocupado === t.id} onClick={() => recusar(t)}
                    style={{ background: "transparent", color: "#D81E27", border: "2px solid #D81E27", borderRadius: 6, padding: "7px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                    Recusar
                  </button>
                </div>
              )}
              {t.status !== "pendente" && (
                <div style={{ marginTop: 10, fontSize: 12, color: "#6D6E71", fontFamily: fontB }}>
                  {t.tratado_por ? `Por ${t.tratado_por}` : ""} {t.tratado_em ? `em ${fmtQuando(t.tratado_em)}` : ""}
                  {t.status === "criada" && t.escola_id && onAbrir && (
                    <button onClick={() => { const e = escolas.find((x) => String(x.id) === String(t.escola_id)); if (e) onAbrir(e); }}
                      style={{ marginLeft: 10, background: "none", border: "none", textDecoration: "underline", cursor: "pointer", fontWeight: 800 }}>abrir escola</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
