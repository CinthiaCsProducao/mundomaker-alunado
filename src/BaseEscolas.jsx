// v2.1 - aba reunioes
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabaseClient";
import { mapTipo } from "./programaTipo";
import { useAssinados, auditar, caminhoDoArquivo } from "./storageSeguro";
import TransicoesFila from "./TransicoesFila";
import { abrirPDFTransicao, camposTransicao, fmtDataHora } from "./transicaoPdf";

const font = "'Figtree','Circular Std','Segoe UI',system-ui,sans-serif";
const fontB = "'Barlow','DIN Round Pro','Segoe UI',system-ui,sans-serif";

const VERDE = "#39DF18";
const PRETO = "#231F20";
const CLUSTERS = [
  ["Diamante", "#00C7F4"],
  ["Ouro", "#FFD902"],
  ["Prata", "#C7C8CA"],
  ["Bronze", "#D9822B"],
];
const CLUSTER_COLOR = Object.fromEntries(CLUSTERS);
const STATUS_OPTS = ["Ativo", "Inativo"];
const TIPO_OPTS = ["MakerLab", "MakerLab Class", "MakerLab Oficina", "TechLab", "MakerLab Oficina Inventores do Futuro"];
const IDIOMA_OPTS = ["Português", "Inglês"];
const PERIOD_OPTS = ["Semanal", "Quinzenal", "Mensal"];
const SERIES_KEYS = ["g4","ei","s1","s2","s3","s4","s5","s6","s7","s8","s9","em1","em2","em3"];
const SERIES_LABEL = { g4:"Infantil G4",ei:"Infantil G5",s1:"1º ano",s2:"2º ano",s3:"3º ano",s4:"4º ano",s5:"5º ano",s6:"6º ano",s7:"7º ano",s8:"8º ano",s9:"9º ano",em1:"1º EM",em2:"2º EM",em3:"3º EM" };

// Aniversário guardado só com dia e mês: "MM-DD". Também lê o formato antigo
// "AAAA-MM-DD" de datas já salvas.
function lerAniversario(v) {
  const m = /^(?:\d{4}-)?(\d{2})-(\d{2})$/.exec(v || "");
  if (!m) return null;
  const mes = +m[1] - 1, dia = +m[2];
  if (mes < 0 || mes > 11 || dia < 1 || dia > 31) return null;
  return { mes, dia };
}
function fmtAniversario(v) {
  const a = lerAniversario(v);
  return a ? `${String(a.dia).padStart(2,"0")}/${String(a.mes+1).padStart(2,"0")}` : "—";
}
const MESES_ANIV = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function gerarId(nome) {
  return nome.toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
}

function pendencias(s) {
  const items = [];
  const divs = (s.divergencias||[]).filter(d=>!d.conferido);
  if (divs.length) items.push(`${divs.length} divergência(s) não conferida(s)`);
  const tot = SERIES_KEYS.filter(k=>!["em1","em2","em3"].includes(k)).reduce((a,k)=>a+(Number(s.series?.[k])||0),0);
  if (s.totalInformado && tot !== Number(s.totalInformado)) items.push(`Total de alunos (${tot}) ≠ total informado (${s.totalInformado})`);
  if (s.status==="Ativo" && s.validade && new Date(s.validade)<new Date()) items.push("Contrato vencido");
  if (s.status==="Ativo" && !s.cluster) items.push("Sem cluster");
  return items;
}

// Campo de dia + mês (sem ano). Guarda o que já foi escolhido enquanto o outro
// seletor ainda está vazio, e só grava "MM-DD" quando os dois estão preenchidos.
function CampoDiaMes({ value, onChange }) {
  const inicial = lerAniversario(value);
  const [dia, setDia] = useState(inicial ? String(inicial.dia) : "");
  const [mes, setMes] = useState(inicial ? String(inicial.mes) : "");

  function mudar(d, m) {
    setDia(d); setMes(m);
    onChange(d !== "" && m !== "" ? `${String(+m + 1).padStart(2,"0")}-${String(+d).padStart(2,"0")}` : "");
  }
  const sel = { border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 10px",fontSize:14,fontFamily:fontB,textTransform:"none",letterSpacing:0,flex:1 };
  return (
    <div style={{ display:"flex",gap:8 }}>
      <select value={dia} onChange={e=>mudar(e.target.value, mes)} style={sel}>
        <option value="">Dia</option>
        {Array.from({length:31},(_,i)=>i+1).map(d=><option key={d} value={d}>{d}</option>)}
      </select>
      <select value={mes} onChange={e=>mudar(dia, e.target.value)} style={{...sel,flex:2}}>
        <option value="">Mês</option>
        {MESES_ANIV.map((n,i)=><option key={n} value={i}>{n}</option>)}
      </select>
    </div>
  );
}

// ── Modal genérico ──────────────────────────────────────────────
function Modal({ title, fields, values, onSave, onClose }) {
  const [form, setForm] = useState(() => {
    const f = {};
    fields.forEach(({ key, type, defaultValue }) => {
      f[key] = values?.[key] ?? defaultValue ?? (type==="checkbox" ? false : "");
    });
    return f;
  });

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(35,31,32,.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:999 }}>
      <div style={{ background:"#fff",borderRadius:8,width:"min(640px,94vw)",maxHeight:"90vh",display:"flex",flexDirection:"column",borderTop:`6px solid ${VERDE}` }}>
        <div style={{ padding:"20px 22px 8px",display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <div style={{ fontSize:22,fontWeight:800,fontFamily:font,textTransform:"lowercase" }}>{title}</div>
          <button onClick={onClose} style={{ background:"none",border:"none",fontSize:22,cursor:"pointer",color:"#888" }}>×</button>
        </div>
        <div style={{ padding:"8px 22px",display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,overflowY:"auto",maxHeight:"60vh" }}>
          {fields.map(({ key, label, type="text", options, full }) => (
            <label key={key} style={{ display:"flex",flexDirection:"column",gap:4,fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71", ...(full ? {gridColumn:"1/-1"} : {}) }}>
              {label}
              {type==="select" ? (
                <select value={form[key]||""} onChange={e=>setForm({...form,[key]:e.target.value})}
                  style={{ border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 10px",fontSize:14,fontFamily:fontB,textTransform:"none",letterSpacing:0 }}>
                  <option value="">—</option>
                  {options.map(o=><option key={o}>{o}</option>)}
                </select>
              ) : type==="textarea" ? (
                <textarea value={form[key]||""} onChange={e=>setForm({...form,[key]:e.target.value})}
                  style={{ border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 10px",fontSize:14,fontFamily:fontB,minHeight:80,resize:"vertical",textTransform:"none",letterSpacing:0 }}/>
              ) : type==="checkbox" ? (
                <input type="checkbox" checked={!!form[key]} onChange={e=>setForm({...form,[key]:e.target.checked})}
                  style={{ width:18,height:18,accentColor:VERDE,marginTop:4 }}/>
              ) : type==="diames" ? (
                <CampoDiaMes value={form[key]} onChange={v=>setForm(f=>({...f,[key]:v}))} />
              ) : (
                <input type={type} value={form[key]||""} onChange={e=>setForm({...form,[key]:e.target.value})}
                  style={{ border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 10px",fontSize:14,fontFamily:fontB,textTransform:"none",letterSpacing:0 }}/>
              )}
            </label>
          ))}
        </div>
        <div style={{ padding:"14px 22px 20px",display:"flex",gap:8,justifyContent:"flex-end" }}>
          <button onClick={onClose} style={{ padding:"10px 18px",border:"2px solid #DCDDDE",borderRadius:6,fontSize:14,fontFamily:font,cursor:"pointer",background:"#fff",fontWeight:700 }}>Cancelar</button>
          <button onClick={()=>onSave(form)} style={{ padding:"10px 20px",background:VERDE,border:"none",borderRadius:6,fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>Salvar</button>
        </div>
      </div>
    </div>
  );
}

// ── Confirm ──────────────────────────────────────────────────────
function Confirm({ msg, onConfirm, onClose, okLabel="Remover" }) {
  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(35,31,32,.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000 }}>
      <div style={{ background:"#fff",borderRadius:8,width:"min(400px,90vw)",padding:28,borderTop:`6px solid #D81E27` }}>
        <div style={{ fontSize:16,fontFamily:fontB,marginBottom:20 }}>{msg}</div>
        <div style={{ display:"flex",gap:8,justifyContent:"flex-end" }}>
          <button onClick={onClose} style={{ padding:"9px 16px",border:"2px solid #DCDDDE",borderRadius:6,fontSize:14,fontFamily:font,cursor:"pointer",background:"#fff",fontWeight:700 }}>Cancelar</button>
          <button onClick={onConfirm} style={{ padding:"9px 16px",background:"#D81E27",border:"none",borderRadius:6,fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer",color:"#fff" }}>{okLabel}</button>
        </div>
      </div>
    </div>
  );
}

// ── Seção de lista (Contatos, Formação, Observações) ─────────────
function ListSection({ title, items=[], fields, onAdd, onEdit, onRemove, canWrite }) {
  return (
    <div style={{ marginBottom:28 }}>
      <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12 }}>
        <h3 style={{ fontSize:20,fontWeight:800,fontFamily:font,textTransform:"lowercase",margin:0 }}>{title}</h3>
        {canWrite && <button onClick={onAdd} style={{ background:VERDE,border:"none",borderRadius:6,padding:"6px 14px",fontSize:13,fontWeight:800,fontFamily:font,cursor:"pointer" }}>+ Adicionar</button>}
      </div>
      {items.length===0 ? (
        <div style={{ color:"#6D6E71",fontStyle:"italic",fontSize:14 }}>Nenhum registro.</div>
      ) : (
        <div style={{ overflowX:"auto",border:"1px solid #DCDDDE",borderRadius:6 }}>
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:14 }}>
            <thead>
              <tr style={{ background:"#F1F2F2" }}>
                {fields.map(f=><th key={f.key} style={{ padding:"8px 12px",textAlign:"left",fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71",whiteSpace:"nowrap" }}>{f.label}</th>)}
                {canWrite && <th style={{ width:80 }}></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item,i)=>(
                <tr key={i} style={{ borderTop:"1px solid #DCDDDE" }}>
                  {fields.map(f=>(
                    <td key={f.key} style={{ padding:"8px 12px",verticalAlign:"top" }}>
                      {f.type==="checkbox" ? (item[f.key]?"✓":"—") : f.type==="diames" ? fmtAniversario(item[f.key]) : (item[f.key]||"—")}
                    </td>
                  ))}
                  {canWrite && (
                    <td style={{ padding:"4px 8px",textAlign:"right",whiteSpace:"nowrap" }}>
                      <button onClick={()=>onEdit(i)} style={{ background:"none",border:"none",cursor:"pointer",fontSize:13,fontWeight:700,fontFamily:font,color:"#6D6E71",padding:"4px 6px",borderRadius:4 }}>✏️</button>
                      <button onClick={()=>onRemove(i)} style={{ background:"none",border:"none",cursor:"pointer",fontSize:13,fontWeight:700,fontFamily:font,color:"#D81E27",padding:"4px 6px",borderRadius:4 }}>✕</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Campo de display ─────────────────────────────────────────────
function Field({ label, value }) {
  return (
    <div style={{ minWidth:0 }}>
      <dt style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71" }}>{label}</dt>
      <dd style={{ margin:"3px 0 0",fontWeight:600,overflowWrap:"anywhere",fontFamily:fontB,...(!value ? {color:"#6D6E71",fontWeight:400,fontStyle:"italic"} : {}) }}>{value||"—"}</dd>
    </div>
  );
}

// ── Alunado tab (dados ao vivo) ───────────────────────────────────
function serieParaChave(serie) {
  const s = (serie||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").trim();
  if (/(^|[^a-z0-9])g\s*4($|[^a-z0-9])|infant\D*4($|\D)/.test(s)) return "g4";   // Infantil G4
  if (/infant|^ei$|ed.*infant|^g\d/.test(s)) return "ei";                         // Infantil G5 (e nomes antigos: Ed. Infantil, EI...)
  if (/^1[º°o]?\s*(ano|serie)|^primeiro/.test(s)) return "s1";
  if (/^2[º°o]?\s*(ano|serie)|^segundo/.test(s)) return "s2";
  if (/^3[º°o]?\s*(ano|serie)|^terceiro/.test(s)) return "s3";
  if (/^4[º°o]?\s*(ano|serie)|^quarto/.test(s)) return "s4";
  if (/^5[º°o]?\s*(ano|serie)|^quinto/.test(s)) return "s5";
  if (/^6[º°o]?\s*(ano|serie)|^sexto/.test(s)) return "s6";
  if (/^7[º°o]?\s*(ano|serie)|^setimo/.test(s)) return "s7";
  if (/^8[º°o]?\s*(ano|serie)|^oitavo/.test(s)) return "s8";
  if (/^9[º°o]?\s*(ano|serie)|^nono/.test(s)) return "s9";
  if (/^1[º°o]?\s*(em|serie.*med|medio)/.test(s)) return "em1";
  if (/^2[º°o]?\s*(em|serie.*med|medio)/.test(s)) return "em2";
  if (/^3[º°o]?\s*(em|serie.*med|medio)/.test(s)) return "em3";
  return null;
}

function AlunadoTab({ escola, supabaseClient, onEditContrato, onEditMatriz }) {
  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!escola) return;
    setLoading(true);
    (async () => {
      // 1. Busca schools vinculadas
      const { data: schools } = await supabaseClient
        .from("schools").select("id").eq("escola_base_id", escola.id);
      const ids = (schools||[]).map(s=>s.id);
      if (!ids.length) { setLiveData({}); setLoading(false); return; }

      // 2. grade_classes + classes
      const [{ data: gcs }, { data: cls }] = await Promise.all([
        supabaseClient.from("grade_classes").select("id, serie").in("school_id", ids),
        supabaseClient.from("classes").select("grade_class_id, num_alunos").in("school_id", ids),
      ]);

      // 3. Agrupa num_alunos por grade_class_id
      const alunosPorGC = {};
      (cls||[]).forEach(c => { alunosPorGC[c.grade_class_id] = (alunosPorGC[c.grade_class_id]||0) + (c.num_alunos||0); });

      // 4. Soma por chave de série
      const porChave = {};
      (gcs||[]).forEach(gc => {
        const chave = serieParaChave(gc.serie);
        if (chave) porChave[chave] = (porChave[chave]||0) + (alunosPorGC[gc.id]||0);
      });
      setLiveData(porChave);
      setLoading(false);
    })();
  }, [escola, supabaseClient]);

  const series = liveData || {};
  const matriz = escola.seriesMatriz || {};
  const total = SERIES_KEYS.filter(k=>!["em1","em2","em3"].includes(k)).reduce((a,k)=>a+(series[k]||0),0);
  const totalComEM = SERIES_KEYS.reduce((a,k)=>a+(series[k]||0),0);
  const totalEM = ["em1","em2","em3"].reduce((a,k)=>a+(series[k]||0),0);
  const diff = totalComEM - (Number(escola.contratoAlunado)||0);
  const seriesComDados = SERIES_KEYS.filter(k=>(series[k]||0)>0||(matriz[k]!=null&&matriz[k]!==""));

  if (loading) return <div style={{ color:"#aaa",padding:20 }}>Carregando...</div>;

  return (
    <div>
      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12,marginBottom:20 }}>
        {[
          {label:"Infantil ao 9º", value:total},
          {label:"Ensino Médio", value:totalEM},
          {label:"Contrato", value:escola.contratoAlunado||"—"},
          {label:"Diferença", value:diff>0?"+"+diff:diff, destaque:diff!==0},
        ].map(st=>(
          <div key={st.label} style={{ background:"#F1F2F2",borderRadius:6,padding:"14px 16px" }}>
            <b style={{ fontSize:26,fontWeight:800,fontFamily:font,display:"block",color:st.destaque?"#D81E27":"#231F20" }}>{st.value}</b>
            <span style={{ fontSize:13,color:"#6D6E71",fontFamily:fontB }}>{st.label}</span>
          </div>
        ))}
      </div>
      {seriesComDados.length === 0 && !loading && (
        <div style={{ color:"#aaa",fontSize:13,marginBottom:12 }}>Nenhuma turma cadastrada vinculada a esta escola.</div>
      )}
      {seriesComDados.length > 0 && (
        <div style={{ overflowX:"auto",border:"1px solid #DCDDDE",borderRadius:6,marginBottom:12 }}>
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:14 }}>
            <thead>
              <tr style={{ background:"#F1F2F2" }}>
                {["Série","Alunos","Matriz"].map(h=>(
                  <th key={h} style={{ padding:"8px 12px",textAlign:h==="Série"?"left":"right",fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {seriesComDados.map(k=>(
                <tr key={k} style={{ borderTop:"1px solid #DCDDDE" }}>
                  <td style={{ padding:"8px 12px",fontWeight:600 }}>{SERIES_LABEL[k]}</td>
                  <td style={{ padding:"8px 12px",textAlign:"right",fontVariantNumeric:"tabular-nums" }}>{series[k]||"—"}</td>
                  <td style={{ padding:"8px 12px",textAlign:"right",color:"#6D6E71",fontVariantNumeric:"tabular-nums" }}>{matriz[k]??""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display:"flex",gap:8,justifyContent:"flex-end",flexWrap:"wrap" }}>
        <button onClick={onEditMatriz} style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"6px 14px",fontSize:13,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
          Editar Matriz
        </button>
        <button onClick={onEditContrato} style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"6px 14px",fontSize:13,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
          Editar Contrato
        </button>
      </div>
    </div>
  );
}

// ── Projetos / Links tab ─────────────────────────────────────────
function ProjetosTab({ escola, supabaseClient }) {
  const [projetos, setProjetos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [novoProj, setNovoProj] = useState({ serie:"",intro:"",envio_1:"",envio_2:"",envio_3:"" });
  const [salvando, setSalvando] = useState(false);
  const BASE_URL = window.location.origin;

  useEffect(() => {
    if (!escola) return;
    setLoading(true);
    supabaseClient.from("projetos_escola").select("*").eq("escola_id", escola.id).order("serie")
      .then(({ data }) => { setProjetos(data||[]); setLoading(false); });
  }, [escola, supabaseClient]);

  async function salvarProjeto(proj) {
    setSalvando(true);
    if (proj.id) {
      await supabaseClient.from("projetos_escola").update({ intro:proj.intro||null,envio_1:proj.envio_1||null,envio_2:proj.envio_2||null,envio_3:proj.envio_3||null }).eq("id", proj.id);
    } else {
      const { data } = await supabaseClient.from("projetos_escola").insert([{ escola_id:escola.id, serie:proj.serie, intro:proj.intro||null, envio_1:proj.envio_1||null, envio_2:proj.envio_2||null, envio_3:proj.envio_3||null }]).select().single();
      if (data) setProjetos(p=>[...p,data]);
    }
    setSalvando(false);
  }

  async function adicionarSerie() {
    if (!novoProj.serie.trim()) return;
    await salvarProjeto(novoProj);
    const { data } = await supabaseClient.from("projetos_escola").select("*").eq("escola_id", escola.id).order("serie");
    setProjetos(data||[]);
    setNovoProj({ serie:"",intro:"",envio_1:"",envio_2:"",envio_3:"" });
  }

  async function removerSerie(id) {
    await supabaseClient.from("projetos_escola").delete().eq("id", id);
    setProjetos(p=>p.filter(x=>x.id!==id));
  }

  function copiarLink(envio) {
    navigator.clipboard.writeText(`${BASE_URL}/formulario?escola=${escola.id}&envio=${envio}`);
  }

  return (
    <div>
      <div style={{ display:"flex",gap:8,marginBottom:20,flexWrap:"wrap" }}>
        {[1,2,3].map(n=>(
          <button key={n} onClick={()=>copiarLink(n)}
            style={{ background:VERDE,color:PRETO,border:"none",borderRadius:6,padding:"8px 16px",fontSize:13,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
            📋 Copiar Link {n}º Envio
          </button>
        ))}
      </div>
      {loading ? <div style={{ color:"#aaa" }}>Carregando...</div> : (
        <div style={{ overflowX:"auto",border:"1px solid #DCDDDE",borderRadius:6,marginBottom:20 }}>
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead>
              <tr style={{ background:"#F1F2F2" }}>
                {["Série","Introdutório","1º Envio","2º Envio","3º Envio",""].map((h,i)=>(
                  <th key={i} style={{ padding:"8px 12px",textAlign:"left",fontSize:10,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projetos.map((p,i)=>(
                <ProjRow key={p.id||i} proj={p} onSave={salvarProjeto} onRemove={()=>removerSerie(p.id)} salvando={salvando}/>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ background:"#F1F2F2",borderRadius:6,padding:16 }}>
        <div style={{ fontSize:11,fontWeight:700,fontFamily:font,textTransform:"uppercase",color:"#6D6E71",marginBottom:10 }}>Adicionar Série</div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr 1fr auto",gap:8 }}>
          {["Série","Introdutório","1º Envio","2º Envio","3º Envio"].map((ph,i)=>{
            const keys=["serie","intro","envio_1","envio_2","envio_3"];
            return (
              <input key={i} value={novoProj[keys[i]]} onChange={e=>setNovoProj({...novoProj,[keys[i]]:e.target.value})}
                placeholder={ph} style={{ padding:"8px 10px",border:"1.5px solid #DCDDDE",borderRadius:4,fontSize:12,fontFamily:fontB }}/>
            );
          })}
          <button onClick={adicionarSerie} disabled={!novoProj.serie.trim()}
            style={{ background:VERDE,color:PRETO,border:"none",borderRadius:4,padding:"8px 14px",fontSize:12,fontWeight:800,fontFamily:font,cursor:"pointer",whiteSpace:"nowrap" }}>
            + Adicionar
          </button>
        </div>
      </div>
    </div>
  );
}

function ProjRow({ proj, onSave, onRemove, salvando }) {
  const [vals, setVals] = useState({ intro:proj.intro||"",envio_1:proj.envio_1||"",envio_2:proj.envio_2||"",envio_3:proj.envio_3||"" });
  const [editando, setEditando] = useState(false);
  const [saved, setSaved] = useState(false);

  async function salvar() {
    await onSave({...proj,...vals});
    setEditando(false); setSaved(true);
    setTimeout(()=>setSaved(false),2000);
  }

  const inpStyle = { padding:"4px 6px",border:"1px solid #DCDDDE",borderRadius:4,fontSize:12,fontFamily:fontB,width:"100%" };

  return (
    <tr style={{ borderTop:"1px solid #DCDDDE" }}>
      <td style={{ padding:"8px 12px",fontWeight:700 }}>{proj.serie}</td>
      {["intro","envio_1","envio_2","envio_3"].map(k=>(
        <td key={k} style={{ padding:"6px 12px" }}>
          {editando
            ? <input value={vals[k]} onChange={e=>setVals({...vals,[k]:e.target.value})} style={inpStyle}/>
            : <span style={{ color:vals[k]?"#231F20":"#aaa",fontStyle:vals[k]?"normal":"italic" }}>{vals[k]||"—"}</span>
          }
        </td>
      ))}
      <td style={{ padding:"6px 8px",textAlign:"right",whiteSpace:"nowrap" }}>
        {editando ? (
          <>
            <button onClick={salvar} disabled={salvando} style={{ background:VERDE,border:"none",borderRadius:4,padding:"4px 10px",fontSize:11,fontWeight:800,fontFamily:font,cursor:"pointer",marginRight:4 }}>
              {saved?"✓":"Salvar"}
            </button>
            <button onClick={()=>setEditando(false)} style={{ background:"none",border:"1px solid #ddd",borderRadius:4,padding:"4px 8px",fontSize:11,cursor:"pointer" }}>✕</button>
          </>
        ) : (
          <>
            <button onClick={()=>setEditando(true)} style={{ background:"none",border:"none",cursor:"pointer",fontSize:13,color:"#6D6E71",padding:"4px 6px" }}>✏️</button>
            <button onClick={onRemove} style={{ background:"none",border:"none",cursor:"pointer",fontSize:13,color:"#D81E27",padding:"4px 6px" }}>✕</button>
          </>
        )}
      </td>
    </tr>
  );
}

// ── Pendências Tab ────────────────────────────────────────────────
function PendenciasTab({ escola, onSave, autor }) {
  const alertas  = pendencias(escola);           // auto-geradas pelo sistema
  const manuais  = escola.pendencias_manuais || [];
  const abertas  = manuais.filter(p => !p.concluida);
  const concluidas = manuais.filter(p => p.concluida);
  const divs     = escola.divergencias || [];

  const [showForm, setShowForm] = useState(false);
  const [titulo, setTitulo]     = useState("");
  const [descricao, setDescricao] = useState("");
  const [prazo, setPrazo]       = useState("");
  const [salvando, setSalvando] = useState(false);

  const VERDE_L = "#39DF18";
  const PRETO_L = "#231F20";

  function fmtData(str) {
    if (!str) return "";
    try { return new Date(str + "T12:00:00").toLocaleDateString("pt-BR", { day:"2-digit", month:"short", year:"numeric" }); }
    catch { return str; }
  }

  function isVencida(prazo) {
    if (!prazo) return false;
    return new Date(prazo + "T23:59:59") < new Date();
  }

  async function adicionar() {
    if (!titulo.trim()) return;
    setSalvando(true);
    const nova = {
      id:         Date.now().toString(),
      titulo:     titulo.trim(),
      descricao:  descricao.trim(),
      prazo:      prazo || null,
      criado_em:  new Date().toISOString(),
      autor:      autor || "—",
      concluida:  false,
      concluida_em:  null,
      concluida_por: null,
    };
    await onSave(escola.id, { pendencias_manuais: [...manuais, nova] });
    setTitulo(""); setDescricao(""); setPrazo(""); setShowForm(false);
    setSalvando(false);
  }

  async function concluir(id) {
    const updated = manuais.map(p =>
      p.id === id ? { ...p, concluida: true, concluida_em: new Date().toISOString(), concluida_por: autor } : p
    );
    await onSave(escola.id, { pendencias_manuais: updated });
  }

  async function reabrir(id) {
    const updated = manuais.map(p =>
      p.id === id ? { ...p, concluida: false, concluida_em: null, concluida_por: null } : p
    );
    await onSave(escola.id, { pendencias_manuais: updated });
  }

  async function remover(id) {
    await onSave(escola.id, { pendencias_manuais: manuais.filter(p => p.id !== id) });
  }

  const inpStyle = { width:"100%", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"9px 12px", fontSize:13, fontFamily:fontB, boxSizing:"border-box" };

  return (
    <div>
      {/* Alertas do sistema */}
      {alertas.length === 0 && abertas.length === 0 ? (
        <div style={{ background:"#f0fdf4", border:"1px solid #bbf7d0", borderRadius:6, padding:16, color:"#148A00", fontWeight:700, marginBottom:20 }}>
          ✓ Nenhuma pendência em aberto
        </div>
      ) : alertas.length > 0 ? (
        <div style={{ marginBottom:20 }}>
          {alertas.map((p, i) => (
            <div key={i} style={{ background:"#fef2f2", border:"1px solid #fecaca", borderRadius:6, padding:"10px 14px", color:"#D81E27", fontWeight:600, marginBottom:8 }}>
              ⚠ {p}
            </div>
          ))}
        </div>
      ) : null}

      {/* Botão nova pendência */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
        <h3 style={{ fontSize:16, fontWeight:800, fontFamily:font, textTransform:"lowercase", margin:0 }}>
          pendências manuais {abertas.length > 0 && <span style={{ background:"#D81E27", color:"#fff", borderRadius:20, padding:"2px 8px", fontSize:12, marginLeft:6 }}>{abertas.length}</span>}
        </h3>
        {!showForm && (
          <button onClick={() => setShowForm(true)}
            style={{ background:VERDE_L, color:PRETO_L, border:"none", borderRadius:6, padding:"8px 16px", fontSize:12, fontWeight:800, fontFamily:font, cursor:"pointer" }}>
            + Nova Pendência
          </button>
        )}
      </div>

      {/* Formulário */}
      {showForm && (
        <div style={{ background:"#fff", borderRadius:8, border:"1.5px solid #DCDDDE", padding:18, marginBottom:18 }}>
          <div style={{ marginBottom:12 }}>
            <label style={{ fontSize:11, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#6D6E71", display:"block", marginBottom:5 }}>Título *</label>
            <input value={titulo} onChange={e=>setTitulo(e.target.value)} placeholder="Ex: Contrato não assinado" style={inpStyle} />
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={{ fontSize:11, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#6D6E71", display:"block", marginBottom:5 }}>Descrição</label>
            <textarea value={descricao} onChange={e=>setDescricao(e.target.value)} rows={3} placeholder="Detalhes da pendência..." style={{ ...inpStyle, resize:"vertical" }} />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={{ fontSize:11, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#6D6E71", display:"block", marginBottom:5 }}>Prazo (opcional)</label>
            <input type="date" value={prazo} onChange={e=>setPrazo(e.target.value)} style={{ ...inpStyle, width:"auto" }} />
          </div>
          <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
            <button onClick={() => { setShowForm(false); setTitulo(""); setDescricao(""); setPrazo(""); }}
              style={{ background:"none", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"7px 14px", fontSize:12, fontWeight:700, fontFamily:font, cursor:"pointer" }}>
              Cancelar
            </button>
            <button onClick={adicionar} disabled={salvando || !titulo.trim()}
              style={{ background:VERDE_L, color:PRETO_L, border:"none", borderRadius:6, padding:"7px 18px", fontSize:12, fontWeight:800, fontFamily:font, cursor:"pointer", opacity:!titulo.trim()?0.5:1 }}>
              {salvando ? "Salvando..." : "Adicionar"}
            </button>
          </div>
        </div>
      )}

      {/* Abertas */}
      {abertas.length === 0 && !showForm && (
        <div style={{ color:"#aaa", fontSize:13, fontFamily:font, padding:"8px 0 20px" }}>Nenhuma pendência manual em aberto.</div>
      )}
      {abertas.map(p => (
        <div key={p.id} style={{ background:"#fff", borderRadius:8, border:`1.5px solid ${isVencida(p.prazo)?"#fecaca":"#DCDDDE"}`, marginBottom:10, padding:0, overflow:"hidden" }}>
          <div style={{ padding:"12px 16px", display:"flex", gap:12, alignItems:"flex-start" }}>
            <div style={{ width:10, height:10, borderRadius:"50%", background:isVencida(p.prazo)?"#D81E27":"#FFA300", flexShrink:0, marginTop:5 }} />
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:800, fontSize:14, fontFamily:font, color:PRETO_L }}>{p.titulo}</div>
              {p.descricao && <div style={{ fontSize:13, fontFamily:fontB, color:"#444", marginTop:4, whiteSpace:"pre-wrap" }}>{p.descricao}</div>}
              <div style={{ display:"flex", gap:12, marginTop:8, flexWrap:"wrap" }}>
                <span style={{ fontSize:11, color:"#888", fontFamily:font }}>Criado por <strong>{p.autor}</strong> em {fmtData(p.criado_em?.slice(0,10))}</span>
                {p.prazo && (
                  <span style={{ fontSize:11, fontWeight:700, fontFamily:font, color:isVencida(p.prazo)?"#D81E27":"#888" }}>
                    {isVencida(p.prazo) ? "⚠ Vencido em " : "Prazo: "}{fmtData(p.prazo)}
                  </span>
                )}
              </div>
            </div>
            <div style={{ display:"flex", gap:6, flexShrink:0 }}>
              <button onClick={() => concluir(p.id)}
                style={{ background:VERDE_L, color:PRETO_L, border:"none", borderRadius:6, padding:"6px 14px", fontSize:12, fontWeight:800, fontFamily:font, cursor:"pointer" }}>
                ✓ Concluir
              </button>
              <button onClick={() => remover(p.id)}
                style={{ background:"none", border:"1px solid #fecaca", color:"#D81E27", borderRadius:6, padding:"6px 10px", fontSize:12, cursor:"pointer" }}>
                ✕
              </button>
            </div>
          </div>
        </div>
      ))}

      {/* Histórico (concluídas) */}
      {concluidas.length > 0 && (
        <div style={{ marginTop:28 }}>
          <h3 style={{ fontSize:15, fontWeight:800, fontFamily:font, textTransform:"lowercase", margin:"0 0 12px", color:"#888" }}>
            histórico de concluídas ({concluidas.length})
          </h3>
          {[...concluidas].reverse().map(p => (
            <div key={p.id} style={{ background:"#f9f9f9", borderRadius:8, border:"1px solid #e8e8e8", marginBottom:8, padding:"10px 16px", display:"flex", gap:12, alignItems:"flex-start", opacity:0.8 }}>
              <div style={{ width:10, height:10, borderRadius:"50%", background:VERDE_L, flexShrink:0, marginTop:5 }} />
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700, fontSize:13, fontFamily:font, color:"#555", textDecoration:"line-through" }}>{p.titulo}</div>
                {p.descricao && <div style={{ fontSize:12, fontFamily:fontB, color:"#888", marginTop:2 }}>{p.descricao}</div>}
                <div style={{ fontSize:11, color:"#aaa", fontFamily:font, marginTop:4 }}>
                  Concluída por <strong style={{ color:"#666" }}>{p.concluida_por}</strong> em {fmtData(p.concluida_em?.slice(0,10))}
                </div>
              </div>
              <button onClick={() => reabrir(p.id)} title="Reabrir pendência"
                style={{ background:"none", border:"1px solid #DCDDDE", borderRadius:6, padding:"4px 10px", fontSize:11, color:"#888", cursor:"pointer", flexShrink:0 }}>
                Reabrir
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Divergências do sistema */}
      {divs.length > 0 && (
        <div style={{ marginTop:28 }}>
          <h3 style={{ fontSize:15, fontWeight:800, fontFamily:font, textTransform:"lowercase", margin:"0 0 12px" }}>divergências detectadas</h3>
          <div style={{ overflowX:"auto", border:"1px solid #DCDDDE", borderRadius:6 }}>
            <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
              <thead>
                <tr style={{ background:"#F1F2F2" }}>
                  {["Campo","Cadastro","Matriz","Órbita","Conferido"].map(h=>(
                    <th key={h} style={{ padding:"7px 12px", textAlign:"left", fontSize:10, fontWeight:700, fontFamily:font, letterSpacing:".05em", textTransform:"uppercase", color:"#6D6E71" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {divs.map((d, i) => (
                  <tr key={i} style={{ borderTop:"1px solid #DCDDDE" }}>
                    <td style={{ padding:"7px 12px", fontWeight:600 }}>{d.campo}</td>
                    <td style={{ padding:"7px 12px" }}>{d.cadastro||"—"}</td>
                    <td style={{ padding:"7px 12px" }}>{d.matriz||"—"}</td>
                    <td style={{ padding:"7px 12px" }}>{d.orbita||"—"}</td>
                    <td style={{ padding:"7px 12px" }}>
                      <input type="checkbox" checked={!!d.conferido} onChange={async e => {
                        const newDivs = [...divs];
                        newDivs[i] = { ...d, conferido: e.target.checked };
                        await onSave(escola.id, { divergencias: newDivs });
                      }} style={{ accentColor:VERDE_L }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Histórico Tab ─────────────────────────────────────────────────
async function baixarArquivo(url, nome) {
  try {
    const res  = await fetch(url);
    const blob = await res.blob();
    const a    = document.createElement("a");
    a.href     = URL.createObjectURL(blob);
    a.download = nome || "arquivo";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  } catch {
    window.open(url, "_blank");
  }
}

function HistoricoTab({ escola, supabaseClient, autor, onSave }) {
  const [texto, setTexto]       = useState("");
  const [midias, setMidias]     = useState([]); // [{file, preview, tipo}]
  const [docs, setDocs]         = useState([]); // [{file}]
  const [salvando, setSalvando] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [expandImg, setExpandImg] = useState(null); // { url, nome }
  const midiaRef = useRef();
  const docRef   = useRef();
  const [editKey, setEditKey]       = useState(null);   // publicação em edição
  const [textoEdit, setTextoEdit]   = useState("");
  const [rmMidia, setRmMidia]       = useState([]);     // posições dos anexos a remover
  const [rmDocs, setRmDocs]         = useState([]);
  const [salvandoEdit, setSalvandoEdit] = useState(false);
  const [novasMidias, setNovasMidias] = useState([]);   // anexos novos na edição: [{file, preview, tipo}]
  const [novosDocs, setNovosDocs]     = useState([]);   // [{file}]
  const midiaEditRef = useRef();
  const docEditRef   = useRef();
  const chaveDe = (p) => p.id || `${p.criado_em || p.data || ""}|${(p.texto || "").slice(0, 30)}`;

  const postsBrutos = [...(escola.observacoes || [])].sort((a, b) => {
    const da = a.criado_em || a.data || "";
    const db = b.criado_em || b.data || "";
    return db.localeCompare(da);
  });
  const posts = useAssinados(postsBrutos);

  function addMidia(e) {
    Array.from(e.target.files).forEach(file => {
      const tipo    = file.type.startsWith("video") ? "video" : "image";
      const preview = URL.createObjectURL(file);
      setMidias(m => [...m, { file, preview, tipo }]);
    });
    e.target.value = "";
  }

  function addDocs(e) {
    const novos = Array.from(e.target.files).map(f => ({ file: f }));
    setDocs(d => [...d, ...novos]);
    e.target.value = "";
  }

  async function uploadFile(file, pasta) {
    const ext  = file.name.split(".").pop().toLowerCase();
    const path = `${escola.id}/${pasta}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabaseClient.storage.from("historico-escola").upload(path, file);
    if (error) throw new Error(error.message);
    const { data: { publicUrl } } = supabaseClient.storage.from("historico-escola").getPublicUrl(path);
    return publicUrl;
  }

  async function publicar() {
    if (!texto.trim() && midias.length === 0 && docs.length === 0) return;
    setSalvando(true);
    try {
      const midiaUp = [];
      for (const m of midias) {
        const url = await uploadFile(m.file, "midia");
        midiaUp.push({ nome: m.file.name, url, tipo: m.tipo });
      }
      const docsUp = [];
      for (const d of docs) {
        const url = await uploadFile(d.file, "docs");
        docsUp.push({ nome: d.file.name, url, tipo: d.file.name.split(".").pop().toLowerCase() });
      }
      const post = {
        id:         Date.now().toString(),
        data:       new Date().toISOString().slice(0, 10),
        criado_em:  new Date().toISOString(),
        autor:      autor || "—",
        texto:      texto.trim(),
        midia:      midiaUp,
        documentos: docsUp,
      };
      await onSave(escola.id, { observacoes: [...(escola.observacoes || []), post] });
      setTexto(""); setMidias([]); setDocs([]); setShowForm(false);
    } catch (err) {
      alert("Erro ao publicar: " + (err.message || "Tente novamente."));
    }
    setSalvando(false);
  }

  function iniciarEdicao(post) {
    setEditKey(chaveDe(post)); setTextoEdit(post.texto || ""); setRmMidia([]); setRmDocs([]); setNovasMidias([]); setNovosDocs([]);
  }

  async function salvarEdicao(post) {
    const key = chaveDe(post);
    const original = (escola.observacoes || []).find(p => chaveDe(p) === key);
    if (!original) { alert("Publicação não encontrada. Atualize a página."); return; }
    const midiaMantida = (original.midia || []).filter((_, j) => !rmMidia.includes(j));
    const docsMantidos = (original.documentos || []).filter((_, j) => !rmDocs.includes(j));
    if (!textoEdit.trim() && midiaMantida.length + novasMidias.length === 0 && docsMantidos.length + novosDocs.length === 0) { alert("A publicação não pode ficar vazia."); return; }
    setSalvandoEdit(true);
    try {
      const midiaNova = [];
      for (const m of novasMidias) {
        const url = await uploadFile(m.file, "midia");
        midiaNova.push({ nome: m.file.name, url, tipo: m.tipo });
      }
      const docsNovos = [];
      for (const d of novosDocs) {
        const url = await uploadFile(d.file, "docs");
        docsNovos.push({ nome: d.file.name, url, tipo: d.file.name.split(".").pop().toLowerCase() });
      }
      const midiaFica = [...midiaMantida, ...midiaNova];
      const docsFica  = [...docsMantidos, ...docsNovos];
      const novas = (escola.observacoes || []).map(p => chaveDe(p) !== key ? p : {
        ...p, texto: textoEdit.trim(), midia: midiaFica, documentos: docsFica,
        editado_em: new Date().toISOString(), editado_por: autor || "—",
      });
      await onSave(escola.id, { observacoes: novas });
      // apaga do armazenamento os anexos removidos (melhor esforço)
      const caminhos = [
        ...(original.midia || []).filter((_, j) => rmMidia.includes(j)),
        ...(original.documentos || []).filter((_, j) => rmDocs.includes(j)),
      ].map(a => caminhoDoArquivo("historico-escola", a.url)).filter(Boolean);
      if (caminhos.length > 0) await supabaseClient.storage.from("historico-escola").remove(caminhos);
      auditar("editar_historico", "base_escolas", escola.id);
      setEditKey(null);
    } catch (err) {
      alert("Erro ao salvar: " + (err.message || "Tente novamente."));
    }
    setSalvandoEdit(false);
  }

  function iconeDoc(tipo) {
    if (tipo === "pdf") return "📄";
    if (["doc","docx"].includes(tipo)) return "📝";
    if (["xls","xlsx"].includes(tipo)) return "📊";
    return "📎";
  }

  function fmtData(str) {
    if (!str) return "";
    try {
      return new Date(str).toLocaleDateString("pt-BR", { day:"2-digit", month:"long", year:"numeric" });
    } catch { return str; }
  }

  const VERDE_LOCAL = "#39DF18";
  const PRETO_LOCAL = "#231F20";

  return (
    <div>
      {/* Botão abrir formulário */}
      {!showForm && (
        <button onClick={() => setShowForm(true)}
          style={{ background: VERDE_LOCAL, color: PRETO_LOCAL, border: "none", borderRadius: 6, padding: "10px 20px", fontSize: 13, fontWeight: 800, fontFamily: font, cursor: "pointer", marginBottom: 20 }}>
          + Nova Publicação
        </button>
      )}

      {/* Formulário nova publicação */}
      {showForm && (
        <div style={{ background: "#fff", borderRadius: 10, border: "1.5px solid #DCDDDE", padding: 20, marginBottom: 20 }}>
          <textarea
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Escreva o relato, observação ou atualização..."
            rows={4}
            style={{ width: "100%", border: "1.5px solid #DCDDDE", borderRadius: 6, padding: "10px 12px", fontSize: 14, fontFamily: fontB, resize: "vertical", boxSizing: "border-box" }}
          />

          {/* Preview mídias */}
          {midias.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "12px 0" }}>
              {midias.map((m, i) => (
                <div key={i} style={{ position: "relative" }}>
                  {m.tipo === "image"
                    ? <img src={m.preview} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 6 }} />
                    : <video src={m.preview} style={{ width: 120, height: 80, objectFit: "cover", borderRadius: 6 }} />
                  }
                  <button onClick={() => setMidias(mm => mm.filter((_, j) => j !== i))}
                    style={{ position: "absolute", top: -6, right: -6, background: "#D81E27", color: "#fff", border: "none", borderRadius: "50%", width: 18, height: 18, fontSize: 10, cursor: "pointer", lineHeight: "18px", textAlign: "center", padding: 0 }}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Preview docs */}
          {docs.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "8px 0" }}>
              {docs.map((d, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, background: "#F1F2F2", borderRadius: 4, padding: "5px 10px", fontSize: 12, fontFamily: font }}>
                  <span>{iconeDoc(d.file.name.split(".").pop().toLowerCase())}</span>
                  <span style={{ maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.file.name}</span>
                  <button onClick={() => setDocs(dd => dd.filter((_, j) => j !== i))}
                    style={{ background: "none", border: "none", color: "#D81E27", cursor: "pointer", padding: 0, fontSize: 14, lineHeight: 1 }}>✕</button>
                </div>
              ))}
            </div>
          )}

          {/* Inputs ocultos */}
          <input ref={midiaRef} type="file" accept="image/*,video/*" multiple onChange={addMidia} style={{ display: "none" }} />
          <input ref={docRef}   type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" multiple onChange={addDocs} style={{ display: "none" }} />

          {/* Ações */}
          <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={() => midiaRef.current.click()}
              style={{ background: "#F1F2F2", border: "none", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              📷 Foto / Vídeo
            </button>
            <button onClick={() => docRef.current.click()}
              style={{ background: "#F1F2F2", border: "none", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              📎 Documento
            </button>
            <div style={{ flex: 1 }} />
            <button onClick={() => { setShowForm(false); setTexto(""); setMidias([]); setDocs([]); }}
              style={{ background: "none", border: "1.5px solid #DCDDDE", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              Cancelar
            </button>
            <button onClick={publicar} disabled={salvando || (!texto.trim() && midias.length === 0 && docs.length === 0)}
              style={{ background: VERDE_LOCAL, color: PRETO_LOCAL, border: "none", borderRadius: 6, padding: "8px 20px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer", opacity: (!texto.trim() && midias.length === 0 && docs.length === 0) ? 0.5 : 1 }}>
              {salvando ? "Publicando..." : "Publicar"}
            </button>
          </div>
        </div>
      )}

      {/* Lista de posts */}
      {posts.length === 0 && !showForm && (
        <div style={{ color: "#aaa", fontSize: 14, fontFamily: font, padding: "20px 0" }}>Nenhum registro no histórico ainda.</div>
      )}
      {posts.map((post, i) => (
        <div key={post.id || i} style={{ background: "#fff", borderRadius: 10, border: "1px solid #DCDDDE", marginBottom: 14, overflow: "hidden" }}>
          {/* Header do post */}
          <div style={{ padding: "14px 16px 8px", display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{ width: 36, height: 36, borderRadius: "50%", background: VERDE_LOCAL, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13, fontFamily: font, color: PRETO_LOCAL, flexShrink: 0 }}>
              {(post.autor || "?").charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 13, fontFamily: font }}>{post.autor || "—"}</div>
              <div style={{ fontSize: 11, color: "#888", fontFamily: font }}>
                {post.transicao ? `Preenchido em ${fmtDataHora(post.transicao.enviado_em || post.criado_em)}` : fmtData(post.criado_em || post.data)}
                {post.editado_em && <span> · editado por {post.editado_por || "—"} em {fmtData(post.editado_em)}</span>}
              </div>
            </div>
            {post.transicao && (
              <span style={{ background: "#231F20", color: "#39DF18", fontSize: 10, fontWeight: 800, fontFamily: font, letterSpacing: ".06em", textTransform: "uppercase", padding: "3px 8px", borderRadius: 4 }}>Documento de Transição</span>
            )}
            <div style={{ flex: 1 }} />
            {post.transicao && (
              <button onClick={() => abrirPDFTransicao(post.transicao, post.transicao.enviado_em || post.criado_em)} title="Abrir o formulário em PDF"
                style={{ background: VERDE_LOCAL, border: "none", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer", color: PRETO_LOCAL }}>
                ⬇ PDF
              </button>
            )}
            {editKey !== chaveDe(post) && (
              <button onClick={() => iniciarEdicao(post)} title="Editar publicação"
                style={{ background: "#F1F2F2", border: "none", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer", color: PRETO_LOCAL }}>
                ✎ Editar
              </button>
            )}
          </div>

          {/* Edição */}
          {editKey === chaveDe(post) && (
            <div style={{ padding: "4px 16px 14px" }}>
              <textarea value={textoEdit} onChange={e => setTextoEdit(e.target.value)} rows={6}
                style={{ width: "100%", border: "1.5px solid #DCDDDE", borderRadius: 6, padding: "10px 12px", fontSize: 14, fontFamily: fontB, resize: "vertical", boxSizing: "border-box" }} />
              {((post.midia || []).length > 0 || (post.documentos || []).length > 0) && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, fontFamily: font, textTransform: "uppercase", letterSpacing: ".05em", color: "#888", marginBottom: 6 }}>Anexos (clique para remover)</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {(post.midia || []).map((m, j) => {
                      const rm = rmMidia.includes(j);
                      return <button key={"m" + j} onClick={() => setRmMidia(r => rm ? r.filter(x => x !== j) : [...r, j])}
                        style={{ border: "1px solid #DCDDDE", background: rm ? "#FDECEC" : "#F1F2F2", color: rm ? "#D81E27" : "#333", textDecoration: rm ? "line-through" : "none", borderRadius: 4, padding: "5px 10px", fontSize: 12, fontFamily: font, cursor: "pointer" }}>
                        {m.tipo === "video" ? "🎬" : "🖼"} {m.nome}{rm ? " (será removido)" : ""}
                      </button>;
                    })}
                    {(post.documentos || []).map((d, j) => {
                      const rm = rmDocs.includes(j);
                      return <button key={"d" + j} onClick={() => setRmDocs(r => rm ? r.filter(x => x !== j) : [...r, j])}
                        style={{ border: "1px solid #DCDDDE", background: rm ? "#FDECEC" : "#F1F2F2", color: rm ? "#D81E27" : "#333", textDecoration: rm ? "line-through" : "none", borderRadius: 4, padding: "5px 10px", fontSize: 12, fontFamily: font, cursor: "pointer" }}>
                        {iconeDoc(d.tipo)} {d.nome}{rm ? " (será removido)" : ""}
                      </button>;
                    })}
                  </div>
                </div>
              )}
              {/* Adicionar anexos novos */}
              <input ref={midiaEditRef} type="file" accept="image/*,video/*" multiple style={{ display: "none" }}
                onChange={e => { Array.from(e.target.files).forEach(file => setNovasMidias(m => [...m, { file, preview: URL.createObjectURL(file), tipo: file.type.startsWith("video") ? "video" : "image" }])); e.target.value = ""; }} />
              <input ref={docEditRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" multiple style={{ display: "none" }}
                onChange={e => { const novos = Array.from(e.target.files).map(f => ({ file: f })); setNovosDocs(d => [...d, ...novos]); e.target.value = ""; }} />
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button onClick={() => midiaEditRef.current.click()}
                  style={{ background: "#F1F2F2", border: "none", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>📷 Adicionar foto / vídeo</button>
                <button onClick={() => docEditRef.current.click()}
                  style={{ background: "#F1F2F2", border: "none", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>📎 Adicionar documento</button>
              </div>
              {(novasMidias.length > 0 || novosDocs.length > 0) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {novasMidias.map((m, i) => (
                    <div key={"nm" + i} style={{ position: "relative" }}>
                      {m.tipo === "image"
                        ? <img src={m.preview} alt="" style={{ width: 70, height: 70, objectFit: "cover", borderRadius: 6 }} />
                        : <video src={m.preview} style={{ width: 100, height: 70, objectFit: "cover", borderRadius: 6 }} />}
                      <button onClick={() => setNovasMidias(mm => mm.filter((_, j) => j !== i))}
                        style={{ position: "absolute", top: -6, right: -6, background: "#D81E27", color: "#fff", border: "none", borderRadius: "50%", width: 18, height: 18, fontSize: 10, cursor: "pointer", padding: 0 }}>✕</button>
                    </div>
                  ))}
                  {novosDocs.map((d, i) => (
                    <div key={"nd" + i} style={{ display: "flex", alignItems: "center", gap: 6, background: "#E8F8E3", borderRadius: 4, padding: "5px 10px", fontSize: 12, fontFamily: font }}>
                      <span>{iconeDoc(d.file.name.split(".").pop().toLowerCase())}</span>
                      <span style={{ maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.file.name}</span>
                      <button onClick={() => setNovosDocs(dd => dd.filter((_, j) => j !== i))}
                        style={{ background: "none", border: "none", color: "#D81E27", cursor: "pointer", padding: 0, fontSize: 14, lineHeight: 1 }}>✕</button>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
                <button onClick={() => setEditKey(null)}
                  style={{ background: "none", border: "1.5px solid #DCDDDE", borderRadius: 6, padding: "8px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>Cancelar</button>
                <button onClick={() => salvarEdicao(post)} disabled={salvandoEdit}
                  style={{ background: VERDE_LOCAL, color: PRETO_LOCAL, border: "none", borderRadius: 6, padding: "8px 20px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer", opacity: salvandoEdit ? 0.6 : 1 }}>
                  {salvandoEdit ? "Salvando..." : "Salvar alterações"}
                </button>
              </div>
            </div>
          )}

          {/* Documento de Transição (respostas do Comercial) */}
          {post.transicao && (
            <div style={{ margin: "4px 16px 12px", border: "1px solid #DCDDDE", borderLeft: "4px solid #39DF18", borderRadius: 6, padding: "12px 14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))", gap: "10px 20px" }}>
                {camposTransicao(post.transicao).map(([l, v]) => (
                  <div key={l} style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, fontFamily: font, letterSpacing: ".05em", textTransform: "uppercase", color: "#888" }}>{l}</div>
                    <div style={{ fontSize: 13, fontFamily: fontB, fontWeight: 600, overflowWrap: "anywhere" }}>{String(v)}</div>
                  </div>
                ))}
              </div>
              {post.transicao.contexto && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, fontFamily: font, letterSpacing: ".05em", textTransform: "uppercase", color: "#888" }}>Contexto de negociação</div>
                  <div style={{ fontSize: 13, fontFamily: fontB, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{post.transicao.contexto}</div>
                </div>
              )}
            </div>
          )}

          {/* Texto */}
          {editKey !== chaveDe(post) && post.texto && (
            <div style={{ padding: "4px 16px 12px", fontSize: 14, fontFamily: fontB, color: PRETO_LOCAL, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
              {post.texto}
            </div>
          )}

          {/* Galeria de mídias */}
          {(post.midia || []).length > 0 && (
            <div style={{
              display: "grid",
              gridTemplateColumns: post.midia.length === 1 ? "1fr" : post.midia.length === 2 ? "1fr 1fr" : "1fr 1fr 1fr",
              gap: 2,
            }}>
              {post.midia.map((m, j) => (
                m.tipo === "video"
                  ? (
                    <div key={j} style={{ position: "relative" }}>
                      <video src={m.url} controls style={{ width: "100%", maxHeight: 320, objectFit: "cover", display: "block" }} />
                      <button onClick={() => baixarArquivo(m.url, m.nome)}
                        title="Baixar vídeo"
                        style={{ position: "absolute", bottom: 8, right: 8, background: "rgba(0,0,0,.6)", border: "none", borderRadius: 6, color: "#fff", fontSize: 11, fontWeight: 700, fontFamily: font, padding: "5px 10px", cursor: "pointer" }}>
                        ↓ Baixar
                      </button>
                    </div>
                  ) : (
                    <div key={j} style={{ position: "relative", overflow: "hidden" }}>
                      <img src={m.url} alt={m.nome} onClick={() => setExpandImg({ url: m.url, nome: m.nome })}
                        style={{ width: "100%", height: post.midia.length === 1 ? 340 : 190, objectFit: "cover", cursor: "zoom-in", display: "block" }} />
                      <button onClick={e => { e.stopPropagation(); baixarArquivo(m.url, m.nome); }}
                        title="Baixar imagem"
                        style={{ position: "absolute", bottom: 8, right: 8, background: "rgba(0,0,0,.6)", border: "none", borderRadius: 6, color: "#fff", fontSize: 11, fontWeight: 700, fontFamily: font, padding: "5px 10px", cursor: "pointer" }}>
                        ↓ Baixar
                      </button>
                    </div>
                  )
              ))}
            </div>
          )}

          {/* Documentos */}
          {(post.documentos || []).length > 0 && (
            <div style={{ padding: "12px 16px", borderTop: (post.midia || []).length > 0 ? "1px solid #F1F2F2" : "none" }}>
              <div style={{ fontSize: 10, fontWeight: 700, fontFamily: font, textTransform: "uppercase", letterSpacing: ".05em", color: "#888", marginBottom: 8 }}>Documentos</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {post.documentos.map((d, j) => (
                  <div key={j} style={{ display: "flex", alignItems: "center", gap: 1, background: "#F1F2F2", borderRadius: 6, border: "1px solid #DCDDDE", overflow: "hidden" }}>
                    <a href={d.url} target="_blank" rel="noopener noreferrer"
                      style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 12px", fontSize: 12, fontFamily: font, color: PRETO_LOCAL, textDecoration: "none", fontWeight: 600 }}>
                      <span style={{ fontSize: 16 }}>{iconeDoc(d.tipo)}</span>
                      <span style={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.nome}</span>
                      <span style={{ fontSize: 11, color: "#888" }}>↗ abrir</span>
                    </a>
                    <button onClick={() => baixarArquivo(d.url, d.nome)}
                      title="Baixar documento"
                      style={{ background: PRETO_LOCAL, border: "none", color: VERDE_LOCAL, fontSize: 11, fontWeight: 800, fontFamily: font, padding: "8px 10px", cursor: "pointer", whiteSpace: "nowrap" }}>
                      ↓ Baixar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Lightbox */}
      {expandImg && (
        <div onClick={() => setExpandImg(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.92)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <img src={expandImg.url} alt="" style={{ maxWidth: "95vw", maxHeight: "82vh", objectFit: "contain", borderRadius: 8 }} />
          <div style={{ position: "fixed", top: 16, right: 20, display: "flex", gap: 8 }}>
            <button onClick={e => { e.stopPropagation(); baixarArquivo(expandImg.url, expandImg.nome); }}
              style={{ background: VERDE_LOCAL, border: "none", borderRadius: 6, color: PRETO_LOCAL, fontSize: 12, fontWeight: 800, fontFamily: font, padding: "8px 16px", cursor: "pointer" }}>
              ↓ Baixar
            </button>
            <button onClick={() => setExpandImg(null)}
              style={{ background: "rgba(255,255,255,.15)", border: "none", borderRadius: "50%", width: 36, height: 36, color: "#fff", fontSize: 18, cursor: "pointer", lineHeight: "36px", textAlign: "center" }}>
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Rubricas Tab ──────────────────────────────────────────────────
function RubricasTab({ escola, supabaseClient, autor, onSave }) {
  const [texto, setTexto]           = useState("");
  const [dataObs, setDataObs]       = useState(new Date().toISOString().slice(0, 10));
  const [acompanhou, setAcompanhou] = useState("");
  const [midias, setMidias]         = useState([]);
  const [docs, setDocs]             = useState([]);
  const [salvando, setSalvando]     = useState(false);
  const [showForm, setShowForm]     = useState(false);
  const [expandImg, setExpandImg]   = useState(null);
  const midiaRef = useRef();
  const docRef   = useRef();

  const postsBrutos = [...(escola.rubricas || [])].sort((a, b) => {
    const da = a.criado_em || a.dataObs || "";
    const db = b.criado_em || b.dataObs || "";
    return db.localeCompare(da);
  });
  const posts = useAssinados(postsBrutos);

  function addMidia(e) {
    Array.from(e.target.files).forEach(file => {
      const tipo    = file.type.startsWith("video") ? "video" : "image";
      const preview = URL.createObjectURL(file);
      setMidias(m => [...m, { file, preview, tipo }]);
    });
    e.target.value = "";
  }

  function addDocs(e) {
    const novos = Array.from(e.target.files).map(f => ({ file: f }));
    setDocs(d => [...d, ...novos]);
    e.target.value = "";
  }

  async function uploadFile(file, pasta) {
    const ext  = file.name.split(".").pop().toLowerCase();
    const path = `${escola.id}/rubricas/${pasta}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabaseClient.storage.from("historico-escola").upload(path, file);
    if (error) throw new Error(error.message);
    const { data: { publicUrl } } = supabaseClient.storage.from("historico-escola").getPublicUrl(path);
    return publicUrl;
  }

  async function publicar() {
    if (!texto.trim() && midias.length === 0 && docs.length === 0) return;
    setSalvando(true);
    try {
      const midiaUp = [];
      for (const m of midias) {
        const url = await uploadFile(m.file, "midia");
        midiaUp.push({ nome: m.file.name, url, tipo: m.tipo });
      }
      const docsUp = [];
      for (const d of docs) {
        const url = await uploadFile(d.file, "docs");
        docsUp.push({ nome: d.file.name, url, tipo: d.file.name.split(".").pop().toLowerCase() });
      }
      const post = {
        id:          Date.now().toString(),
        criado_em:   new Date().toISOString(),
        autor:       autor || "—",
        dataObs:     dataObs,
        acompanhou:  acompanhou.trim() || autor || "—",
        texto:       texto.trim(),
        midia:       midiaUp,
        documentos:  docsUp,
      };
      await onSave(escola.id, { rubricas: [...(escola.rubricas || []), post] });
      setTexto(""); setMidias([]); setDocs([]);
      setDataObs(new Date().toISOString().slice(0, 10));
      setAcompanhou(""); setShowForm(false);
    } catch (err) {
      alert("Erro ao publicar: " + (err.message || "Tente novamente."));
    }
    setSalvando(false);
  }

  function iconeDoc(tipo) {
    if (tipo === "pdf") return "📄";
    if (["doc","docx"].includes(tipo)) return "📝";
    if (["xls","xlsx"].includes(tipo)) return "📊";
    return "📎";
  }

  function fmtData(str) {
    if (!str) return "";
    try { return new Date(str + "T12:00:00").toLocaleDateString("pt-BR", { day:"2-digit", month:"long", year:"numeric" }); }
    catch { return str; }
  }

  const VERDE_L = "#39DF18";
  const PRETO_L = "#231F20";

  const inpStyle = { width:"100%", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"9px 12px", fontSize:13, fontFamily:fontB, boxSizing:"border-box" };

  return (
    <div>
      {!showForm && (
        <button onClick={() => setShowForm(true)}
          style={{ background:VERDE_L, color:PRETO_L, border:"none", borderRadius:6, padding:"10px 20px", fontSize:13, fontWeight:800, fontFamily:font, cursor:"pointer", marginBottom:20 }}>
          + Nova Observação de Aula
        </button>
      )}

      {showForm && (
        <div style={{ background:"#fff", borderRadius:10, border:"1.5px solid #DCDDDE", padding:20, marginBottom:20 }}>
          {/* Campos específicos */}
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:14 }}>
            <div>
              <label style={{ fontSize:11, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#6D6E71", display:"block", marginBottom:5 }}>
                Data da Observação de Aula
              </label>
              <input type="date" value={dataObs} onChange={e=>setDataObs(e.target.value)} style={inpStyle} />
            </div>
            <div>
              <label style={{ fontSize:11, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#6D6E71", display:"block", marginBottom:5 }}>
                Nome de quem acompanhou
              </label>
              <input type="text" value={acompanhou} onChange={e=>setAcompanhou(e.target.value)}
                placeholder={autor || "Nome do acompanhante..."}
                style={inpStyle} />
            </div>
          </div>

          <textarea
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="Descreva as observações, rubricas avaliadas, pontos de atenção..."
            rows={5}
            style={{ ...inpStyle, resize:"vertical", display:"block" }}
          />

          {midias.length > 0 && (
            <div style={{ display:"flex", flexWrap:"wrap", gap:8, margin:"12px 0" }}>
              {midias.map((m, i) => (
                <div key={i} style={{ position:"relative" }}>
                  {m.tipo === "image"
                    ? <img src={m.preview} alt="" style={{ width:80, height:80, objectFit:"cover", borderRadius:6 }} />
                    : <video src={m.preview} style={{ width:120, height:80, objectFit:"cover", borderRadius:6 }} />
                  }
                  <button onClick={() => setMidias(mm => mm.filter((_,j)=>j!==i))}
                    style={{ position:"absolute", top:-6, right:-6, background:"#D81E27", color:"#fff", border:"none", borderRadius:"50%", width:18, height:18, fontSize:10, cursor:"pointer", lineHeight:"18px", textAlign:"center", padding:0 }}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {docs.length > 0 && (
            <div style={{ display:"flex", flexWrap:"wrap", gap:8, margin:"8px 0" }}>
              {docs.map((d, i) => (
                <div key={i} style={{ display:"flex", alignItems:"center", gap:6, background:"#F1F2F2", borderRadius:4, padding:"5px 10px", fontSize:12, fontFamily:font }}>
                  <span>{iconeDoc(d.file.name.split(".").pop().toLowerCase())}</span>
                  <span style={{ maxWidth:130, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{d.file.name}</span>
                  <button onClick={() => setDocs(dd => dd.filter((_,j)=>j!==i))}
                    style={{ background:"none", border:"none", color:"#D81E27", cursor:"pointer", padding:0, fontSize:14, lineHeight:1 }}>✕</button>
                </div>
              ))}
            </div>
          )}

          <input ref={midiaRef} type="file" accept="image/*,video/*" multiple onChange={addMidia} style={{ display:"none" }} />
          <input ref={docRef}   type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" multiple onChange={addDocs} style={{ display:"none" }} />

          <div style={{ display:"flex", gap:8, marginTop:14, alignItems:"center", flexWrap:"wrap" }}>
            <button onClick={() => midiaRef.current.click()}
              style={{ background:"#F1F2F2", border:"none", borderRadius:6, padding:"8px 14px", fontSize:12, fontWeight:700, fontFamily:font, cursor:"pointer" }}>
              📷 Foto / Vídeo
            </button>
            <button onClick={() => docRef.current.click()}
              style={{ background:"#F1F2F2", border:"none", borderRadius:6, padding:"8px 14px", fontSize:12, fontWeight:700, fontFamily:font, cursor:"pointer" }}>
              📎 Documento
            </button>
            <div style={{ flex:1 }} />
            <button onClick={() => { setShowForm(false); setTexto(""); setMidias([]); setDocs([]); setAcompanhou(""); setDataObs(new Date().toISOString().slice(0,10)); }}
              style={{ background:"none", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"8px 14px", fontSize:12, fontWeight:700, fontFamily:font, cursor:"pointer" }}>
              Cancelar
            </button>
            <button onClick={publicar} disabled={salvando || (!texto.trim() && midias.length===0 && docs.length===0)}
              style={{ background:VERDE_L, color:PRETO_L, border:"none", borderRadius:6, padding:"8px 20px", fontSize:12, fontWeight:800, fontFamily:font, cursor:"pointer", opacity:(!texto.trim() && midias.length===0 && docs.length===0)?0.5:1 }}>
              {salvando ? "Publicando..." : "Salvar Observação"}
            </button>
          </div>
        </div>
      )}

      {posts.length === 0 && !showForm && (
        <div style={{ color:"#aaa", fontSize:14, fontFamily:font, padding:"20px 0" }}>Nenhuma observação de aula registrada ainda.</div>
      )}

      {posts.map((post, i) => (
        <div key={post.id || i} style={{ background:"#fff", borderRadius:10, border:"1px solid #DCDDDE", marginBottom:14, overflow:"hidden" }}>
          {/* Header */}
          <div style={{ padding:"14px 16px 10px", display:"flex", gap:10, alignItems:"flex-start", borderBottom:"1px solid #F1F2F2" }}>
            <div style={{ width:36, height:36, borderRadius:"50%", background:"#6D6E71", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontSize:13, fontFamily:font, color:"#fff", flexShrink:0 }}>
              {(post.acompanhou || post.autor || "?").charAt(0).toUpperCase()}
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:800, fontSize:13, fontFamily:font }}>{post.acompanhou || post.autor || "—"}</div>
              <div style={{ fontSize:11, color:"#888", fontFamily:font, marginTop:2 }}>Registrado por {post.autor}</div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:11, fontWeight:700, fontFamily:font, color:"#555", textTransform:"uppercase", letterSpacing:".04em" }}>Observação de aula</div>
              <div style={{ fontSize:13, fontWeight:800, fontFamily:font, color:PRETO_L, marginTop:2 }}>{fmtData(post.dataObs)}</div>
            </div>
          </div>

          {post.texto && (
            <div style={{ padding:"12px 16px", fontSize:14, fontFamily:fontB, color:PRETO_L, whiteSpace:"pre-wrap", lineHeight:1.55 }}>
              {post.texto}
            </div>
          )}

          {(post.midia || []).length > 0 && (
            <div style={{
              display:"grid",
              gridTemplateColumns: post.midia.length===1 ? "1fr" : post.midia.length===2 ? "1fr 1fr" : "1fr 1fr 1fr",
              gap:2,
            }}>
              {post.midia.map((m, j) => (
                m.tipo === "video"
                  ? (
                    <div key={j} style={{ position:"relative" }}>
                      <video src={m.url} controls style={{ width:"100%", maxHeight:320, objectFit:"cover", display:"block" }} />
                      <button onClick={() => baixarArquivo(m.url, m.nome)}
                        title="Baixar vídeo"
                        style={{ position:"absolute", bottom:8, right:8, background:"rgba(0,0,0,.6)", border:"none", borderRadius:6, color:"#fff", fontSize:11, fontWeight:700, fontFamily:font, padding:"5px 10px", cursor:"pointer" }}>
                        ↓ Baixar
                      </button>
                    </div>
                  ) : (
                    <div key={j} style={{ position:"relative", overflow:"hidden" }}>
                      <img src={m.url} alt={m.nome} onClick={() => setExpandImg({ url: m.url, nome: m.nome })}
                        style={{ width:"100%", height:post.midia.length===1?340:190, objectFit:"cover", cursor:"zoom-in", display:"block" }} />
                      <button onClick={e => { e.stopPropagation(); baixarArquivo(m.url, m.nome); }}
                        title="Baixar imagem"
                        style={{ position:"absolute", bottom:8, right:8, background:"rgba(0,0,0,.6)", border:"none", borderRadius:6, color:"#fff", fontSize:11, fontWeight:700, fontFamily:font, padding:"5px 10px", cursor:"pointer" }}>
                        ↓ Baixar
                      </button>
                    </div>
                  )
              ))}
            </div>
          )}

          {(post.documentos || []).length > 0 && (
            <div style={{ padding:"12px 16px", borderTop:(post.midia||[]).length>0?"1px solid #F1F2F2":"none" }}>
              <div style={{ fontSize:10, fontWeight:700, fontFamily:font, textTransform:"uppercase", letterSpacing:".05em", color:"#888", marginBottom:8 }}>Documentos</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {post.documentos.map((d, j) => (
                  <div key={j} style={{ display:"flex", alignItems:"center", gap:1, background:"#F1F2F2", borderRadius:6, border:"1px solid #DCDDDE", overflow:"hidden" }}>
                    <a href={d.url} target="_blank" rel="noopener noreferrer"
                      style={{ display:"flex", alignItems:"center", gap:7, padding:"8px 12px", fontSize:12, fontFamily:font, color:PRETO_L, textDecoration:"none", fontWeight:600 }}>
                      <span style={{ fontSize:16 }}>{iconeDoc(d.tipo)}</span>
                      <span style={{ maxWidth:150, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{d.nome}</span>
                      <span style={{ fontSize:11, color:"#888" }}>↗ abrir</span>
                    </a>
                    <button onClick={() => baixarArquivo(d.url, d.nome)}
                      title="Baixar documento"
                      style={{ background:PRETO_L, border:"none", color:VERDE_L, fontSize:11, fontWeight:800, fontFamily:font, padding:"8px 10px", cursor:"pointer", whiteSpace:"nowrap" }}>
                      ↓ Baixar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}

      {expandImg && (
        <div onClick={() => setExpandImg(null)}
          style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.92)", zIndex:9999, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
          <img src={expandImg.url} alt="" style={{ maxWidth:"95vw", maxHeight:"82vh", objectFit:"contain", borderRadius:8 }} />
          <div style={{ position:"fixed", top:16, right:20, display:"flex", gap:8 }}>
            <button onClick={e => { e.stopPropagation(); baixarArquivo(expandImg.url, expandImg.nome); }}
              style={{ background:VERDE_L, border:"none", borderRadius:6, color:PRETO_L, fontSize:12, fontWeight:800, fontFamily:font, padding:"8px 16px", cursor:"pointer" }}>
              ↓ Baixar
            </button>
            <button onClick={() => setExpandImg(null)}
              style={{ background:"rgba(255,255,255,.15)", border:"none", borderRadius:"50%", width:36, height:36, color:"#fff", fontSize:18, cursor:"pointer", lineHeight:"36px", textAlign:"center" }}>
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Card de Reunião (fora do ReuniaoTab para evitar remount a cada digitação) ──
function CardReuniao({ r, concluindo, setConcluindo, statusPendente, setStatusPendente, relatoFinal, setRelatoFinal, concluirReuniao }) {
  const inpStyle = { width:"100%", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"9px 12px", fontSize:13, fontFamily:fontB, boxSizing:"border-box" };
  const btnBase  = { border:"none", borderRadius:6, padding:"8px 16px", fontSize:12, fontWeight:700, fontFamily:fontB, cursor:"pointer" };
  const dt = r.data_agendada ? new Date(r.data_agendada).toLocaleString("pt-BR", { dateStyle:"short", timeStyle:"short" }) : "—";
  const statusColor = r.status === "Agendada" ? "#f59e0b" : r.status === "Realizada" ? "#22c55e" : "#ef4444";
  const statusLabel = r.status === "Agendada" ? "🟡 Agendada" : r.status === "Realizada" ? "✅ Realizada" : "❌ Não aconteceu";

  return (
    <div style={{ border:"1.5px solid #e5e7eb", borderRadius:8, padding:16, marginBottom:12, background:"#fff" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", flexWrap:"wrap", gap:8 }}>
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
            <span style={{ fontSize:15, fontWeight:800, color:"#111" }}>{dt}</span>
            <span style={{ fontSize:11, fontWeight:700, padding:"2px 10px", borderRadius:999,
              background: r.tipo === "Presencial" ? "#dcfce7" : "#dbeafe",
              color: r.tipo === "Presencial" ? "#166534" : "#1d4ed8" }}>
              {r.tipo === "Presencial" ? "🏢 Presencial" : "💻 Online"}
            </span>
            <span style={{ fontSize:11, fontWeight:700, color: statusColor }}>{statusLabel}</span>
          </div>
          {r.areas && r.areas.length > 0 && (
            <div style={{ display:"flex", gap:4, flexWrap:"wrap", marginTop:6 }}>
              {r.areas.map(a => (
                <span key={a} style={{ fontSize:11, background:"#f3f4f6", borderRadius:4, padding:"2px 8px", color:"#555" }}>{a}</span>
              ))}
            </div>
          )}
          <div style={{ fontSize:13, color:"#444", marginTop:6 }}>
            <strong>Envolvidos:</strong> {r.envolvidos}
          </div>
          {r.notas && r.status === "Agendada" && (
            <div style={{ fontSize:12, color:"#666", marginTop:4 }}>
              <strong>Notas:</strong> {r.notas}
            </div>
          )}
          {r.relato && (
            <div style={{ fontSize:13, color:"#333", marginTop:8, background: r.status === "Realizada" ? "#f0fdf4" : "#fff5f5",
              border: "1.5px solid " + (r.status === "Realizada" ? "#bbf7d0" : "#fecaca"),
              borderRadius:6, padding:"10px 14px" }}>
              <div style={{ fontSize:11, fontWeight:700, color: r.status === "Realizada" ? "#166534" : "#991b1b", marginBottom:4, textTransform:"uppercase", letterSpacing:0.5 }}>
                {r.status === "Realizada" ? "✅ Relato da reunião" : "❌ Motivo / o que aconteceu"}
              </div>
              {r.relato}
            </div>
          )}
          {r.concluida_em && (
            <div style={{ fontSize:11, color:"#aaa", marginTop:6 }}>
              Registrado por <strong>{r.concluida_por}</strong> em {new Date(r.concluida_em).toLocaleDateString("pt-BR")}
            </div>
          )}
          <div style={{ fontSize:11, color:"#aaa", marginTop:4 }}>
            Criada por {r.criado_por} em {r.criado_em ? new Date(r.criado_em).toLocaleDateString("pt-BR") : "—"}
          </div>
        </div>
        {r.status === "Agendada" && (
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <button onClick={() => { setConcluindo(r.id); setStatusPendente("Realizada"); setRelatoFinal(""); }}
              style={{ ...btnBase, background:"#22c55e", color:"#fff", whiteSpace:"nowrap" }}>
              ✅ Realizada
            </button>
            <button onClick={() => { setConcluindo(r.id); setStatusPendente("Não aconteceu"); setRelatoFinal(""); }}
              style={{ ...btnBase, background:"#ef4444", color:"#fff", whiteSpace:"nowrap" }}>
              ❌ Não realizada
            </button>
          </div>
        )}
      </div>

      {/* Painel de conclusão */}
      {concluindo === r.id && (
        <div style={{ marginTop:14, background:"#f9fafb", borderRadius:8, padding:14, border:"1.5px solid " + (statusPendente === "Realizada" ? "#22c55e" : "#ef4444") }}>
          <div style={{ fontSize:13, fontWeight:700, marginBottom:2, color: statusPendente === "Realizada" ? "#166534" : "#991b1b" }}>
            {statusPendente === "Realizada" ? "✅ Reunião realizada" : "❌ Reunião não realizada"}
          </div>
          <div style={{ fontSize:12, color:"#666", marginBottom:10 }}>Descreva o que aconteceu — campo obrigatório</div>
          <textarea
            value={relatoFinal} onChange={e => setRelatoFinal(e.target.value)}
            placeholder="O que foi tratado? Quais foram os encaminhamentos? Próximos passos?..."
            rows={4}
            style={{ ...inpStyle, resize:"vertical", marginBottom:10,
              border: "1.5px solid " + (relatoFinal.trim() ? "#DCDDDE" : "#ef4444") }}
          />
          {!relatoFinal.trim() && (
            <div style={{ fontSize:11, color:"#ef4444", marginBottom:8 }}>Preencha o relato para confirmar.</div>
          )}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={() => concluirReuniao(r.id, statusPendente)}
              disabled={!relatoFinal.trim()}
              style={{ ...btnBase,
                background: statusPendente === "Realizada" ? "#22c55e" : "#ef4444",
                color:"#fff",
                opacity: relatoFinal.trim() ? 1 : 0.4,
                cursor: relatoFinal.trim() ? "pointer" : "not-allowed" }}>
              💾 Confirmar
            </button>
            <button onClick={() => { setConcluindo(null); setStatusPendente(null); setRelatoFinal(""); }}
              style={{ ...btnBase, background:"#e5e7eb", color:"#555" }}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Aba Reuniões ─────────────────────────────────────────────────
function ReuniaoTab({ escola, autor, onSave }) {
  const AREAS = ["CS","Pedagógico","Financeiro","Produção","Diretoria","Comercial","Núcleo Técnico"];

  const [showForm, setShowForm]     = useState(false);
  const [salvando, setSalvando]     = useState(false);
  const [concluindo, setConcluindo]         = useState(null); // id da reunião sendo concluída
  const [statusPendente, setStatusPendente] = useState(null); // "Realizada" | "Não aconteceu"
  const [relatoFinal, setRelatoFinal]       = useState("");
  const [form, setForm] = useState({
    data_agendada: "", tipo: "Presencial", areas: [], envolvidos: "", notas: ""
  });

  const reunioes = [...(escola.reunioes || [])].sort(
    (a, b) => new Date(b.data_agendada) - new Date(a.data_agendada)
  );
  const agendadas = reunioes.filter(r => r.status === "Agendada");
  const passadas  = reunioes.filter(r => r.status !== "Agendada");

  function toggleArea(area) {
    setForm(f => ({
      ...f,
      areas: f.areas.includes(area) ? f.areas.filter(a => a !== area) : [...f.areas, area]
    }));
  }

  async function salvarReuniao() {
    if (!form.data_agendada || !form.envolvidos.trim()) return;
    setSalvando(true);
    const nova = {
      id: crypto.randomUUID(),
      data_agendada: form.data_agendada,
      tipo: form.tipo,
      areas: form.areas,
      envolvidos: form.envolvidos.trim(),
      notas: form.notas.trim(),
      status: "Agendada",
      relato: "",
      criado_em: new Date().toISOString(),
      criado_por: autor,
    };
    await onSave(escola.id, { reunioes: [...(escola.reunioes || []), nova] });
    setForm({ data_agendada: "", tipo: "Presencial", areas: [], envolvidos: "", notas: "" });
    setShowForm(false);
    setSalvando(false);
  }

  async function concluirReuniao(id, status) {
    const atualizadas = (escola.reunioes || []).map(r =>
      r.id === id
        ? { ...r, status, relato: relatoFinal.trim(), concluida_em: new Date().toISOString(), concluida_por: autor }
        : r
    );
    await onSave(escola.id, { reunioes: atualizadas });
    setConcluindo(null);
    setRelatoFinal("");
  }

  const inpStyle = { width:"100%", border:"1.5px solid #DCDDDE", borderRadius:6, padding:"9px 12px", fontSize:13, fontFamily:fontB, boxSizing:"border-box" };
  const btnBase  = { border:"none", borderRadius:6, padding:"8px 16px", fontSize:12, fontWeight:700, fontFamily:fontB, cursor:"pointer" };

  return (
    <div style={{ fontFamily:fontB }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div style={{ fontSize:15, fontWeight:800, color:"#111" }}>Reuniões</div>
        <button onClick={() => setShowForm(s => !s)}
          style={{ ...btnBase, background: showForm ? "#e5e7eb" : VERDE, color: showForm ? "#555" : "#000" }}>
          {showForm ? "✕ Cancelar" : "+ Nova Reunião"}
        </button>
      </div>

      {/* Formulário nova reunião */}
      {showForm && (
        <div style={{ background:"#f9fafb", border:"1.5px solid #e5e7eb", borderRadius:8, padding:18, marginBottom:20 }}>
          <div style={{ fontWeight:700, fontSize:13, marginBottom:12, color:"#333" }}>Nova Reunião</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:12 }}>
            <div>
              <label style={{ fontSize:11, fontWeight:700, color:"#555", display:"block", marginBottom:4 }}>DATA E HORA *</label>
              <input type="datetime-local" value={form.data_agendada}
                onChange={e => setForm(f => ({ ...f, data_agendada: e.target.value }))}
                style={inpStyle} />
            </div>
            <div>
              <label style={{ fontSize:11, fontWeight:700, color:"#555", display:"block", marginBottom:4 }}>MODALIDADE</label>
              <div style={{ display:"flex", gap:8 }}>
                {["Presencial","Online"].map(t => (
                  <button key={t} onClick={() => setForm(f => ({ ...f, tipo: t }))}
                    style={{ ...btnBase, flex:1,
                      background: form.tipo === t ? (t === "Presencial" ? "#dcfce7" : "#dbeafe") : "#e5e7eb",
                      color: form.tipo === t ? (t === "Presencial" ? "#166534" : "#1d4ed8") : "#555",
                      border: form.tipo === t ? `2px solid ${t === "Presencial" ? "#22c55e" : "#3b82f6"}` : "2px solid transparent" }}>
                    {t === "Presencial" ? "🏢 Presencial" : "💻 Online"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={{ fontSize:11, fontWeight:700, color:"#555", display:"block", marginBottom:6 }}>ÁREA(S) DA EMPRESA</label>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {AREAS.map(a => (
                <button key={a} onClick={() => toggleArea(a)}
                  style={{ ...btnBase, padding:"5px 12px", fontSize:11,
                    background: form.areas.includes(a) ? VERDE : "#e5e7eb",
                    color: form.areas.includes(a) ? "#000" : "#555" }}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div style={{ marginBottom:12 }}>
            <label style={{ fontSize:11, fontWeight:700, color:"#555", display:"block", marginBottom:4 }}>ENVOLVIDOS *</label>
            <input type="text" value={form.envolvidos}
              onChange={e => setForm(f => ({ ...f, envolvidos: e.target.value }))}
              placeholder="Ex: João (Comercial), Maria (Pedagógico)"
              style={inpStyle} />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={{ fontSize:11, fontWeight:700, color:"#555", display:"block", marginBottom:4 }}>NOTAS PRÉ-REUNIÃO</label>
            <textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
              placeholder="Pauta, objetivos ou informações importantes..." rows={3}
              style={{ ...inpStyle, resize:"vertical" }} />
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={salvarReuniao} disabled={salvando || !form.data_agendada || !form.envolvidos.trim()}
              style={{ ...btnBase, background: VERDE, color:"#000", opacity: (salvando || !form.data_agendada || !form.envolvidos.trim()) ? 0.5 : 1 }}>
              {salvando ? "Salvando..." : "💾 Salvar Reunião"}
            </button>
          </div>
        </div>
      )}

      {/* Lista agendadas */}
      {agendadas.length > 0 && (
        <div style={{ marginBottom:20 }}>
          <div style={{ fontSize:12, fontWeight:700, color:"#f59e0b", textTransform:"uppercase", letterSpacing:1, marginBottom:8 }}>
            Próximas ({agendadas.length})
          </div>
          {agendadas.map(r => <CardReuniao key={r.id} r={r}
              concluindo={concluindo} setConcluindo={setConcluindo}
              statusPendente={statusPendente} setStatusPendente={setStatusPendente}
              relatoFinal={relatoFinal} setRelatoFinal={setRelatoFinal}
              concluirReuniao={concluirReuniao} />)}
        </div>
      )}

      {/* Lista passadas */}
      {passadas.length > 0 && (
        <div>
          <div style={{ fontSize:12, fontWeight:700, color:"#888", textTransform:"uppercase", letterSpacing:1, marginBottom:8 }}>
            Histórico ({passadas.length})
          </div>
          {passadas.map(r => <CardReuniao key={r.id} r={r}
              concluindo={concluindo} setConcluindo={setConcluindo}
              statusPendente={statusPendente} setStatusPendente={setStatusPendente}
              relatoFinal={relatoFinal} setRelatoFinal={setRelatoFinal}
              concluirReuniao={concluirReuniao} />)}
        </div>
      )}

      {reunioes.length === 0 && !showForm && (
        <div style={{ textAlign:"center", color:"#aaa", padding:"40px 0", fontSize:13 }}>
          Nenhuma reunião cadastrada ainda.
        </div>
      )}
    </div>
  );
}

// ── Componente principal ─────────────────────────────────────────
// ── Contratos a vencer ──────────────────────────────────────────
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

// "YYYY-MM-DD" -> { ano, mes (0-11), dia, data: Date local }
function lerValidade(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
  if (!m) return null;
  const ano = +m[1], mes = +m[2] - 1, dia = +m[3];
  return { ano, mes, dia, data: new Date(ano, mes, dia) };
}

function fmtData(v) {
  const d = lerValidade(v);
  return d ? `${String(d.dia).padStart(2,"0")}/${String(d.mes+1).padStart(2,"0")}/${d.ano}` : "—";
}

function ContratosVencendo({ escolas, onAbrir, onFechar }) {
  // O ano padrão é sempre o ano corrente: na virada do ano a lista passa
  // sozinha para os contratos do novo ano, lendo a "Validade" de cada escola.
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [incluirInativas, setIncluirInativas] = useState(false);

  const hoje = new Date(); hoje.setHours(0,0,0,0);

  const base = escolas.filter(e => incluirInativas || e.status === "Ativo");
  const comValidade = base.map(e => ({ e, v: lerValidade(e.validade) })).filter(x => x.v);
  const semValidade = base.filter(e => !lerValidade(e.validade));

  const anos = [...new Set([anoAtual - 1, anoAtual, anoAtual + 1, ...comValidade.map(x => x.v.ano)])].sort();
  const doAno = comValidade.filter(x => x.v.ano === ano).sort((a, b) => a.v.data - b.v.data);

  function situacao(v) {
    const dias = Math.round((v.data - hoje) / 86400000);
    if (dias < 0)   return { txt: `Vencido há ${-dias} dia${dias === -1 ? "" : "s"}`, cor: "#D81E27", bg: "rgba(216,30,39,.12)", dias };
    if (dias <= 30) return { txt: dias === 0 ? "Vence hoje" : `Vence em ${dias} dia${dias === 1 ? "" : "s"}`, cor: "#B45309", bg: "rgba(255,163,0,.2)", dias };
    if (dias <= 90) return { txt: `Vence em ${dias} dias`, cor: "#8a6d00", bg: "rgba(255,217,2,.25)", dias };
    return { txt: "No prazo", cor: "#148A00", bg: "rgba(57,223,24,.18)", dias };
  }

  const vencidos = doAno.filter(x => situacao(x.v).dias < 0).length;

  const porMes = {};
  doAno.forEach(x => { (porMes[x.v.mes] = porMes[x.v.mes] || []).push(x); });

  function exportarCSV() {
    const linhas = [["Escola","Tipo","Cluster","Validade","Situação","Contrato (alunos)","E-mail","Telefone","Resp. Legal"]];
    doAno.forEach(({ e, v }) => linhas.push([
      e.nome, e.tipo, e.cluster, fmtData(e.validade), situacao(v).txt,
      e.contratoAlunado, e.email, e.telefone || e.celular, e.respLegal,
    ].map(c => c ?? "")));
    const csv = "﻿" + linhas.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = `Contratos_vencimento_${ano}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const card = (valor, rotulo, cor) => (
    <div style={{ background:"#fff",borderRadius:6,padding:"16px 20px",borderTop:`4px solid ${cor}` }}>
      <div style={{ fontSize:30,fontWeight:800,fontFamily:font,lineHeight:1 }}>{valor}</div>
      <div style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71",marginTop:4 }}>{rotulo}</div>
    </div>
  );

  return (
    <div style={{ maxWidth:1400,margin:"0 auto",padding:"0 clamp(16px,4vw,40px) 40px" }}>
      <div style={{ display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",marginBottom:16 }}>
        <button onClick={onFechar}
          style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 14px",fontSize:13,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
          ← Voltar à lista
        </button>
        <h2 style={{ margin:0,fontSize:22,fontWeight:800,fontFamily:font }}>Contratos a vencer em</h2>
        <select value={ano} onChange={e=>setAno(+e.target.value)}
          style={{ background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 12px",fontFamily:font,fontSize:16,fontWeight:800,cursor:"pointer" }}>
          {anos.map(a => <option key={a} value={a}>{a}{a === anoAtual ? " (ano atual)" : ""}</option>)}
        </select>
        <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:13,fontFamily:fontB,cursor:"pointer" }}>
          <input type="checkbox" checked={incluirInativas} onChange={e=>setIncluirInativas(e.target.checked)} />
          Incluir escolas inativas
        </label>
        <button onClick={exportarCSV} disabled={!doAno.length}
          style={{ marginLeft:"auto",background:VERDE,color:PRETO,border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,fontWeight:800,fontFamily:font,cursor:doAno.length?"pointer":"not-allowed",opacity:doAno.length?1:.5 }}>
          ↓ Exportar CSV
        </button>
      </div>

      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12,marginBottom:20 }}>
        {card(doAno.length, `Contratos em ${ano}`, PRETO)}
        {card(vencidos, "Já vencidos", "#D81E27")}
        {card(semValidade.length, "Sem validade cadastrada", "#DCDDDE")}
      </div>

      {doAno.length === 0 ? (
        <div style={{ background:"#fff",borderRadius:6,padding:40,textAlign:"center",color:"#888",fontFamily:fontB }}>
          Nenhuma escola com contrato vencendo em {ano}.
        </div>
      ) : (
        Object.keys(porMes).map(Number).sort((a, b) => a - b).map(m => (
          <div key={m} style={{ background:"#fff",borderRadius:6,overflow:"hidden",marginBottom:14 }}>
            <div style={{ background:"#231F20",color:"#fff",padding:"10px 18px",fontFamily:font,fontWeight:800,fontSize:13,letterSpacing:".05em",textTransform:"uppercase",display:"flex",justifyContent:"space-between" }}>
              <span>{MESES[m]} de {ano}</span>
              <span style={{ color:VERDE }}>{porMes[m].length} contrato{porMes[m].length > 1 ? "s" : ""}</span>
            </div>
            {porMes[m].map(({ e, v }) => {
              const s = situacao(v);
              return (
                <div key={e.id} onClick={()=>onAbrir(e)}
                  style={{ display:"grid",gridTemplateColumns:"90px 1fr auto",gap:14,alignItems:"center",padding:"12px 18px",borderBottom:"1px solid #DCDDDE",cursor:"pointer" }}>
                  <b style={{ fontFamily:font,fontSize:14 }}>{fmtData(e.validade)}</b>
                  <span>
                    <b style={{ display:"block",fontSize:14,fontFamily:font }}>{e.nome}</b>
                    <small style={{ color:"#6D6E71",fontSize:12 }}>
                      {[e.tipo, e.cluster, e.contratoAlunado ? `${e.contratoAlunado} alunos` : null, e.email, e.telefone || e.celular, e.status === "Inativo" ? "Inativa" : null].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <span style={{ fontSize:11,fontWeight:700,fontFamily:font,padding:"4px 10px",borderRadius:999,background:s.bg,color:s.cor,whiteSpace:"nowrap" }}>{s.txt}</span>
                </div>
              );
            })}
          </div>
        ))
      )}

      {semValidade.length > 0 && (
        <details style={{ background:"#fff",borderRadius:6,padding:"12px 18px",marginTop:6 }}>
          <summary style={{ cursor:"pointer",fontFamily:font,fontWeight:700,fontSize:13 }}>
            {semValidade.length} escola{semValidade.length > 1 ? "s" : ""} sem a validade do contrato cadastrada
          </summary>
          <div style={{ marginTop:10,display:"flex",flexWrap:"wrap",gap:8 }}>
            {semValidade.map(e => (
              <button key={e.id} onClick={()=>onAbrir(e)}
                style={{ background:"#F1F2F2",border:"none",borderRadius:999,padding:"5px 12px",fontSize:12,fontFamily:fontB,cursor:"pointer" }}>
                {e.nome}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

// ── Aniversariantes do mês ──────────────────────────────────────
function AniversariantesMes({ escolas, onAbrir, onFechar }) {
  // O mês padrão é sempre o mês corrente: a lista se renova sozinha a cada mês,
  // lendo o "Aniversário" dos contatos de cada escola.
  const agora = new Date();
  const mesAtual = agora.getMonth();
  const [mes, setMes] = useState(mesAtual);
  const [incluirInativas, setIncluirInativas] = useState(false);

  const contatos = [];
  escolas
    .filter(e => incluirInativas || e.status === "Ativo")
    .forEach(e => (e.contatos || []).forEach(c => {
      const v = lerAniversario(c.aniversario);
      if (v) contatos.push({ escola: e, c, v });
    }));
  const semData = escolas
    .filter(e => incluirInativas || e.status === "Ativo")
    .reduce((n, e) => n + (e.contatos || []).filter(c => !lerAniversario(c.aniversario)).length, 0);

  const doMes = contatos.filter(x => x.v.mes === mes).sort((a, b) => a.v.dia - b.v.dia || (a.c.nome || "").localeCompare(b.c.nome || "", "pt-BR"));
  const hoje = doMes.filter(x => mes === mesAtual && x.v.dia === agora.getDate()).length;
  const proximos7 = doMes.filter(x => mes === mesAtual && x.v.dia > agora.getDate() && x.v.dia <= agora.getDate() + 7).length;

  function exportarCSV() {
    const linhas = [["Dia","Nome","Cargo","Escola","E-mail","Telefone"]];
    doMes.forEach(({ escola, c, v }) => linhas.push([
      `${String(v.dia).padStart(2,"0")}/${String(v.mes+1).padStart(2,"0")}`, c.nome, c.cargo, escola.nome, c.email, c.telefone,
    ].map(x => x ?? "")));
    const csv = "﻿" + linhas.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = `Aniversariantes_${MESES[mes]}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const card = (valor, rotulo, cor) => (
    <div style={{ background:"#fff",borderRadius:6,padding:"16px 20px",borderTop:`4px solid ${cor}` }}>
      <div style={{ fontSize:30,fontWeight:800,fontFamily:font,lineHeight:1 }}>{valor}</div>
      <div style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71",marginTop:4 }}>{rotulo}</div>
    </div>
  );

  return (
    <div style={{ maxWidth:1400,margin:"0 auto",padding:"0 clamp(16px,4vw,40px) 40px" }}>
      <div style={{ display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",marginBottom:16 }}>
        <button onClick={onFechar}
          style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 14px",fontSize:13,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
          ← Voltar à lista
        </button>
        <h2 style={{ margin:0,fontSize:22,fontWeight:800,fontFamily:font }}>Aniversariantes de</h2>
        <select value={mes} onChange={e=>setMes(+e.target.value)}
          style={{ background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 12px",fontFamily:font,fontSize:16,fontWeight:800,cursor:"pointer" }}>
          {MESES.map((m, i) => <option key={m} value={i}>{m}{i === mesAtual ? " (mês atual)" : ""}</option>)}
        </select>
        <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:13,fontFamily:fontB,cursor:"pointer" }}>
          <input type="checkbox" checked={incluirInativas} onChange={e=>setIncluirInativas(e.target.checked)} />
          Incluir escolas inativas
        </label>
        <button onClick={exportarCSV} disabled={!doMes.length}
          style={{ marginLeft:"auto",background:VERDE,color:PRETO,border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,fontWeight:800,fontFamily:font,cursor:doMes.length?"pointer":"not-allowed",opacity:doMes.length?1:.5 }}>
          ↓ Exportar CSV
        </button>
      </div>

      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12,marginBottom:20 }}>
        {card(doMes.length, `Aniversariantes em ${MESES[mes]}`, PRETO)}
        {mes === mesAtual && card(hoje, "Aniversariam hoje", VERDE)}
        {mes === mesAtual && card(proximos7, "Nos próximos 7 dias", "#FFD902")}
        {card(semData, "Contatos sem aniversário", "#DCDDDE")}
      </div>

      {doMes.length === 0 ? (
        <div style={{ background:"#fff",borderRadius:6,padding:40,textAlign:"center",color:"#888",fontFamily:fontB }}>
          Nenhum contato faz aniversário em {MESES[mes]}.
        </div>
      ) : (
        <div style={{ background:"#fff",borderRadius:6,overflow:"hidden" }}>
          <div style={{ background:"#231F20",color:"#fff",padding:"10px 18px",fontFamily:font,fontWeight:800,fontSize:13,letterSpacing:".05em",textTransform:"uppercase" }}>
            {MESES[mes]}
          </div>
          {doMes.map(({ escola, c, v }, i) => {
            const ehHoje = mes === mesAtual && v.dia === agora.getDate();
            return (
              <div key={`${escola.id}-${i}`} onClick={()=>onAbrir(escola)}
                style={{ display:"grid",gridTemplateColumns:"60px 1fr auto",gap:14,alignItems:"center",padding:"12px 18px",borderBottom:"1px solid #DCDDDE",cursor:"pointer",background:ehHoje?"rgba(57,223,24,.1)":"transparent" }}>
                <b style={{ fontFamily:font,fontSize:18 }}>{String(v.dia).padStart(2,"0")}</b>
                <span>
                  <b style={{ display:"block",fontSize:14,fontFamily:font }}>{c.nome || "—"}{c.cargo ? ` · ${c.cargo}` : ""}</b>
                  <small style={{ color:"#6D6E71",fontSize:12 }}>
                    {[escola.nome, c.email, c.telefone].filter(Boolean).join(" · ")}
                  </small>
                </span>
                {ehHoje && <span style={{ fontSize:11,fontWeight:800,fontFamily:font,padding:"4px 10px",borderRadius:999,background:VERDE,color:PRETO }}>🎂 Hoje!</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Relatório de projetos por escola ────────────────────────────
function ordemSerieRel(t) {
  const x = String(t || "").toLowerCase();
  if (/infantil|^\s*ei\b|educa/.test(x)) return 0;
  const n = parseInt((x.match(/\d/) || ["0"])[0], 10);
  if (/m[eé]dio|\bem\b/.test(x)) return 20 + n;
  return /\d/.test(x) ? n : 99;
}
const escHtmlRel = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function RelatorioProjetos({ escolas, onAbrir, onFechar }) {
  const [projetos, setProjetos] = useState(null);
  const [incluirInativas, setIncluirInativas] = useState(false);
  const [fTipoRel, setFTipoRel] = useState("");
  const [buscaRel, setBuscaRel] = useState("");
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    supabase.from("projetos_escola").select("escola_id, serie, intro, envio_1, envio_2, envio_3").then(({ data }) => setProjetos(data || []));
  }, []);

  const lista = escolas
    .filter(e => incluirInativas || e.status === "Ativo")
    .filter(e => !fTipoRel || e.tipo === fTipoRel)
    .filter(e => !buscaRel || (e.nome || "").toLowerCase().includes(buscaRel.toLowerCase()))
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"))
    .map(e => ({
      e,
      linhas: (projetos || []).filter(p => p.escola_id === e.id)
        .sort((a, b) => ordemSerieRel(a.serie) - ordemSerieRel(b.serie) || String(a.serie).localeCompare(String(b.serie), "pt-BR", { numeric: true })),
    }));

  const comProj = lista.filter(x => x.linhas.length > 0);
  const semProj = lista.filter(x => x.linhas.length === 0);
  const totalLinhas = comProj.reduce((n, x) => n + x.linhas.length, 0);
  const val = (v) => (v && String(v).trim()) || "";

  async function exportarExcel() {
    setExportando(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Projetos por escola");
      ws.columns = [
        { header: "Escola", width: 34 }, { header: "Status", width: 10 }, { header: "Tipo", width: 26 }, { header: "Idioma", width: 12 },
        { header: "Série", width: 12 }, { header: "Introdutório", width: 28 }, { header: "1º Envio", width: 28 }, { header: "2º Envio", width: 28 }, { header: "3º Envio", width: 28 },
      ];
      const cab = ws.getRow(1);
      cab.eachCell(c => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF231F20" } }; c.alignment = { vertical: "middle" }; });
      lista.forEach(({ e, linhas }) => {
        if (linhas.length === 0) {
          const r = ws.addRow([e.nome, e.status, e.tipo, e.idioma, "—", "Sem projetos cadastrados", "", "", ""]);
          r.getCell(6).font = { italic: true, color: { argb: "FF888888" } };
          return;
        }
        linhas.forEach(p => ws.addRow([e.nome, e.status, e.tipo, e.idioma, p.serie, val(p.intro), val(p.envio_1), val(p.envio_2), val(p.envio_3)]));
      });
      ws.views = [{ state: "frozen", ySplit: 1 }];
      ws.autoFilter = { from: "A1", to: "I1" };
      const buf = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Projetos_por_escola_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      alert("Erro ao gerar o Excel: " + (err.message || err));
    }
    setExportando(false);
  }

  function exportarPDF() {
    const win = window.open("", "_blank");
    if (!win) { alert("Permita pop-ups para gerar o PDF."); return; }
    const linhasHtml = lista.map(({ e, linhas }) => {
      const cab = `<tr><td colspan="5" style="background:#231F20;color:#fff;font-weight:700;padding:7px 10px;">${escHtmlRel(e.nome)} <span style="font-weight:400;color:#C7C8CA;">· ${escHtmlRel([e.tipo, e.idioma, e.status === "Inativo" ? "Inativa" : ""].filter(Boolean).join(" · "))}</span></td></tr>`;
      if (linhas.length === 0) return cab + `<tr><td colspan="5" style="padding:6px 10px;color:#888;font-style:italic;">Sem projetos cadastrados</td></tr>`;
      return cab + linhas.map((p, i) => `<tr style="background:${i % 2 ? "#f9f9f9" : "#fff"}">
        <td style="padding:5px 10px;font-weight:700;">${escHtmlRel(p.serie)}</td>
        <td style="padding:5px 10px;">${escHtmlRel(val(p.intro) || "—")}</td>
        <td style="padding:5px 10px;">${escHtmlRel(val(p.envio_1) || "—")}</td>
        <td style="padding:5px 10px;">${escHtmlRel(val(p.envio_2) || "—")}</td>
        <td style="padding:5px 10px;">${escHtmlRel(val(p.envio_3) || "—")}</td></tr>`).join("");
    }).join("");
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Projetos por escola</title>
      <style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;font-size:11px;color:#111;padding:20px}
      h1{font-size:18px;margin-bottom:4px}.sub{color:#666;margin-bottom:14px}table{width:100%;border-collapse:collapse;margin-bottom:0}
      th{background:#39DF18;text-align:left;padding:6px 10px;font-size:10px;text-transform:uppercase}td{border:1px solid #e5e5e5;vertical-align:top}
      .btn{background:#39DF18;border:none;padding:9px 20px;font-weight:700;cursor:pointer;border-radius:4px;margin-bottom:14px}
      @media print{.btn{display:none}body{padding:0}tr{page-break-inside:avoid}}</style></head><body>
      <button class="btn" onclick="window.print()">Imprimir / Salvar como PDF</button>
      <h1>Mundo Maker — Projetos cadastrados por escola</h1>
      <div class="sub">${escHtmlRel(lista.length)} escolas · ${escHtmlRel(totalLinhas)} séries com projetos · gerado em ${escHtmlRel(new Date().toLocaleDateString("pt-BR"))}</div>
      <table><thead><tr><th style="width:12%">Série</th><th>Introdutório</th><th>1º Envio</th><th>2º Envio</th><th>3º Envio</th></tr></thead><tbody>${linhasHtml}</tbody></table>
      </body></html>`);
    win.document.close();
  }

  const card = (valor, rotulo, cor) => (
    <div style={{ background:"#fff",borderRadius:6,padding:"16px 20px",borderTop:`4px solid ${cor}` }}>
      <div style={{ fontSize:30,fontWeight:800,fontFamily:font,lineHeight:1 }}>{valor}</div>
      <div style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71",marginTop:4 }}>{rotulo}</div>
    </div>
  );
  const th = { padding:"8px 12px",textAlign:"left",fontSize:10,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:"#6D6E71",background:"#F1F2F2" };
  const td = { padding:"8px 12px",fontSize:13,fontFamily:fontB,borderTop:"1px solid #F1F2F2",verticalAlign:"top" };

  return (
    <div style={{ maxWidth:1400,margin:"0 auto",padding:"0 clamp(16px,4vw,40px) 40px" }}>
      <div style={{ display:"flex",gap:12,alignItems:"center",flexWrap:"wrap",marginBottom:16 }}>
        <button onClick={onFechar}
          style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 14px",fontSize:13,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
          ← Voltar à lista
        </button>
        <h2 style={{ margin:0,fontSize:22,fontWeight:800,fontFamily:font }}>Projetos por escola</h2>
        <input value={buscaRel} onChange={e=>setBuscaRel(e.target.value)} placeholder="Buscar escola..."
          style={{ background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"8px 12px",fontFamily:fontB,fontSize:14 }} />
        <select value={fTipoRel} onChange={e=>setFTipoRel(e.target.value)}
          style={{ background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"9px 10px",fontFamily:fontB,fontSize:14,cursor:"pointer" }}>
          <option value="">Todos os tipos</option>
          {TIPO_OPTS.map(o => <option key={o}>{o}</option>)}
        </select>
        <label style={{ display:"flex",alignItems:"center",gap:6,fontSize:13,fontFamily:fontB,cursor:"pointer" }}>
          <input type="checkbox" checked={incluirInativas} onChange={e=>setIncluirInativas(e.target.checked)} />
          Incluir escolas inativas
        </label>
        <div style={{ marginLeft:"auto",display:"flex",gap:8 }}>
          <button onClick={exportarPDF} disabled={!projetos}
            style={{ background:"#e53935",color:"#fff",border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,fontWeight:800,fontFamily:font,cursor:"pointer" }}>↓ PDF</button>
          <button onClick={exportarExcel} disabled={!projetos || exportando}
            style={{ background:VERDE,color:PRETO,border:"none",borderRadius:6,padding:"9px 16px",fontSize:13,fontWeight:800,fontFamily:font,cursor:"pointer",opacity:exportando?.6:1 }}>
            {exportando ? "Gerando..." : "↓ Excel"}
          </button>
        </div>
      </div>

      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:12,marginBottom:20 }}>
        {card(lista.length, "Escolas no relatório", PRETO)}
        {card(comProj.length, "Com projetos cadastrados", VERDE)}
        {card(semProj.length, "Sem projetos cadastrados", "#FFA300")}
        {card(totalLinhas, "Séries com projetos", "#DCDDDE")}
      </div>

      {!projetos ? (
        <div style={{ background:"#fff",borderRadius:6,padding:40,textAlign:"center",color:"#888" }}>Carregando...</div>
      ) : lista.length === 0 ? (
        <div style={{ background:"#fff",borderRadius:6,padding:40,textAlign:"center",color:"#888" }}>Nenhuma escola encontrada.</div>
      ) : lista.map(({ e, linhas }) => (
        <div key={e.id} style={{ background:"#fff",borderRadius:6,overflow:"hidden",marginBottom:12 }}>
          <div onClick={()=>onAbrir(e)} title="Abrir a escola"
            style={{ background:"#231F20",color:"#fff",padding:"10px 18px",fontFamily:font,fontWeight:800,fontSize:14,cursor:"pointer",display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap" }}>
            <span>{e.nome}</span>
            <span style={{ fontSize:11,fontWeight:600,color:"#C7C8CA" }}>{[e.tipo, e.idioma, e.status === "Inativo" ? "Inativa" : null].filter(Boolean).join(" · ")}</span>
          </div>
          {linhas.length === 0 ? (
            <div style={{ padding:"10px 18px",color:"#aaa",fontStyle:"italic",fontSize:13 }}>Sem projetos cadastrados</div>
          ) : (
            <div style={{ overflowX:"auto" }}>
              <table style={{ width:"100%",borderCollapse:"collapse" }}>
                <thead><tr>{["Série","Introdutório","1º Envio","2º Envio","3º Envio"].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
                <tbody>
                  {linhas.map((p, i) => (
                    <tr key={i}>
                      <td style={{ ...td,fontWeight:700 }}>{p.serie}</td>
                      <td style={td}>{val(p.intro) || <span style={{ color:"#ccc" }}>—</span>}</td>
                      <td style={td}>{val(p.envio_1) || <span style={{ color:"#ccc" }}>—</span>}</td>
                      <td style={td}>{val(p.envio_2) || <span style={{ color:"#ccc" }}>—</span>}</td>
                      <td style={td}>{val(p.envio_3) || <span style={{ color:"#ccc" }}>—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function BaseEscolas({ onVoltar, equipeLogada, limitado = false, podeExcluirForm = false }) {
  const [escolas, setEscolas]     = useState([]);
  const [loading, setLoading]     = useState(true);
  const [busca, setBusca]         = useState("");
  const [fStatus, setFStatus]     = useState("");
  const [fTipo, setFTipo]         = useState("");
  const [fCluster, setFCluster]   = useState("");
  const [sel, setSel]             = useState(null);
  const [tab, setTab]             = useState("cad");
  const [modal, setModal]         = useState(null); // { title, fields, values, section }
  const [confirm, setConfirm]     = useState(null);
  const [, setSalvando]   = useState(false);
  const [novaModal, setNovaModal] = useState(false);
  const [verContratos, setVerContratos] = useState(false);
  const [verAniv, setVerAniv] = useState(false);
  const [verProj, setVerProj] = useState(false);
  const [verTrans, setVerTrans] = useState(false);
  const [transPend, setTransPend] = useState(0);

  const contarTransicoes = useCallback(async () => {
    if (limitado) return;
    const { count } = await supabase.from("transicoes_comercial").select("id", { count: "exact", head: true }).eq("status", "pendente");
    setTransPend(count || 0);
  }, [limitado]);
  useEffect(() => { contarTransicoes(); }, [contarTransicoes]);

  const carregar = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("base_escolas").select("id, data").order("id");
    setEscolas((data||[]).map(r=>({ id:r.id, ...(r.data||{}) })));
    setLoading(false);
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  async function save(id, patch) {
    const escola = escolas.find(e=>e.id===id);
    if (!escola) return;
    if (limitado && !Object.keys(patch).every(k => k === "observacoes" || k === "reunioes")) {
      alert("Seu acesso permite editar apenas Histórico e Reuniões.");
      return;
    }
    const newData = { ...escola, ...patch, atualizadoEm: new Date().toISOString() };
    const { error: errSave } = await supabase.from("base_escolas").update({ data: newData }).eq("id", id);
    if (errSave) { alert("Não foi possível salvar: " + errSave.message); return; }
    // Mudou o Tipo da escola: atualiza o programa dela nas telas Escolas e Inspiramaker
    if (patch.tipo !== undefined && patch.tipo !== escola.tipo) {
      await supabase.from("schools").update({ programa: mapTipo(patch.tipo) || null }).eq("escola_base_id", id);
    }
    setEscolas(prev => prev.map(e => e.id===id ? newData : e));
    if (sel?.id===id) setSel(newData);
  }

  async function excluir(escola) {
    await supabase.from("projetos_escola").delete().eq("escola_id", escola.id);
    await supabase.from("base_escolas").delete().eq("id", escola.id);
    auditar("excluir_escola", "base_escolas", escola.id);
    setEscolas(prev=>prev.filter(e=>e.id!==escola.id));
    if (sel?.id===escola.id) setSel(null);
    setConfirm(null);
  }

  // Apaga o formulário enviado pela escola e tudo que ele gerou (cadastro em Escolas, séries, turmas,
  // histórico de envios e arquivos). A escola continua na Base Escolas. Só quem tem a permissão especial.
  async function excluirFormulario(escola) {
    const { data, error } = await supabase.rpc("excluir_formulario_escola", { p_base_id: String(escola.id) });
    if (error || !data?.ok) {
      alert("Não foi possível excluir: " + (error?.message || data?.motivo || "tente novamente."));
      setConfirm(null);
      return;
    }
    const remover = async (bucket, lista) => {
      const caminhos = (lista || []).map(v => caminhoDoArquivo(bucket, v)).filter(Boolean);
      if (caminhos.length) await supabase.storage.from(bucket).remove(caminhos);
    };
    try { await remover("signatures", data.assinaturas); await remover("calendars", data.calendarios); } catch (e) { /* melhor esforço */ }
    setConfirm(null);
    alert(`Formulário excluído: ${data.envios} envio(s), ${data.series} série(s), ${data.turmas} turma(s).`);
  }

  // Cria a escola na base a partir de um "Documento de Transição" do Comercial (fila de aprovação)
  async function criarDeTransicao(t) {
    const d = t.dados || {};
    const cnpjD = String(d.cnpj || "").replace(/\D/g, "");
    const cnpjFmt = cnpjD.length === 14 ? cnpjD.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.cnpj || "";

    const base = gerarId(d.nome || "escola") || "escola";
    const idsUsados = new Set(escolas.map(e => String(e.id)));
    let id = base, n = 2;
    while (idsUsados.has(id)) { id = `${base}-${n}`; n++; }

    const prog = String(d.programa || "");
    const tipo = prog.startsWith("Oficina") ? "MakerLab Oficina" : prog.startsWith("Class") ? "MakerLab Class" : prog === "TechLab" ? "TechLab" : "";
    const periodicidade = prog === "Oficina - Quinzenal" ? "Quinzenal" : prog === "Oficina - Semanal" ? "Semanal" : "";
    const alunos = Number(d.num_alunos) || 0;
    const cluster = alunos >= 500 ? "Diamante" : alunos >= 300 ? "Ouro" : alunos >= 100 ? "Prata" : "Bronze";
    const agora = new Date().toISOString();
    const { data: sess } = await supabase.auth.getSession();
    const quem = sess?.session?.user?.email || "—";

    const logr = [d.logradouro, d.complemento].filter(Boolean).join(" — ");
    const texto = [
      `Formulário enviado pelo Comercial (${d.vendedor_nome || "—"}${d.vendedor_email ? ", " + d.vendedor_email : ""}).`,
      ...(prog === "PensAÍ" ? ["Obs.: programa PensAÍ não tem Tipo na Base Escolas; conferir o campo Tipo."] : []),
    ].join("\n");

    const data = {
      id, nome: d.nome, cnpj: cnpjFmt, status: "Ativo", idioma: "Português",
      tipo, periodicidade, cluster,
      conteudo: prog,
      contratoAlunado: alunos,
      validade: d.validade || "",
      logradouro: logr, numero: d.numero || "", bairro: d.bairro || "", cidade: d.cidade || "", uf: d.uf || "", cep: d.cep || "",
      telefone: d.contato_telefone || "", email: d.contato_email || "",
      contatos: [{ nome: d.contato_nome || "", cargo: d.contato_cargo || "", email: d.contato_email || "", telefone: d.contato_telefone || "", turma: "", aniversario: "" }],
      series: {},
      observacoes: [{
        id: Date.now().toString(), data: String(t.criado_em || agora).slice(0, 10), criado_em: t.criado_em || agora,
        autor: d.vendedor_nome ? `${d.vendedor_nome} (Comercial)` : "Comercial", texto, midia: [], documentos: [],
        tipo: "transicao",
        transicao: { ...d, enviado_em: t.criado_em || agora, transicao_id: t.id },
      }],
      atualizadoEm: agora,
    };

    const { error } = await supabase.from("base_escolas").insert([{ id, data }]);
    if (error) throw new Error(error.message);
    const { error: e2 } = await supabase.from("transicoes_comercial")
      .update({ status: "criada", escola_id: id, tratado_por: quem, tratado_em: agora }).eq("id", t.id);
    if (e2) throw new Error("Escola criada, mas não foi possível marcar o envio como criado: " + e2.message);
    auditar("criar_escola_transicao", "base_escolas", id);
    setEscolas(prev => [...prev, { id, ...data }].sort((a, b) => (a.nome || "").localeCompare(b.nome || "")));
    return id;
  }

  async function criarEscola(form) {
    const id = gerarId(form.nome);
    const data = { ...form, id, status:"Ativo", series:{}, atualizadoEm:new Date().toISOString() };
    await supabase.from("base_escolas").insert([{ id, data }]);
    setEscolas(prev=>[...prev,{id,...data}].sort((a,b)=>(a.nome||"").localeCompare(b.nome||"")));
    setNovaModal(false);
    setSel({id,...data});
    setTab("cad");
  }

  const filtradas = escolas.filter(e => {
    if (fCluster && e.cluster!==fCluster) return false;
    if (fStatus && e.status!==fStatus) return false;
    if (fTipo && e.tipo!==fTipo) return false;
    if (busca) {
      const q = busca.toLowerCase();
      return (e.nome||"").toLowerCase().includes(q)||(e.cidade||"").toLowerCase().includes(q)||(e.cnpj||"").includes(q)||(e.email||"").toLowerCase().includes(q);
    }
    return true;
  }).sort((a,b)=>(a.nome||"").localeCompare(b.nome||"","pt-BR"));

  const ativas = escolas.filter(e=>e.status==="Ativo");
  const maxCount = Math.max(1,...CLUSTERS.map(([c])=>ativas.filter(e=>e.cluster===c).length));

  // CAD sections config
  const CAD_SECTIONS = [
    { key:"id_escola", label:"Identificação", fields:[
      {key:"nome",label:"Nome",full:true},{key:"status",label:"Status",type:"select",options:STATUS_OPTS},
      {key:"tipo",label:"Tipo",type:"select",options:TIPO_OPTS},{key:"cluster",label:"Cluster",type:"select",options:CLUSTERS.map(([c])=>c)},
      {key:"inep",label:"INEP"},{key:"idioma",label:"Idioma",type:"select",options:IDIOMA_OPTS},
    ]},
    { key:"programa", label:"Programa", fields:[
      {key:"conteudo",label:"Conteúdo",full:true},{key:"periodicidade",label:"Periodicidade",type:"select",options:PERIOD_OPTS},
      {key:"particularidade",label:"Particularidade",type:"textarea",full:true},
    ]},
    { key:"contrato", label:"Contrato", fields:[
      {key:"validade",label:"Validade",type:"date"},{key:"contratoAlunado",label:"Contrato (alunos)",type:"number"},
      {key:"totalInformado",label:"Total Informado",type:"number"},
    ]},
    { key:"legal", label:"Dados Legais", fields:[
      {key:"cnpj",label:"CNPJ"},{key:"razao",label:"Razão Social",full:true},{key:"respLegal",label:"Resp. Legal",full:true},
    ]},
    { key:"endereco", label:"Endereço", fields:[
      {key:"logradouro",label:"Logradouro",full:true},{key:"numero",label:"Número"},{key:"bairro",label:"Bairro"},{key:"cidade",label:"Cidade"},
      {key:"uf",label:"UF"},{key:"cep",label:"CEP"},
    ]},
    { key:"contato", label:"Contato", fields:[
      {key:"telefone",label:"Telefone"},{key:"celular",label:"Celular"},
      {key:"email",label:"E-mail",full:true},{key:"respPedagogico",label:"Resp. Pedagógico",full:true},
    ]},
  ];

  const LIST_CONFIGS = {
    contatos: {
      label:"Contatos", singular:"Contato",
      fields:[{key:"nome",label:"Nome"},{key:"cargo",label:"Cargo"},{key:"email",label:"E-mail"},{key:"telefone",label:"Telefone"},{key:"turma",label:"Turma"},{key:"aniversario",label:"Aniversário",type:"diames"}],
    },
    formacao: {
      label:"Formação", singular:"Formação",
      fields:[{key:"ciclo",label:"Ciclo"},{key:"docente",label:"Docente"},{key:"cargo",label:"Cargo"},{key:"data",label:"Data",type:"date"}],
    },
    observacoes: {
      label:"Histórico", singular:"Histórico",
      fields:[{key:"data",label:"Data",type:"date"},{key:"texto",label:"Texto",type:"textarea",full:true}],
    },
  };

  const TABS = [
    {id:"cad",label:"Cadastro"},
    {id:"alu",label:"Alunado"},
    {id:"cont",label:"Contatos"},
    {id:"form",label:"Formação"},
    {id:"obs",label:"Histórico"},
    {id:"pend",label:"Pendências"},
    {id:"proj",label:"Projetos / Links"},
    {id:"rubrica",label:"Acompanhamento / Rubricas"},
    {id:"reunioes",label:"Reuniões"},
  ];

  function renderCadastro(s) {
    return (
      <div>
        {CAD_SECTIONS.map(sec=>(
          <div key={sec.key} style={{ marginBottom:24 }}>
            <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12 }}>
              <h3 style={{ fontSize:18,fontWeight:800,fontFamily:font,textTransform:"lowercase",margin:0 }}>{sec.label}</h3>
              <button onClick={()=>setModal({ title:sec.label, fields:sec.fields, values:s, section:sec.key })}
                style={{ background:"none",border:"2px solid #DCDDDE",borderRadius:6,padding:"5px 12px",fontSize:12,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
                Editar
              </button>
            </div>
            <dl style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:"12px 24px",margin:0 }}>
              {sec.fields.map(f=>(
                <Field key={f.key} label={f.label} value={
                  f.type==="select" ? s[f.key] :
                  f.type==="checkbox" ? (s[f.key]?"Sim":"Não") :
                  s[f.key]
                }/>
              ))}
            </dl>
          </div>
        ))}
      </div>
    );
  }

  function renderListTab(key, s) {
    const cfg = LIST_CONFIGS[key];
    const items = s[key]||[];
    // Contatos sempre em ordem alfabética pelo nome. `ordem` guarda a posição
    // original de cada item, para editar/remover o registro certo.
    const ordem = items.map((_, i) => i);
    if (key === "contatos") {
      ordem.sort((a, b) => {
        const na = (items[a].nome || "").trim(), nb = (items[b].nome || "").trim();
        if (!na && nb) return 1;
        if (na && !nb) return -1;
        return na.localeCompare(nb, "pt-BR", { sensitivity: "base" });
      });
    }
    const exibidos = ordem.map(i => items[i]);
    return (
      <ListSection
        title={cfg.label}
        items={exibidos}
        fields={cfg.fields}
        canWrite={true}
        onAdd={()=>setModal({title:`Adicionar ${cfg.singular || cfg.label}`,fields:cfg.fields,values:{},section:key,listAdd:true})}
        onEdit={v=>{ const i = ordem[v]; setModal({title:`Editar`,fields:cfg.fields,values:items[i],section:key,listEdit:i}); }}
        onRemove={v=>setConfirm({msg:`Remover este item?`,onConfirm:async()=>{
          const i = ordem[v];
          const newItems=[...items]; newItems.splice(i,1);
          await save(s.id,{[key]:newItems});
          setConfirm(null);
        }})}
      />
    );
  }

  async function handleModalSave(form) {
    if (!modal || !sel) return;
    const { section, listAdd, listEdit } = modal;
    setSalvando(true);
    if (listAdd) {
      const arr=[...(sel[section]||[]),form];
      await save(sel.id,{[section]:arr});
    } else if (listEdit!=null) {
      const arr=[...(sel[section]||[])];
      arr[listEdit]=form;
      await save(sel.id,{[section]:arr});
    } else if (section==="series" || section==="seriesMatriz") {
      const cleaned={};
      Object.entries(form).forEach(([k,v])=>{ if(v!=="") cleaned[k]=Number(v)||0; });
      await save(sel.id,{[section]:cleaned});
    } else {
      await save(sel.id,form);
    }
    setSalvando(false);
    setModal(null);
  }

  const pends = sel ? pendencias(sel) : [];

  return (
    <div style={{ minHeight:"100vh",background:"#F1F2F2",fontFamily:fontB }}>
      {/* Topo */}
      <div style={{ background:PRETO,padding:"0 clamp(16px,4vw,40px)" }}>
        <div style={{ maxWidth:1400,margin:"0 auto",display:"flex",alignItems:"flex-end",gap:28,flexWrap:"wrap",paddingTop:20 }}>
          <div style={{ paddingBottom:20 }}>
            <button onClick={onVoltar} style={{ background:"none",border:"none",color:"#aaa",fontSize:12,cursor:"pointer",fontFamily:font,padding:0,marginBottom:6,display:"block" }}>← Voltar ao Dashboard</button>
            <h1 style={{ fontSize:30,fontWeight:800,fontFamily:font,color:"#fff",margin:0,lineHeight:1 }}>
              base de escolas
              <span style={{ display:"block",width:44,height:4,background:VERDE,borderRadius:2,margin:"10px 0 6px" }}/>
            </h1>
            <small style={{ fontSize:12,fontWeight:700,fontFamily:font,letterSpacing:".06em",textTransform:"uppercase",color:"#C7C8CA" }}>{escolas.length} escolas · {ativas.length} ativas</small>
          </div>
          {/* Cluster bars */}
          <div className="be-clusters" style={{ marginLeft:"auto",display:"flex",gap:8,alignItems:"flex-end",paddingBottom:0 }}>
            {CLUSTERS.map(([c,cor])=>{
              const count=ativas.filter(e=>e.cluster===c).length;
              const h=28+Math.round(count/maxCount*46);
              return (
                <button key={c} onClick={()=>setFCluster(fCluster===c?"":c)}
                  style={{ background:"transparent",border:"none",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:6,padding:0 }}>
                  <span style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase",color:fCluster===c?VERDE:"#C7C8CA" }}>{c}</span>
                  <div style={{ width:62,height:h,background:cor,borderRadius:"4px 4px 0 0",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:6,fontSize:18,fontWeight:800,fontFamily:font,color:PRETO,boxShadow:fCluster===c?`0 0 0 3px ${VERDE}`:"none",transition:"transform .15s" }}>
                    {count}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Barra de filtros */}
      <div style={{ maxWidth:1400,margin:"0 auto",padding:"16px clamp(16px,4vw,40px)",display:"flex",gap:10,flexWrap:"wrap",alignItems:"center" }}>
        <div style={{ flex:"1 1 260px",display:"flex",alignItems:"center",gap:10,background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"6px 12px" }}>
          <span style={{ color:"#6D6E71" }}>🔍</span>
          <input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Buscar escola, cidade, e-mail..."
            style={{ border:0,background:"transparent",outline:0,width:"100%",padding:"4px 0",fontFamily:fontB,fontSize:14 }}/>
        </div>
        {[
          {label:"Status",val:fStatus,set:setFStatus,opts:STATUS_OPTS},
          {label:"Tipo",val:fTipo,set:setFTipo,opts:TIPO_OPTS},
        ].map(({label,val,set,opts})=>(
          <select key={label} value={val} onChange={e=>set(e.target.value)}
            style={{ background:"#fff",border:"2px solid #DCDDDE",borderRadius:6,padding:"9px 10px",fontFamily:fontB,fontSize:14,cursor:"pointer" }}>
            <option value="">{label}</option>
            {opts.map(o=><option key={o}>{o}</option>)}
          </select>
        ))}
        <button onClick={()=>{ setVerContratos(v=>!v); setVerAniv(false); setVerProj(false); setVerTrans(false); }}
          style={{ background:verContratos?PRETO:"#fff",color:verContratos?"#fff":PRETO,border:"2px solid "+(verContratos?PRETO:"#DCDDDE"),borderRadius:6,padding:"9px 16px",fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
          📅 Contratos a vencer
        </button>
        <button onClick={()=>{ setVerAniv(v=>!v); setVerContratos(false); setVerProj(false); setVerTrans(false); }}
          style={{ background:verAniv?PRETO:"#fff",color:verAniv?"#fff":PRETO,border:"2px solid "+(verAniv?PRETO:"#DCDDDE"),borderRadius:6,padding:"9px 16px",fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
          🎂 Aniversariantes do mês
        </button>
        <button onClick={()=>{ setVerProj(v=>!v); setVerContratos(false); setVerAniv(false); setVerTrans(false); }}
          style={{ background:verProj?PRETO:"#fff",color:verProj?"#fff":PRETO,border:"2px solid "+(verProj?PRETO:"#DCDDDE"),borderRadius:6,padding:"9px 16px",fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
          📋 Projetos por escola
        </button>
        {!limitado && (
        <button onClick={()=>{ setVerTrans(v=>!v); setVerContratos(false); setVerAniv(false); setVerProj(false); }}
          style={{ background:verTrans?PRETO:"#fff",color:verTrans?"#fff":PRETO,border:"2px solid "+(verTrans?PRETO:"#DCDDDE"),borderRadius:6,padding:"9px 16px",fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
          📥 Transições{transPend>0 && <span style={{ marginLeft:6,background:"#D81E27",color:"#fff",borderRadius:999,padding:"1px 7px",fontSize:11 }}>{transPend}</span>}
        </button>
        )}
        {!limitado && (
        <button onClick={()=>setNovaModal(true)}
          style={{ background:VERDE,color:PRETO,border:"none",borderRadius:6,padding:"10px 16px",fontSize:14,fontWeight:800,fontFamily:font,cursor:"pointer" }}>
          + Nova Escola
        </button>
        )}
      </div>

      {verContratos && (
        <ContratosVencendo
          escolas={escolas}
          onFechar={()=>setVerContratos(false)}
          onAbrir={(e)=>{ setSel(e); setTab("cad"); setVerContratos(false); }}
        />
      )}

      {verAniv && (
        <AniversariantesMes
          escolas={escolas}
          onFechar={()=>setVerAniv(false)}
          onAbrir={(e)=>{ setSel(e); setTab("cont"); setVerAniv(false); }}
        />
      )}

      {verProj && (
        <RelatorioProjetos
          escolas={escolas}
          onFechar={()=>setVerProj(false)}
          onAbrir={(e)=>{ setSel(e); setTab("proj"); setVerProj(false); }}
        />
      )}

      {verTrans && !limitado && (
        <TransicoesFila
          escolas={escolas}
          onFechar={()=>setVerTrans(false)}
          onCriar={criarDeTransicao}
          onMudou={contarTransicoes}
          onAbrir={(e)=>{ setSel(e); setTab("cad"); setVerTrans(false); }}
        />
      )}

      {/* Layout principal */}
      {!verContratos && !verAniv && !verProj && !verTrans && (
      <div className={"be-layout"+(sel?" tem-sel":"")} style={{ maxWidth:1400,margin:"0 auto",padding:"0 clamp(16px,4vw,40px) 40px",display:"grid",gridTemplateColumns:sel?"minmax(300px,380px) 1fr":"1fr",gap:20,alignItems:"start" }}>
        {/* Lista */}
        <div className="be-lista" style={{ background:"#fff",borderRadius:6,overflow:"hidden",position:"sticky",top:0 }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 16px",borderBottom:"2px dashed #DCDDDE",color:"#6D6E71",fontSize:12,fontWeight:700,fontFamily:font,letterSpacing:".05em",textTransform:"uppercase" }}>
            <span>{filtradas.length} escolas</span>
          </div>
          <div style={{ maxHeight:"calc(100vh - 260px)",overflowY:"auto" }}>
            {loading ? (
              <div style={{ padding:24,textAlign:"center",color:"#aaa" }}>Carregando...</div>
            ) : filtradas.map(e=>{
              const p=pendencias(e);
              return (
                <div key={e.id} style={{ display:"grid",gridTemplateColumns:"14px 1fr auto",gap:12,alignItems:"center",padding:"12px 16px",borderBottom:"1px solid #DCDDDE",cursor:"pointer",background:sel?.id===e.id?"#F1F2F2":"transparent",boxShadow:sel?.id===e.id?"inset 5px 0 0 "+VERDE:"none" }}
                  onClick={()=>{ setSel(e); setTab("cad"); }}>
                  <span style={{ width:14,height:14,borderRadius:"50%",background:CLUSTER_COLOR[e.cluster]||"#DCDDDE",display:"block",flexShrink:0 }}/>
                  <span>
                    <b style={{ display:"block",fontSize:14,fontWeight:700,fontFamily:font }}>{e.nome}</b>
                    <small style={{ color:"#6D6E71",fontSize:12 }}>{[e.tipo,e.cidade&&e.uf?`${e.cidade}/${e.uf}`:e.cidade||e.uf,e.status].filter(Boolean).join(", ")}</small>
                  </span>
                  <span style={{ fontSize:11,fontWeight:700,fontFamily:font,padding:"3px 9px",borderRadius:999,background:p.length?"rgba(216,30,39,.12)":"rgba(57,223,24,.18)",color:p.length?"#D81E27":"#148A00",whiteSpace:"nowrap" }}>
                    {p.length?p.length+" pend.":"ok"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detalhe */}
        {sel && (
          <div style={{ background:"#fff",borderRadius:6,overflow:"hidden" }}>
            {/* Cabeçalho escola */}
            <div style={{ padding:"22px 26px 0",display:"flex",gap:16,alignItems:"center",flexWrap:"wrap" }}>
              <div style={{ width:64,height:64,borderRadius:"50%",background:CLUSTER_COLOR[sel.cluster]||"#DCDDDE",display:"grid",placeItems:"center",padding:6,fontSize:10,fontWeight:800,fontFamily:font,textTransform:"lowercase",color:PRETO,textAlign:"center",lineHeight:1,transform:"rotate(-8deg)",flexShrink:0 }}>
                {sel.cluster||"—"}
              </div>
              <div style={{ flex:1 }}>
                <h2 style={{ fontSize:28,fontWeight:800,fontFamily:font,margin:0 }}>{sel.nome}</h2>
                <div style={{ display:"flex",gap:6,flexWrap:"wrap",marginTop:8 }}>
                  {[
                    {label:sel.status||"—",on:sel.status==="Ativo",off:sel.status==="Inativo"},
                    {label:sel.tipo},
                    {label:sel.idioma},
                    {label:sel.cidade&&sel.uf?`${sel.cidade}/${sel.uf}`:sel.cidade||sel.uf},
                  ].filter(c=>c.label).map((c,i)=>(
                    <span key={i} style={{ fontSize:11,fontWeight:700,fontFamily:font,letterSpacing:".04em",textTransform:"uppercase",padding:"4px 10px",borderRadius:4,background:c.on?"#39DF18":c.off?"rgba(216,30,39,.14)":"#F1F2F2",color:c.on?PRETO:c.off?"#D81E27":"#6D6E71" }}>{c.label}</span>
                  ))}
                </div>
              </div>
              <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                {podeExcluirForm && (
                <button onClick={()=>setConfirm({msg:`Excluir o FORMULÁRIO de "${sel.nome}" e tudo ligado a ele (envios, séries, turmas, cadastro em Escolas e arquivos)? A escola continua na Base Escolas. Esta ação não pode ser desfeita.`,okLabel:"Excluir formulário",onConfirm:()=>excluirFormulario(sel)})}
                  style={{ background:"transparent",color:"#D81E27",border:"2px dashed #D81E27",borderRadius:6,padding:"6px 14px",fontSize:12,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
                  Excluir formulário
                </button>
                )}
                {!limitado && (
                <button onClick={()=>setConfirm({msg:`Excluir "${sel.nome}"? Esta ação não pode ser desfeita.`,onConfirm:()=>excluir(sel)})}
                  style={{ background:"transparent",color:"#D81E27",border:"2px solid #D81E27",borderRadius:6,padding:"6px 14px",fontSize:12,fontWeight:700,fontFamily:font,cursor:"pointer" }}>
                  Excluir
                </button>
                )}
                <button onClick={()=>setSel(null)} style={{ background:"none",border:"none",fontSize:22,cursor:"pointer",color:"#6D6E71" }}>×</button>
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display:"flex",gap:2,padding:"16px 26px 0",borderBottom:"2px dashed #DCDDDE",overflowX:"auto" }}>
              {TABS.map(t=>(
                <button key={t.id} onClick={()=>setTab(t.id)}
                  style={{ border:0,background:"transparent",cursor:"pointer",padding:"10px 14px",fontSize:14,fontWeight:700,fontFamily:font,color:tab===t.id?PRETO:"#6D6E71",whiteSpace:"nowrap",marginBottom:-2,borderBottom:`4px solid ${tab===t.id?VERDE:"transparent"}` }}>
                  {t.label}
                  {t.id==="pend"&&pends.length>0&&<span style={{ fontSize:11,background:"#F1F2F2",borderRadius:999,padding:"1px 7px",marginLeft:5 }}>{pends.length}</span>}
                </button>
              ))}
            </div>

            {/* Conteúdo da tab */}
            <div style={{ padding:"22px 26px 30px" }}>
              {limitado && tab!=="obs" && tab!=="reunioes" && (
                <div style={{ background:"#F1F2F2",border:"1px solid #DCDDDE",borderRadius:6,padding:"8px 12px",marginBottom:16,fontSize:13,fontFamily:fontB,color:"#6D6E71" }}>
                  Somente leitura. Seu acesso permite editar apenas Histórico e Reuniões.
                </div>
              )}
              <div style={limitado && tab!=="obs" && tab!=="reunioes" ? { pointerEvents:"none" } : undefined}>
              {tab==="cad" && renderCadastro(sel)}
              {tab==="alu" && <AlunadoTab
                escola={sel}
                supabaseClient={supabase}
                onEditMatriz={()=>{
                  const fields=SERIES_KEYS.map(k=>({key:k,label:SERIES_LABEL[k],type:"number"}));
                  setModal({title:"Matriz por série",fields,values:sel.seriesMatriz||{},section:"seriesMatriz"});
                }}
                onEditContrato={()=>{
                  setModal({title:"Contrato",fields:[{key:"contratoAlunado",label:"Contrato (alunos)",type:"number"},{key:"validade",label:"Validade",type:"date"}],values:{contratoAlunado:sel.contratoAlunado||"",validade:sel.validade||""},section:"contrato"});
                }}
              />}
              {tab==="cont" && renderListTab("contatos",sel)}
              {tab==="form" && renderListTab("formacao",sel)}
              {tab==="obs" && <HistoricoTab escola={sel} supabaseClient={supabase} autor={equipeLogada?.equipe || "—"} onSave={save} />}
              {tab==="pend" && <PendenciasTab escola={sel} onSave={save} autor={equipeLogada?.equipe || "—"} />}
              {tab==="proj" && <ProjetosTab escola={sel} supabaseClient={supabase}/>}
              {tab==="rubrica" && <RubricasTab escola={sel} supabaseClient={supabase} autor={equipeLogada?.equipe || "—"} onSave={save} />}
              {tab==="reunioes" && <ReuniaoTab escola={sel} autor={equipeLogada?.equipe || "—"} onSave={save} />}
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Modal edição */}
      {modal && (
        <Modal title={modal.title} fields={modal.fields} values={modal.values}
          onSave={handleModalSave} onClose={()=>setModal(null)}/>
      )}

      {/* Modal nova escola */}
      {novaModal && (
        <Modal title="Nova Escola"
          fields={[
            {key:"nome",label:"Nome *",full:true},{key:"cnpj",label:"CNPJ"},
            {key:"status",label:"Status",type:"select",options:STATUS_OPTS,defaultValue:"Ativo"},
            {key:"tipo",label:"Tipo",type:"select",options:TIPO_OPTS},{key:"cluster",label:"Cluster",type:"select",options:CLUSTERS.map(([c])=>c)},
            {key:"idioma",label:"Idioma",type:"select",options:IDIOMA_OPTS,defaultValue:"Português"},
            {key:"cidade",label:"Cidade"},{key:"uf",label:"UF"},
          ]}
          values={{}}
          onSave={criarEscola}
          onClose={()=>setNovaModal(false)}/>
      )}

      {/* Confirm */}
      {confirm && (
        <Confirm msg={confirm.msg} onConfirm={confirm.onConfirm} onClose={()=>setConfirm(null)} {...(confirm.okLabel ? { okLabel: confirm.okLabel } : {})}/>
      )}
    </div>
  );
}
