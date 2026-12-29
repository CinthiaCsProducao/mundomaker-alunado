// v2.2 - esqueci senha + reunioes + romaneio
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import BaseEscolas from "./BaseEscolas";
import GerenciarUsuarios from "./GerenciarUsuarios";
import CortesDashboard from "./CortesDashboard";
import RomaneioTab from "./romaneio-tab";
import HistoricoRomaneios from "./HistoricoRomaneios";
import HistoricoEtiquetas from "./HistoricoEtiquetas";
import Compras from "./Compras";
import { registrarEtiqueta, armazenamentoEtiquetas } from "./etiquetasApi";
import PopsDocumentos from "./PopsDocumentos";
import Familias from "./Familias";
import CursoMaker from "./CursoMaker";
import LgpdAdmin from "./LgpdAdmin";
import Mapeamentos, { FaixaMapeamentos } from "./Mapeamentos";
import SinoNotificacoes from "./Notificacoes";
import { supabase } from "./supabaseClient";
import { urlAssinada, auditar } from "./storageSeguro";
const EtiquetasTab = lazy(() => import("./etiquetas-tab"));

// Detecta (antes do Supabase limpar a URL) se a pessoa chegou por um link enviado por e-mail
const VEIO_DE_LINK = typeof window !== "undefined" &&
  (/type=(magiclink|recovery|signup|invite)/.test(window.location.hash) || /[?&]code=/.test(window.location.search));


const font = "'Circular Std', 'Nunito', 'Helvetica Neue', Arial, sans-serif";
const TH = { padding: "8px 14px", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" };

const CLUSTER_PT = {
  Diamond: "Diamante",
  Gold:    "Ouro",
  Silver:  "Prata",
  Bronze:  "Bronze",
};

const CLUSTER_INFO = {
  Diamond: { bg: "#00C7F4", text: "#000", emoji: "D" },
  Gold:    { bg: "#FFD902", text: "#000", emoji: "G" },
  Silver:  { bg: "#e5e5e5", text: "#111", emoji: "S" },
  Bronze:  { bg: "#FFA300", text: "#000", emoji: "B" },
};

function calcularCluster(total) {
  if (total >= 500) return "Diamond";
  if (total >= 300) return "Gold";
  if (total >= 100) return "Silver";
  return "Bronze";
}

// Escapa texto vindo do banco antes de colocá-lo em HTML gerado (relatórios/PDF)
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const SEGMENTOS = ["Infantil", "Fundamental 1", "Fundamental 2", "Ensino Medio", "Outros"];

function removerAcentos(str) {
  return str.replace(/[áàãâä]/g, "a").replace(/[éèêë]/g, "e").replace(/[íìîï]/g, "i")
    .replace(/[óòõôö]/g, "o").replace(/[úùûü]/g, "u").replace(/[ç]/g, "c")
    .replace(/[ÁÀÃÂä]/g, "a").replace(/[ÉÈÊË]/g, "e").replace(/[ÍÌÎÏ]/g, "i")
    .replace(/[ÓÒÕÔÖ]/g, "o").replace(/[ÚÙÛÜ]/g, "u").replace(/[Ç]/g, "c");
}

// Regra de caixas base: padrão 1 caixa a cada 4 alunos.
// Exceções: Colégio Belo Futuro = 1 a cada 3 alunos; projetos Produsom e Resgate em ação = 1 projeto por aluno e complementar de 1 para cada 7 alunos.
const normRegra = (x) => removerAcentos(String(x || "").toLowerCase()).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const PROJETOS_UM_POR_ALUNO = ["produsom", "resgate em acao"];
function divisorBase(escolaNome, projeto) {
  const p = normRegra(projeto);
  if (PROJETOS_UM_POR_ALUNO.some((x) => p.includes(x))) return 1;
  if (normRegra(escolaNome).includes("belo futuro")) return 3;
  return 4;
}
const caixasBase = (turmas, escolaNome, projeto) => {
  const d = divisorBase(escolaNome, projeto);
  return (turmas || []).reduce((a, t) => a + Math.ceil((t.num_alunos || 0) / d), 0);
};

function categorizarSegmento(serie) {
  const s = removerAcentos((serie || "").toLowerCase());
  // Ensino Médio primeiro: "1º ano EM" começa como "1º ano" e cairia no Fundamental 1
  if (/(^|[^a-z])em($|[^a-z])|medio|media|ensino.medio|^[123]\s*[ºª°ao]?\s*serie/.test(s)) return "Ensino Medio";
  if (/berc|maternal|jardim|pre.escola|pre\s*escola|infantil|creche/.test(s) || /^pre$/.test(s.trim()) || /(^|[^a-z])(ei|g[1-5])($|[^a-z0-9])|grupo\s*[1-5]/.test(s)) return "Infantil";
  // Aceita º (U+00BA), ª, ° e o/a: "6º ano", "6° ano", "6o ano", "6 ano"
  if (/^[1-5]\s*[ºª°ao]?\s*ano/.test(s) || /primeiro|segundo|terceiro|quarto|quinto/.test(s)) return "Fundamental 1";
  if (/^[6-9]\s*[ºª°ao]?\s*ano/.test(s) || /sexto|setimo|oitavo|nono/.test(s)) return "Fundamental 2";
  return "Outros";
}

function LogoMM({ size = 56, cor = "#111" }) {
  const textFill = cor === "#111" || cor === "#000" ? "#fff" : "#111";
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="35" fill="none" stroke={cor} strokeWidth="3" strokeDasharray="8,5" />
      <circle cx="40" cy="40" r="21" fill="none" stroke={cor} strokeWidth="8" />
      <circle cx="57" cy="13" r="9" fill={cor} />
      <text x="57" y="17.5" textAnchor="middle" fill={textFill} fontSize="10" fontWeight="800" fontFamily="Arial,sans-serif">m</text>
    </svg>
  );
}

async function assinarHist(h) {
  if (!h) return h;
  const [assinatura_url, calendario_url] = await Promise.all([
    urlAssinada("signatures", h.assinatura_url, 3600), urlAssinada("calendars", h.calendario_url, 3600),
  ]);
  return { ...h, assinatura_url, calendario_url };
}

// Abre a janela no clique (evita bloqueio de pop-up) e monta o PDF após obter links temporários
async function gerarPDF(escola, detalhes, hist) {
  const win = window.open("", "_blank");
  const h = await assinarHist(hist);
  gerarPDFBase(escola, detalhes, h, win);
}

function gerarPDFBase(escola, detalhes, hist, win) {
  // O envio guarda uma cópia completa do que foi preenchido; ela tem prioridade sobre a tabela de escolas
  const snap = (hist && hist.dados_snapshot) || {};
  const dg = snap.dadosGerais || {};
  const pick = (a, b) => (a !== undefined && a !== null && String(a).trim() !== "" ? a : b);

  const seriesPdf = Array.isArray(snap.series) && snap.series.length > 0
    ? snap.series.map(sr => ({ serie: sr.serie, projeto: sr.projeto, turmas: sr.turmas || [] }))
    : (detalhes ? detalhes.series.map(sr => ({
        serie: sr.serie, projeto: sr.projeto,
        turmas: detalhes.turmas.filter(t => t.grade_class_id === sr.id),
      })) : []);

  const seriesHtml = seriesPdf.length > 0
    ? seriesPdf.map(sr => {
        const sub = sr.turmas.reduce((a, t) => a + (parseInt(t.num_alunos, 10) || 0), 0);
        return `
          <tr><td colspan="3" style="background:#f5f5f5;font-weight:700;padding:8px 14px;font-size:12px;">${esc(sr.serie)}${sr.projeto ? ` — Projeto: ${esc(sr.projeto)}` : ""} <span style="font-weight:400;color:#666;">(${sub} alunos)</span></td></tr>
          ${sr.turmas.map(t => `
            <tr>
              <td style="padding:7px 14px 7px 28px;">Turma ${esc(t.turma)}</td>
              <td style="padding:7px 14px;">${esc(t.num_alunos)} alunos</td>
              <td style="padding:7px 14px;">${esc(t.professor_maker || "—")}</td>
            </tr>
          `).join("")}
        `;
      }).join("")
    : "<tr><td colspan='3'>Sem dados</td></tr>";

  const fmtDate = (val) => val ? new Date(String(val).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";

  const rua = pick(dg.logradouro, escola.rua);
  const enderecoMontado = [
    rua && `${rua}${pick(dg.numero, escola.numero) ? ", " + pick(dg.numero, escola.numero) : ""}${pick(dg.complemento, escola.complemento) ? " — " + pick(dg.complemento, escola.complemento) : ""}`,
    pick(dg.bairro, escola.bairro),
    [pick(dg.cidade, escola.cidade), pick(dg.estado, escola.estado)].filter(Boolean).join(" — "),
  ].filter(Boolean).join(" · ");
  const enderecoCompleto = esc(enderecoMontado || escola.endereco || "—");
  const cep = pick(dg.cep, escola.cep);

  const responsavelEscola = pick(dg.responsavel, escola.responsavel_escola);
  const telefone = pick(dg.telefone, escola.telefone);
  const tipoFrete = pick(dg.tipo_frete, escola.tipo_frete);
  const dataInicio = pick(dg.data_inicio, escola.data_inicio);
  const dataReceb = pick(dg.data_recebimento, escola.data_recebimento);
  const programa = pick(dg.programa, escola.programa);
  const idioma = pick(dg.idioma_material, escola.idioma_material);
  const salasMaker = pick(dg.num_salas_maker, escola.num_salas_maker);

  win.document.write(`
    <!DOCTYPE html><html><head>
    <meta charset="UTF-8">
    <title>Alunado — ${esc(escola.nome)}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: Arial, sans-serif; font-size: 13px; color: #111; background: #fff; padding: 24px; max-width: 800px; margin: 0 auto; }
      .print-btn { background: #39DF18; border: none; padding: 10px 22px; font-size: 13px; font-weight: 700; cursor: pointer; border-radius: 4px; margin-bottom: 20px; }
      .header { background: #39DF18; padding: 20px 24px; border-radius: 4px; margin-bottom: 20px; }
      .header h1 { font-size: 18px; font-weight: 800; }
      .header p { font-size: 11px; margin-top: 4px; opacity: 0.7; }
      .section { border: 1px solid #ddd; border-radius: 4px; overflow: hidden; margin-bottom: 16px; page-break-inside: avoid; }
      .sec-title { background: #111; color: #fff; padding: 9px 16px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; }
      .sec-body { padding: 16px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .f-label { font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 2px; }
      .f-val { font-weight: 600; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { padding: 7px 14px; border: 1px solid #e5e5e5; text-align: left; }
      th { background: #f5f5f5; font-size: 10px; font-weight: 700; text-transform: uppercase; }
      .total-box { margin-top: 14px; background: #111; color: #39DF18; border-radius: 4px; padding: 14px 18px; }
      .total-num { font-size: 32px; font-weight: 800; line-height: 1; }
      .total-label { font-size: 10px; color: #aaa; text-transform: uppercase; margin-top: 4px; }
      .sig-img { max-height: 70px; border: 1px solid #ddd; border-radius: 4px; margin-top: 8px; }
      @media print { .print-btn { display: none; } body { padding: 0; } }
    </style>
    </head><body>
    <button class="print-btn" onclick="window.print()">Imprimir / Salvar como PDF</button>
    <div class="header">
      <h1>Mundo Maker — Formulário de Alunado</h1>
      <p>Enviado em: ${new Date(escola.data_submissao).toLocaleDateString("pt-BR")}</p>
    </div>
    <div class="section">
      <div class="sec-title">1. Dados da Escola</div>
      <div class="sec-body">
        <div class="grid">
          <div><div class="f-label">Nome</div><div class="f-val">${esc(escola.nome)}</div></div>
          <div><div class="f-label">Responsável</div><div class="f-val">${esc(responsavelEscola || "—")}</div></div>
          <div><div class="f-label">Telefone</div><div class="f-val">${esc(telefone || "—")}</div></div>
          <div><div class="f-label">CEP</div><div class="f-val">${esc(cep || "—")}</div></div>
          <div style="grid-column:1/-1"><div class="f-label">Endereço</div><div class="f-val">${enderecoCompleto}</div></div>
          <div><div class="f-label">Tipo de Frete</div><div class="f-val">${esc(tipoFrete || "—")}</div></div>
          <div><div class="f-label">Início das Aulas</div><div class="f-val">${fmtDate(dataInicio)}</div></div>
          <div><div class="f-label">Recebimento do Material</div><div class="f-val">${fmtDate(dataReceb)}</div></div>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="sec-title">2. Programa e Idioma</div>
      <div class="sec-body">
        <div class="grid">
          <div><div class="f-label">Programa</div><div class="f-val">${esc(programa || "—")}</div></div>
          <div><div class="f-label">Idioma do Material</div><div class="f-val">${esc(idioma || "—")}</div></div>
          <div><div class="f-label">Salas Maker da Escola</div><div class="f-val">${esc(salasMaker ?? "—")}</div></div>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="sec-title">3. Séries e Turmas</div>
      <div class="sec-body">
        <table>
          <thead><tr><th>Série / Turma</th><th>Alunos</th><th>Professor Maker</th></tr></thead>
          <tbody>${seriesHtml}</tbody>
        </table>
        <div class="total-box">
          <div class="total-num">${escola.total_alunos?.toLocaleString("pt-BR") || 0}</div>
          <div class="total-label">Total de Alunos${escola.cluster ? ` · Cluster ${esc(escola.cluster)}` : ""}</div>
        </div>
      </div>
    </div>
    ${hist ? `
    <div class="section">
      <div class="sec-title">4. Responsável pelo Preenchimento</div>
      <div class="sec-body">
        <div><div class="f-label">Nome</div><div class="f-val">${esc(hist.responsavel_preenchimento || "—")}</div></div>
        ${hist.assinatura_url ? `<div style="margin-top:12px;"><div class="f-label">Assinatura</div><img class="sig-img" src="${esc(hist.assinatura_url)}" /></div>` : ""}
      </div>
    </div>
    ` : ""}
    ${hist && hist.calendario_url ? `
    <div class="section">
      <div class="sec-title">5. Calendário Escolar</div>
      <div class="sec-body">
        <div class="f-label">Arquivo Anexado</div>
        <div class="f-val" style="margin-top:4px;">${esc(hist.calendario_nome || "Calendário")}</div>
        <a href="${esc(hist.calendario_url)}" target="_blank" style="display:inline-block;margin-top:8px;color:#0066cc;font-size:12px;">Abrir arquivo</a>
      </div>
    </div>
    ` : ""}
    </body></html>
  `);
  win.document.close();
}

function gerarPDFCiclo(ciclo) {
  const snapshot = ciclo.snapshot || [];
  const fmtDate = (val) => val ? new Date(val).toLocaleDateString("pt-BR") : "—";
  const porCluster = ["Diamond", "Gold", "Silver", "Bronze"].map(c => ({
    cluster: c,
    label: CLUSTER_PT[c],
    count: snapshot.filter(e => e.cluster === c).length,
    alunos: snapshot.filter(e => e.cluster === c).reduce((a, e) => a + (e.total_alunos || 0), 0),
  }));
  const escolasHtml = snapshot.map((e, i) => `
    <tr style="background:${i % 2 === 0 ? "#fff" : "#f9f9f9"}">
      <td style="padding:8px 14px;font-weight:600;">${esc(e.nome)}</td>
      <td style="padding:8px 14px;">${esc(e.programa || "—")}</td>
      <td style="padding:8px 14px;">${CLUSTER_PT[e.cluster] || e.cluster || "—"}</td>
      <td style="padding:8px 14px;">${esc(e.tipo_frete || "—")}</td>
      <td style="padding:8px 14px;font-weight:700;text-align:right;">${(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
    </tr>
  `).join("");

  const win = window.open("", "_blank");
  win.document.write(`
    <!DOCTYPE html><html><head>
    <meta charset="UTF-8">
    <title>Relatório —${esc(ciclo.nome)}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: Arial, sans-serif; font-size: 13px; color: #111; background: #fff; padding: 24px; max-width: 900px; margin: 0 auto; }
      .print-btn { background: #39DF18; border: none; padding: 10px 22px; font-size: 13px; font-weight: 700; cursor: pointer; border-radius: 4px; margin-bottom: 20px; }
      .header { background: #111; color: #fff; padding: 24px 28px; border-radius: 6px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
      .header h1 { font-size: 22px; font-weight: 800; }
      .header .sub { font-size: 12px; color: #aaa; margin-top: 4px; }
      .kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
      .kpi { border-radius: 6px; padding: 20px 24px; }
      .kpi-num { font-size: 40px; font-weight: 800; line-height: 1; }
      .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
      .cluster-grid { display: grid; grid-template-columns: repeat(4,1fr); gap: 12px; margin-bottom: 20px; }
      .cluster-card { border-radius: 6px; padding: 16px; }
      .cluster-num { font-size: 28px; font-weight: 800; }
      .cluster-label { font-size: 10px; font-weight: 700; text-transform: uppercase; margin-top: 2px; }
      .cluster-alunos { font-size: 11px; margin-top: 4px; opacity: 0.75; }
      .section { border: 1px solid #e5e5e5; border-radius: 6px; overflow: hidden; margin-bottom: 16px; }
      .sec-title { background: #f5f5f5; padding: 10px 18px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #555; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { padding: 9px 14px; background: #f0f0f0; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #777; text-align: left; border-bottom: 1px solid #e5e5e5; }
      td { border-bottom: 1px solid #f0f0f0; }
      @media print { .print-btn { display: none; } }
    </style>
    </head><body>
    <button class="print-btn" onclick="window.print()">Imprimir / Salvar como PDF</button>
    <div class="header">
      <div>
        <div style="font-size:11px;color:#aaa;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Mundo Maker — Relatório de Ciclo</div>
        <h1>${esc(ciclo.nome)}</h1>
        <div class="sub">${fmtDate(ciclo.data_inicio)} até ${fmtDate(ciclo.data_encerramento)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;color:#aaa;">Total de escolas</div>
        <div style="font-size:28px;font-weight:800;color:#39DF18;">${ciclo.total_escolas || snapshot.length}</div>
      </div>
    </div>
    <div class="kpi-grid">
      <div class="kpi" style="background:#39DF18;">
        <div class="kpi-num">${(ciclo.total_alunos || 0).toLocaleString("pt-BR")}</div>
        <div class="kpi-label">Total de Alunos no Ciclo</div>
      </div>
      <div class="kpi" style="background:#f5f5f5;">
        <div class="kpi-num">${ciclo.total_escolas || snapshot.length}</div>
        <div class="kpi-label">Escolas Cadastradas</div>
      </div>
    </div>
    <div class="cluster-grid">
      ${porCluster.map(c => `
        <div class="cluster-card" style="background:${CLUSTER_INFO[c.cluster].bg};color:${CLUSTER_INFO[c.cluster].text};">
          <div class="cluster-num">${c.count}</div>
          <div class="cluster-label">${c.label}</div>
          <div class="cluster-alunos">${c.alunos.toLocaleString("pt-BR")} alunos</div>
        </div>
      `).join("")}
    </div>
    ${snapshot.length > 0 ? `
    <div class="section">
      <div class="sec-title">Escolas do Ciclo (${snapshot.length})</div>
      <table>
        <thead><tr><th>Escola</th><th>Programa</th><th>Cluster</th><th>Frete</th><th style="text-align:right;">Alunos</th></tr></thead>
        <tbody>${escolasHtml}</tbody>
        <tfoot>
          <tr style="background:#111;">
            <td colspan="4" style="padding:10px 14px;font-weight:700;color:#fff;">TOTAL</td>
            <td style="padding:10px 14px;font-weight:800;color:#39DF18;text-align:right;">${(ciclo.total_alunos || 0).toLocaleString("pt-BR")}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    ` : ""}
    </body></html>
  `);
  win.document.close();
}

function ModalEncerrarCiclo({ cicloAtivo, totalAlunos, totalEscolas, escolas, onConfirmar, onClose }) {
  const [nome, setNome] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [qtdRomaneios, setQtdRomaneios] = useState(null);

  useEffect(() => {
    const now = new Date();
    const semestre = now.getMonth() < 6 ? "1" : "2";
    setNome(`Ciclo ${semestre}S ${now.getFullYear()}`);
    supabase.from("romaneios_historico")
      .select("id", { count: "exact", head: true })
      .is("ciclo_nome", null)
      .then(({ count }) => setQtdRomaneios(count ?? 0));
  }, []);

  const porCluster = ["Diamond", "Gold", "Silver", "Bronze"].map(c => ({
    cluster: c,
    count:  escolas.filter(e => e.cluster === c).length,
    alunos: escolas.filter(e => e.cluster === c).reduce((a, e) => a + (e.total_alunos || 0), 0),
  }));

  async function handleConfirmar() {
    if (!nome.trim() || carregando) return;
    setCarregando(true);
    await onConfirmar(nome.trim());
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: 20, fontFamily: font }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 520, boxShadow: "0 8px 40px rgba(0,0,0,0.3)", overflow: "hidden" }}>
        <div style={{ background: "#e53935", padding: "20px 28px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#fff" }}>Encerrar Ciclo</div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.75)", marginTop: 4 }}>Os dados serão salvos no histórico e os contadores zerados</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.8)", fontSize: 22, cursor: "pointer", lineHeight: 1 }}>x</button>
        </div>
        <div style={{ padding: "20px 28px", background: "#fafafa", borderBottom: "1px solid #eee" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: 1, marginBottom: 14 }}>Resumo do Ciclo Atual</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <div style={{ background: "#111", borderRadius: 8, padding: "16px 20px" }}>
              <div style={{ fontSize: 32, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalAlunos.toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase", marginTop: 4 }}>Total de Alunos</div>
            </div>
            <div style={{ background: "#fff", border: "2px solid #f0f0f0", borderRadius: 8, padding: "16px 20px" }}>
              <div style={{ fontSize: 32, fontWeight: 800, color: "#111", lineHeight: 1 }}>{totalEscolas}</div>
              <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", marginTop: 4 }}>Escolas Cadastradas</div>
            </div>
          </div>
          {qtdRomaneios != null && (
            <div style={{ fontSize: 12, color: "#555", marginBottom: 10, fontWeight: 600 }}>
              Romaneios fechados neste ciclo: {qtdRomaneios}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {porCluster.filter(c => c.count > 0).map(({ cluster, count, alunos }) => (
              <div key={cluster} style={{ background: CLUSTER_INFO[cluster].bg, color: CLUSTER_INFO[cluster].text, borderRadius: 6, padding: "5px 10px", fontSize: 11, fontWeight: 700 }}>
                {CLUSTER_PT[cluster]}: {count} escola{count !== 1 ? "s" : ""} - {alunos.toLocaleString("pt-BR")} alunos
              </div>
            ))}
          </div>
        </div>
        <div style={{ padding: "20px 28px" }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: 0.8, display: "block", marginBottom: 8 }}>Nome do Ciclo (vale para o Histórico de Ciclos e o de Romaneios)</label>
          <input
            value={nome}
            onChange={e => setNome(e.target.value)}
            placeholder="Ex: Ciclo 1S 2025"
            style={{ width: "100%", padding: "11px 14px", border: "2px solid #ddd", borderRadius: 6, fontSize: 14, fontFamily: font, boxSizing: "border-box", marginBottom: 14 }}
          />
          <div style={{ background: "#fff8e1", border: "1.5px solid #FFD902", borderRadius: 6, padding: "12px 16px", marginBottom: 20, fontSize: 12, color: "#7a6000", lineHeight: 1.5 }}>
            Após encerrar, as escolas, os cortes e os romaneios deste ciclo serão arquivados com esse nome, e os formulários e contadores zerados para um novo ciclo. Esta ação não pode ser desfeita.
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <button onClick={onClose} style={{ flex: 1, padding: "12px", background: "#f0f0f0", color: "#333", border: "none", borderRadius: 6, fontSize: 13, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              Cancelar
            </button>
            <button onClick={handleConfirmar} disabled={carregando || !nome.trim()}
              style={{ flex: 2, padding: "12px", background: carregando || !nome.trim() ? "#ccc" : "#e53935", color: "#fff", border: "none", borderRadius: 6, fontSize: 13, fontWeight: 800, fontFamily: font, cursor: carregando || !nome.trim() ? "not-allowed" : "pointer" }}>
              {carregando ? "Encerrando..." : "Encerrar e Iniciar Novo Ciclo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ModalEscolaHistorico({ escola, onClose }) {
  const [envios, setEnvios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [envioSelecionado, setEnvioSelecionado] = useState(null);

  useEffect(() => {
    if (!escola) return;
    async function buscar() {
      setLoading(true);
      const { data: histories } = await supabase
        .from("alunado_history")
        .select("*")
        .eq("school_id", escola.id)
        .order("data_submissao", { ascending: false });

      const [{ data: gc }, { data: cl }] = await Promise.all([
        supabase.from("grade_classes").select("id, serie, ordem").eq("school_id", escola.id).order("ordem"),
        supabase.from("classes").select("grade_class_id, turma, num_alunos, professor_maker").eq("school_id", escola.id),
      ]);
      const items = await Promise.all((histories || []).map(async h => ({ ...(await assinarHist(h)), series: gc || [], turmas: cl || [] })));
      setEnvios(items);
      setLoading(false);
    }
    buscar();
  }, [escola]); // eslint-disable-line

  if (!escola) return null;
  const clus = escola.cluster || "Bronze";

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 3000, padding: 20, fontFamily: font }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 680, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 8px 40px rgba(0,0,0,0.3)" }}>
        <div style={{ background: "#111", padding: "18px 24px", borderRadius: "10px 10px 0 0", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, zIndex: 1 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#fff" }}>{escola.nome}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              <span style={{ background: CLUSTER_INFO[clus]?.bg, color: CLUSTER_INFO[clus]?.text, padding: "2px 10px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>{CLUSTER_PT[clus]}</span>
              <span style={{ color: "#39DF18", fontWeight: 700, fontSize: 13 }}>{(escola.total_alunos || 0).toLocaleString("pt-BR")} alunos</span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "#aaa", fontSize: 22, cursor: "pointer" }}>x</button>
        </div>

        <div style={{ padding: "16px 24px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: 40, color: "#aaa" }}>Carregando formulários...</div>
          ) : envios.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40, color: "#aaa" }}>Nenhum formulário encontrado.</div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              {envios.map((env, idx) => {
                const expanded = envioSelecionado === idx;
                const totalEnv = env.total_alunos || env.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
                const seriesComTurmas = env.series.map(s => ({ ...s, turmas: env.turmas.filter(t => t.grade_class_id === s.id) }));
                return (
                  <div key={env.id} style={{ border: "1.5px solid #e5e5e5", borderRadius: 8, overflow: "hidden" }}>
                    <div style={{ background: "#f9f9f9", padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#111" }}>
                          Envio #{envios.length - idx} — {new Date(env.data_submissao).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}
                        </div>
                        <div style={{ fontSize: 11, color: "#888", marginTop: 2 }}>
                          {env.responsavel_preenchimento && `Resp: ${env.responsavel_preenchimento} · `}{totalEnv.toLocaleString("pt-BR")} alunos
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button onClick={() => gerarPDF(escola, { series: env.series, turmas: env.turmas }, env)}
                          style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "6px 12px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                          PDF
                        </button>
                        {env.calendario_url && (
                          <a href={env.calendario_url} target="_blank" rel="noreferrer"
                            style={{ background: "#00C7F4", color: "#000", border: "none", borderRadius: 4, padding: "6px 12px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer", textDecoration: "none" }}>
                            Calendário
                          </a>
                        )}
                        <button onClick={() => setEnvioSelecionado(expanded ? null : idx)}
                          style={{ background: "#111", color: "#fff", border: "none", borderRadius: 4, padding: "6px 12px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                          {expanded ? "Fechar" : "Ver Séries"}
                        </button>
                      </div>
                    </div>
                    {expanded && (
                      <div style={{ padding: "14px 18px", borderTop: "1px solid #eee" }}>
                        {seriesComTurmas.map(serie => (
                          <div key={serie.id} style={{ marginBottom: 12 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: "#111", background: "#f5f5f5", padding: "5px 10px", borderRadius: 4, marginBottom: 6 }}>{serie.serie}</div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingLeft: 8 }}>
                              {serie.turmas.map((t, i) => (
                                <div key={i} style={{ background: "#fff", border: "1.5px solid #e8e8e8", borderRadius: 6, padding: "7px 12px", fontSize: 12, minWidth: 100 }}>
                                  <div style={{ fontWeight: 700, color: "#111" }}>Turma {t.turma}</div>
                                  <div style={{ color: "#39DF18", fontWeight: 800, fontSize: 15 }}>{t.num_alunos}</div>
                                  {t.professor_maker && <div style={{ color: "#888", fontSize: 10, marginTop: 2 }}>{t.professor_maker}</div>}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                        {env.assinatura_url && (
                          <div style={{ marginTop: 10 }}>
                            <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase", marginBottom: 4 }}>Assinatura</div>
                            <img src={env.assinatura_url} alt="assinatura" style={{ maxHeight: 60, border: "1px solid #ddd", borderRadius: 4 }} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ModalCicloDetalhe({ ciclo, onClose }) {
  const snapshot = ciclo.snapshot || [];
  const fmtDate = (val) => val ? new Date(val).toLocaleDateString("pt-BR") : "—";
  const [escolaHist, setEscolaHist] = useState(null);
  const porCluster = ["Diamond", "Gold", "Silver", "Bronze"].map(c => ({
    cluster: c,
    count:  snapshot.filter(e => e.cluster === c).length,
    alunos: snapshot.filter(e => e.cluster === c).reduce((a, e) => a + (e.total_alunos || 0), 0),
  }));

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: 20, fontFamily: font }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 720, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 8px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ background: "#111", padding: "20px 28px", borderRadius: "10px 10px 0 0", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, zIndex: 1 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#fff" }}>{ciclo.nome}</div>
            <div style={{ fontSize: 12, color: "#aaa", marginTop: 4 }}>{fmtDate(ciclo.data_inicio)} — {fmtDate(ciclo.data_encerramento)}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "#aaa", fontSize: 24, cursor: "pointer" }}>x</button>
        </div>
        <div style={{ padding: "20px 28px", borderBottom: "1px solid #f0f0f0" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div style={{ background: "#111", borderRadius: 8, padding: "20px 24px" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{(ciclo.total_alunos || 0).toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 11, color: "#aaa", textTransform: "uppercase", marginTop: 4 }}>Total de Alunos</div>
            </div>
            <div style={{ background: "#f5f5f5", borderRadius: 8, padding: "20px 24px" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#111", lineHeight: 1 }}>{ciclo.total_escolas || snapshot.length}</div>
              <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4 }}>Escolas Cadastradas</div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10 }}>
            {porCluster.map(({ cluster, count, alunos }) => (
              <div key={cluster} style={{ background: CLUSTER_INFO[cluster].bg, color: CLUSTER_INFO[cluster].text, borderRadius: 6, padding: "12px 14px" }}>
                <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>{count}</div>
                <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", marginTop: 2 }}>{CLUSTER_PT[cluster]}</div>
                <div style={{ fontSize: 10, marginTop: 4, opacity: 0.75 }}>{alunos.toLocaleString("pt-BR")} alunos</div>
              </div>
            ))}
          </div>
        </div>
        {snapshot.length > 0 && (
          <div style={{ padding: "20px 28px" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: 1, marginBottom: 14 }}>
              Escolas do Ciclo ({snapshot.length})
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5" }}>
                    {["Escola", "Programa", "Cluster", "Frete", "Alunos", ""].map(h => (
                      <th key={h} style={{ padding: "9px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {snapshot.map((e, i) => (
                    <tr key={i} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600 }}>{e.nome}</td>
                      <td style={{ padding: "10px 14px", color: "#555", fontSize: 12 }}>{e.programa || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: CLUSTER_INFO[e.cluster]?.bg || "#eee", color: CLUSTER_INFO[e.cluster]?.text || "#000", padding: "2px 8px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>
                          {CLUSTER_PT[e.cluster] || e.cluster || "—"}
                        </span>
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: e.tipo_frete === "CIF" ? "#e8f5e9" : "#fff3e0", color: e.tipo_frete === "CIF" ? "#2e7d32" : "#e65100", padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                          {e.tipo_frete || "—"}
                        </span>
                      </td>
                      <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <button onClick={() => setEscolaHist(e)}
                          style={{ background: "#111", color: "#fff", border: "none", borderRadius: 4, padding: "5px 10px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                          Ver PDFs
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr style={{ borderTop: "2px solid #111", background: "#f5f5f5" }}>
                    <td colSpan={4} style={{ padding: "10px 14px", fontWeight: 700, fontSize: 12 }}>TOTAL DO CICLO</td>
                    <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>{(ciclo.total_alunos || 0).toLocaleString("pt-BR")}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div style={{ padding: "16px 28px", borderTop: "1px solid #f0f0f0", display: "flex", justifyContent: "flex-end" }}>
          <button onClick={() => gerarPDFCiclo(ciclo)}
            style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "9px 20px", fontSize: 13, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
            Gerar PDF do Ciclo
          </button>
        </div>
      </div>
      {escolaHist && <ModalEscolaHistorico escola={escolaHist} onClose={() => setEscolaHist(null)} />}
    </div>
  );
}

function HistoricoCiclos({ ciclos, onVoltar }) {
  const [cicloSelecionado, setCicloSelecionado] = useState(null);
  const fmtDate = (val) => val ? new Date(val).toLocaleDateString("pt-BR") : "—";
  const totalGeralAlunos  = ciclos.reduce((a, c) => a + (c.total_alunos || 0), 0);
  const totalGeralEscolas = ciclos.reduce((a, c) => a + (c.total_escolas || 0), 0);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px", fontFamily: font }}>
      <div style={{ marginBottom: 28 }}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666", fontSize: 13, cursor: "pointer", fontFamily: font, padding: 0, marginBottom: 8, display: "block" }}>
          Voltar ao Dashboard
        </button>
        <div style={{ fontSize: 26, fontWeight: 800, color: "#111" }}>Histórico de Ciclos</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>{ciclos.length} ciclo{ciclos.length !== 1 ? "s" : ""} encerrado{ciclos.length !== 1 ? "s" : ""}</div>
      </div>

      {ciclos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 28 }}>
          <div style={{ background: "#111", borderRadius: 8, padding: "22px 28px" }}>
            <div style={{ fontSize: 44, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalGeralAlunos.toLocaleString("pt-BR")}</div>
            <div style={{ fontSize: 11, color: "#aaa", textTransform: "uppercase", marginTop: 6 }}>Total Histórico de Alunos</div>
          </div>
          <div style={{ background: "#fff", borderRadius: 8, padding: "22px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <div style={{ fontSize: 44, fontWeight: 800, color: "#111", lineHeight: 1 }}>{totalGeralEscolas}</div>
            <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 6 }}>Total Histórico de Escolas</div>
          </div>
        </div>
      )}

      {ciclos.length === 0 ? (
        <div style={{ background: "#fff", borderRadius: 8, padding: "60px 40px", textAlign: "center", color: "#aaa", fontSize: 15, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          Nenhum ciclo encerrado ainda. Os ciclos aparecerão aqui após serem finalizados.
        </div>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {ciclos.map(ciclo => {
            const snapshot = ciclo.snapshot || [];
            const porCluster = ["Diamond", "Gold", "Silver", "Bronze"].map(c => ({
              cluster: c,
              count: snapshot.filter(e => e.cluster === c).length,
            }));
            return (
              <div key={ciclo.id} style={{ background: "#fff", borderRadius: 8, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                <div style={{ background: "#111", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: "#fff" }}>{ciclo.nome}</div>
                    <div style={{ fontSize: 12, color: "#aaa", marginTop: 3 }}>{fmtDate(ciclo.data_inicio)} — {fmtDate(ciclo.data_encerramento)}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 28, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{(ciclo.total_alunos || 0).toLocaleString("pt-BR")}</div>
                      <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>alunos</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 28, fontWeight: 800, color: "#fff", lineHeight: 1 }}>{ciclo.total_escolas || snapshot.length}</div>
                      <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>escolas</div>
                    </div>
                  </div>
                </div>
                <div style={{ padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {porCluster.filter(c => c.count > 0).map(({ cluster, count }) => (
                      <span key={cluster} style={{ background: CLUSTER_INFO[cluster].bg, color: CLUSTER_INFO[cluster].text, padding: "3px 10px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>
                        {CLUSTER_PT[cluster]}: {count}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button onClick={() => gerarPDFCiclo(ciclo)}
                      style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "7px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                      Gerar PDF
                    </button>
                    <button onClick={() => setCicloSelecionado(ciclo)}
                      style={{ background: "#111", color: "#fff", border: "none", borderRadius: 4, padding: "7px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                      Ver Detalhes
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {cicloSelecionado && (
        <ModalCicloDetalhe ciclo={cicloSelecionado} onClose={() => setCicloSelecionado(null)} />
      )}
    </div>
  );
}

// Atualiza os dados sozinho: a cada 30 s (com a aba visível) e quando a pessoa volta para a janela
function useAutoAtualizar(fn, ms = 30000) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    const rodar = () => { if (document.visibilityState === "visible") ref.current(); };
    const t = setInterval(rodar, ms);
    document.addEventListener("visibilitychange", rodar);
    window.addEventListener("focus", rodar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", rodar); window.removeEventListener("focus", rodar); };
  }, [ms]);
}
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function EscolasDashboard({ onVoltar }) {
  const [escolas, setEscolas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [escolaSel, setEscolaSel] = useState(null);
  const [atualizadoEm, setAtualizadoEm] = useState("");

  const carregar = useCallback(async (silencioso = false) => {
      if (!silencioso) setLoading(true);
      const [{ data: schools }, { data: histories }, { data: allGC }, { data: allCL }] = await Promise.all([
        supabase.from("schools").select("*").order("nome"),
        supabase.from("alunado_history").select("school_id, total_alunos, cluster, data_submissao").order("data_submissao", { ascending: false }),
        supabase.from("grade_classes").select("id, school_id, serie"),
        supabase.from("classes").select("school_id, grade_class_id, num_alunos"),
      ]);

      const nomesVistos = new Set();
      const resultado = [];

      (schools || []).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).forEach(escola => {
        const nomeNorm = (escola.nome || "").trim().toLowerCase();
        if (nomesVistos.has(nomeNorm)) return;
        nomesVistos.add(nomeNorm);

        const idsNome = (schools || []).filter(s => (s.nome || "").trim().toLowerCase() === nomeNorm).map(s => s.id);
        const histRecente = (histories || []).find(h => idsNome.includes(h.school_id));
        const idAtual = histRecente ? histRecente.school_id : escola.id;
        const dadosEscola = (schools || []).find(s => s.id === idAtual) || escola;

        const turmas = (allCL || []).filter(c => c.school_id === idAtual);
        const series = (allGC || []).filter(g => g.school_id === idAtual);

        const segMap = {};
        SEGMENTOS.forEach(s => { segMap[s] = 0; });
        series.forEach(gc => {
          const seg = categorizarSegmento(gc.serie);
          const turmasGC = turmas.filter(t => t.grade_class_id === gc.id);
          segMap[seg] = (segMap[seg] || 0) + turmasGC.reduce((a, t) => a + (t.num_alunos || 0), 0);
        });

        const totalCalc = turmas.reduce((a, c) => a + (c.num_alunos || 0), 0);
        resultado.push({
          ...dadosEscola,
          total_alunos:   histRecente ? histRecente.total_alunos : totalCalc,
          cluster:        histRecente ? histRecente.cluster : calcularCluster(totalCalc),
          data_submissao: histRecente ? histRecente.data_submissao : dadosEscola.created_at,
          segmentos:      segMap,
        });
      });

      setEscolas(resultado);
      setLoading(false);
      setAtualizadoEm(horaAgora());
  }, []);
  useEffect(() => { carregar(false); }, [carregar]);
  useAutoAtualizar(() => carregar(true), 30000);

  const filtradas = escolas.filter(e => (e.nome || "").toLowerCase().includes(busca.toLowerCase()));
  const totalGeral = escolas.reduce((a, e) => a + (e.total_alunos || 0), 0);
  const segTotais = {};
  SEGMENTOS.forEach(s => { segTotais[s] = escolas.reduce((a, e) => a + (e.segmentos?.[s] || 0), 0); });

  const SEG_COLORS = {
    "Infantil":       "#00C7F4",
    "Fundamental 1":  "#39DF18",
    "Fundamental 2":  "#FFD902",
    "Ensino Medio":   "#FFA300",
    "Outros":         "#ccc",
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 20px", fontFamily: font }}>
      <div style={{ marginBottom: 28 }}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666", fontSize: 13, cursor: "pointer", fontFamily: font, padding: 0, marginBottom: 8, display: "block" }}>
          Voltar ao Dashboard
        </button>
        <div style={{ fontSize: 26, fontWeight: 800, color: "#111" }}>Escolas</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>{escolas.length} escola{escolas.length !== 1 ? "s" : ""} cadastrada{escolas.length !== 1 ? "s" : ""} (todos os ciclos)
          <span style={{ marginLeft: 12, color: "#999" }}>Atualiza sozinho · última: {atualizadoEm || "—"}</span>
          <button onClick={() => carregar(true)} style={{ marginLeft: 10, background: "none", border: "1px solid #ccc", borderRadius: 4, padding: "2px 10px", fontSize: 12, cursor: "pointer", fontFamily: font }}>↻ Atualizar</button>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "#aaa", fontSize: 15 }}>Carregando...</div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div style={{ background: "#111", borderRadius: 8, padding: "22px 28px" }}>
              <div style={{ fontSize: 44, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalGeral.toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 11, color: "#aaa", textTransform: "uppercase", marginTop: 6 }}>Total de Alunos (todos os ciclos)</div>
            </div>
            <div style={{ background: "#fff", borderRadius: 8, padding: "22px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
              <div style={{ fontSize: 44, fontWeight: 800, color: "#111", lineHeight: 1 }}>{escolas.length}</div>
              <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 6 }}>Escolas Únicas</div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12, marginBottom: 28 }}>
            {SEGMENTOS.filter(s => s !== "Outros" || segTotais["Outros"] > 0).map(seg => (
              <div key={seg} style={{ background: "#fff", borderRadius: 8, padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)", borderTop: `4px solid ${SEG_COLORS[seg]}` }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: "#111", lineHeight: 1 }}>{(segTotais[seg] || 0).toLocaleString("pt-BR")}</div>
                <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4, letterSpacing: 0.5 }}>{seg === "Ensino Medio" ? "Ensino Médio" : seg}</div>
              </div>
            ))}
          </div>

          <div style={{ background: "#fff", borderRadius: 8, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", overflow: "hidden" }}>
            <div style={{ background: "#111", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: 1.5 }}>Lista de Escolas</div>
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar escola..."
                style={{ padding: "7px 12px", borderRadius: 4, border: "none", fontSize: 13, fontFamily: font, width: 220 }} />
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5" }}>
                    {["Escola", "Cluster", "Total", "Infantil", "Fund. 1", "Fund. 2", "Ens. Médio", "Programa", ""].map(h => (
                      <th key={h} style={{ padding: "9px 14px", textAlign: h === "Total" || h === "Infantil" || h === "Fund. 1" || h === "Fund. 2" || h === "Ens. Médio" ? "right" : "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtradas.length === 0 ? (
                    <tr><td colSpan={9} style={{ padding: 32, textAlign: "center", color: "#aaa" }}>Nenhuma escola encontrada.</td></tr>
                  ) : filtradas.map((e, i) => (
                    <tr key={e.id} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "#111", maxWidth: 200 }}>{e.nome}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: CLUSTER_INFO[e.cluster]?.bg || "#eee", color: CLUSTER_INFO[e.cluster]?.text || "#000", padding: "2px 8px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>
                          {CLUSTER_PT[e.cluster] || e.cluster}
                        </span>
                      </td>
                      <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
                      {["Infantil", "Fundamental 1", "Fundamental 2", "Ensino Medio"].map(seg => (
                        <td key={seg} style={{ padding: "10px 14px", textAlign: "right", color: e.segmentos?.[seg] > 0 ? "#111" : "#ccc" }}>
                          {e.segmentos?.[seg] > 0 ? (e.segmentos[seg]).toLocaleString("pt-BR") : "—"}
                        </td>
                      ))}
                      <td style={{ padding: "10px 14px", color: "#666", fontSize: 12 }}>{e.programa || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <button onClick={() => setEscolaSel(e)}
                          style={{ background: "#111", color: "#fff", border: "none", borderRadius: 4, padding: "5px 10px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                          Formulários
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr style={{ borderTop: "2px solid #111", background: "#f5f5f5" }}>
                    <td style={{ padding: "10px 14px", fontWeight: 700, fontSize: 12 }}>TOTAL</td>
                    <td />
                    <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>{totalGeral.toLocaleString("pt-BR")}</td>
                    {["Infantil", "Fundamental 1", "Fundamental 2", "Ensino Medio"].map(seg => (
                      <td key={seg} style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right" }}>{(segTotais[seg] || 0).toLocaleString("pt-BR")}</td>
                    ))}
                    <td colSpan={2} />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {escolaSel && <ModalEscolaHistorico escola={escolaSel} onClose={() => setEscolaSel(null)} />}
    </div>
  );
}

// ─── Base Escolas Dashboard ──────────────────────────────────
// Compara séries escritas de jeitos diferentes: "1º ano", "1º ano EF", "Infantil G4", "Infantil G5", "EI", "Ed. Infantil"...
function chaveSerieSimples(t) {
  const x = String(t || "").toLowerCase();
  if (/(^|[^a-z0-9])g\s*4($|[^a-z0-9])|infantil\D*4($|\D)/.test(x)) return "g4";
  if (/(^|[^a-z0-9])g\s*5($|[^a-z0-9])|infantil\D*5($|\D)/.test(x)) return "ei";   // G5 = Infantil G5 (não é o 5º ano)
  if (/infantil|^\s*ei\b|educa/.test(x)) return "ei";
  const n = (x.match(/\d/) || [""])[0];
  if (/m[eé]dio|\bem\b/.test(x)) return "em" + n;
  return "ef" + n;
}

function InspiramakerDashboard({ onVoltar, onGerarRomaneio, modo = "oficina" }) {
  const ehClass = modo === "class";
  const nomeAba = ehClass ? "Class" : "Inspiramaker";
  const progRot = ehClass ? "MakerLab Class" : "MakerLab Oficina";
  const rotComp = ehClass ? "Coletiva" : "Complementar";
  const legenda = ehClass
    ? "1 projeto por aluno; caixa coletiva: 1 para cada 7 alunos da série (arredondado para cima)"
    : "1 caixa a cada 4 alunos (arredondado para cima; Belo Futuro: a cada 3; Produsom e Resgate em ação: 1 por aluno, complementar 1 a cada 7)";
  // Class: 1 caixa base por aluno; Oficina: regra de divisão (4, ou 3 no Belo Futuro, ou 1 por aluno nos projetos Produsom/Resgate)
  const cxBase = (turmas, escolaNome, projeto) => (ehClass ? (turmas || []).reduce((a, t) => a + (t.num_alunos || 0), 0) : caixasBase(turmas, escolaNome, projeto));
  const [dados, setDados]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [busca, setBusca]       = useState("");
  const [projetos, setProjetos] = useState({});
  const [editandoGc, setEditandoGc] = useState(null); // id da série em edição
  const [rascunho, setRascunho]     = useState("");
  const [atualizadoEm, setAtualizadoEm] = useState("");
  const [mostrarProj, setMostrarProj] = useState(false);

  function iniciarEdicao(gcId) {
    setEditandoGc(gcId);
    setRascunho(projetos[gcId] || "");
  }

  async function confirmarEdicao(gcId) {
    const novo = rascunho.trim();
    if (novo === (projetos[gcId] || "")) { setEditandoGc(null); return; }
    if (!window.confirm(`Alterar o projeto para "${novo || "(vazio)"}"? Isso muda o cálculo do complementar.`)) return;
    await salvarProjeto(gcId, novo);
    setProjetos(p => ({ ...p, [gcId]: novo }));
    setEditandoGc(null);
  }

  const TURMA_LABELS = ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P"];

  function calcularComplementar(projeto, serie, numSalas, escolaNome) {
    const p         = removerAcentos((projeto || "").toLowerCase().trim()).replace(/[^a-z0-9 ]/g, "").trim();
    const base      = cxBase(serie.turmas, escolaNome, projeto);
    const numTurmas = serie.turmas.length;
    if (p === "nascer do sol"           || p === "here comes the sun")   return numSalas || 0;
    if (p === "nossa agua"              || p === "sustainable me")        return 1;
    if (p === "dinossauros"             || p === "fossil hunters")        return Math.ceil(base / 5);
    if (p === "medalhoes"               || p === "ancient civilization")  return Math.ceil(base / 7);
    if (p === "telegrafo"               || p === "can you hear me")       return numTurmas;
    if (p === "navegadores"             || p === "sea explorers")         return 1;
    if (p.includes("atraves da lente") || p === "light camera action")   return Math.ceil(base / 7);
    if (p === "comunicamao"             || p === "lend a hand")           return numTurmas;
    if (p.includes("tres porquinhos")  || p === "three maker piggies")   return numSalas || 0;
    if (p === "locomotiva"              || p === "all aboard")            return numTurmas;
    if (p === "enigma"                  || p === "enigmaker")             return numSalas || 0;
    return 0;
  }

  const projDe = (sr) => sr.introNome || projetos[sr.gcId] || "";
  const compDe = (sr, escola) => sr.introNome ? 0 : (ehClass || PROJETOS_UM_POR_ALUNO.some((x) => normRegra(projetos[sr.gcId] || "").includes(x))) ? Math.ceil(sr.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0) / 7) : calcularComplementar(projetos[sr.gcId] || "", sr, escola.numSalas, escola.nome);

  async function salvarProjeto(gcId, valor) {
    await supabase.from("grade_classes").update({ projeto: valor }).eq("id", gcId);
  }

  const carregar = useCallback(async (silencioso = false) => {
      if (!silencioso) setLoading(true);
      const { data: schools } = await supabase.from("schools").select("*")
        .in("programa", ehClass ? ["MakerLab Class"] : ["MakerLab Oficina", "MakerLab Oficina Inventores do Futuro"]).order("nome");

      const { data: histories } = await supabase.from("alunado_history")
        .select("school_id, data_submissao").order("data_submissao", { ascending: false });

      const nomesVistos = new Set();
      const escolasUnicas = [];
      (schools || []).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")).forEach(escola => {
        const nomeNorm = (escola.nome || "").trim().toLowerCase();
        if (nomesVistos.has(nomeNorm)) return;
        nomesVistos.add(nomeNorm);
        const idsNome = (schools || []).filter(s => (s.nome || "").trim().toLowerCase() === nomeNorm).map(s => s.id);
        const histRecente = (histories || []).find(h => idsNome.includes(h.school_id));
        const idAtual = histRecente ? histRecente.school_id : escola.id;
        escolasUnicas.push((schools || []).find(s => s.id === idAtual) || escola);
      });

      if (escolasUnicas.length === 0) { setDados([]); setLoading(false); return; }

      const ids = escolasUnicas.map(e => e.id);
      const [{ data: allGC }, { data: allCL }] = await Promise.all([
        supabase.from("grade_classes").select("id, school_id, serie, ordem, projeto").in("school_id", ids).order("ordem"),
        supabase.from("classes").select("grade_class_id, school_id, turma, num_alunos").in("school_id", ids).order("turma"),
      ]);

      // Introdutórios cadastrados na Base de Escolas (por série)
      const baseIds = escolasUnicas.map(e => e.escola_base_id).filter(Boolean);
      const { data: allPE } = baseIds.length > 0
        ? await supabase.from("projetos_escola").select("escola_id, serie, intro").in("escola_id", baseIds)
        : { data: [] };

      const projetosInit = {};
      (allGC || []).forEach(gc => { if (gc.projeto) projetosInit[gc.id] = gc.projeto; });
      setProjetos(projetosInit);

      const resultado = escolasUnicas.map(escola => {
        const gc = (allGC || []).filter(g => g.school_id === escola.id);
        const cl = (allCL || []).filter(c => c.school_id === escola.id);
        const series = [];
        const intros = (allPE || []).filter(pe => pe.escola_id === escola.escola_base_id && pe.intro);
        gc.forEach(s => {
          const turmas = cl.filter(t => t.grade_class_id === s.id).sort((a, b) => (a.turma || "").localeCompare(b.turma || ""));
          series.push({ gcId: s.id, serie: s.serie, turmas });
          // Introdutório da série (Base de Escolas): mesma quantidade de alunos, linha própria
          // Mais de um introdutório na mesma série: separe por ponto e vírgula (ex.: "Cola quente; Circuito")
          const nomesIntro = intros
            .filter(x => chaveSerieSimples(x.serie) === chaveSerieSimples(s.serie))
            .flatMap(x => String(x.intro).split(";"))
            .map(n => n.trim())
            .filter(Boolean);
          nomesIntro.forEach((nome, k) => series.push({ gcId: `intro-${s.id}-${k}`, serie: s.serie, turmas, introNome: nome }));
        });
        return { id: escola.id, nome: escola.nome, idioma: escola.idioma_material || "Portugues", numSalas: escola.num_salas_maker || 0, series };
      // Só exibe escolas que têm pelo menos 1 aluno no ciclo atual
      }).filter(e => e.series.some(s => s.turmas.some(t => (t.num_alunos || 0) > 0)));

      setDados(resultado);
      setLoading(false);
      setAtualizadoEm(horaAgora());
  }, [ehClass]);
  useEffect(() => { carregar(false); }, [carregar]);
  useAutoAtualizar(() => carregar(true), 30000);

  const filtrados = dados.filter(e => (e.nome || "").toLowerCase().includes(busca.toLowerCase()));
  const maxTurmas = Math.max(1, ...filtrados.flatMap(e => e.series.map(s => s.turmas.length)));
  const labels    = TURMA_LABELS.slice(0, maxTurmas);

  let totalAlunosGeral = 0;
  let totalBaseGeral   = 0;
  let totalProfGeral   = 0;
  let totalCompGeral   = 0;
  filtrados.forEach(e => e.series.forEach(s => {
    if (s.introNome) { totalBaseGeral += cxBase(s.turmas, e.nome, projDe(s)); return; }
    totalAlunosGeral += s.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
    totalBaseGeral   += cxBase(s.turmas, e.nome, projDe(s));
    totalProfGeral   += 1;
    const comp = compDe(s, e);
    if (typeof comp === "number") totalCompGeral += comp;
  }));

  // Projeção por projeto: soma de todas as escolas (respeita a busca), agrupada pelo título do projeto
  const projecaoLinhas = (() => {
    const mapa = {};
    filtrados.forEach(e => e.series.forEach(sr => {
      const nome = (projDe(sr) || "").trim() || "(sem projeto definido)";
      const chave = removerAcentos(nome.toLowerCase()).replace(/[^a-z0-9 ]/g, "").trim() || nome;
      const alunos = sr.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
      const base   = cxBase(sr.turmas, e.nome, projDe(sr));
      const comp   = Number(compDe(sr, e)) || 0;
      const m = mapa[chave] || (mapa[chave] = { nome, introdutorio: !!sr.introNome, escolas: new Set(), alunos: 0, base: 0, comp: 0, prof: 0 });
      m.escolas.add(e.id);
      if (!sr.introNome) m.alunos += alunos;
      m.base += base;
      m.comp += comp;
      m.prof += 1;
    }));
    return Object.values(mapa)
      .map(m => ({ ...m, escolas: m.escolas.size }))
      .sort((x, y) => x.nome.localeCompare(y.nome));
  })();
  const projecaoTotais = projecaoLinhas.reduce((t, l) => ({
    base: t.base + l.base, comp: t.comp + l.comp, prof: t.prof + l.prof,
  }), { base: 0, comp: 0, prof: 0 });

  async function gerarExcelProjecao() {
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Projeção por projeto");
      ws.addRow([`Mundo Maker — Projeção por projeto | ${progRot}`]).font = { bold: true, size: 14 };
      ws.addRow([`Gerado em ${new Date().toLocaleDateString("pt-BR")}${busca ? ` — filtro: "${busca}"` : ""}`]).font = { italic: true, color: { argb: "FF888888" }, size: 10 };
      ws.addRow([]);
      const cab = ws.addRow(["Projeto", "Escolas", "Caixa Base", rotComp, "Professor", "Total de caixas"]);
      cab.eachCell(c => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111111" } }; c.alignment = { horizontal: "center" }; });
      projecaoLinhas.forEach(l => {
        const r = ws.addRow([l.nome + (l.introdutorio ? " (Introdutório)" : ""), l.escolas, l.base, l.comp, l.prof, l.base + l.comp + l.prof]);
        r.eachCell((c, i) => { if (i > 1) c.alignment = { horizontal: "center" }; });
      });
      const t = ws.addRow(["TOTAL", "", projecaoTotais.base, projecaoTotais.comp, projecaoTotais.prof, projecaoTotais.base + projecaoTotais.comp + projecaoTotais.prof]);
      t.eachCell((c, i) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111111" } }; if (i > 1) c.alignment = { horizontal: "center" }; });
      ws.columns.forEach((c, i) => { c.width = i === 0 ? 34 : 16; });
      const buffer = await wb.xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `Projecao_por_projeto_${new Date().toLocaleDateString("pt-BR").replace(/\//g, "-")}.xlsx`);
    } catch (e) {
      console.error(e);
      alert("Erro ao gerar Excel: " + e.message);
    }
  }

  function gerarPlanilha() {
    const headerCols = TURMA_LABELS.slice(0, maxTurmas).map(l =>
      `<th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:center;">${l}</th>`
    ).join("");

    let rows = "";
    filtrados.forEach(escola => {
      escola.series.forEach((s, si) => {
        const cols = TURMA_LABELS.slice(0, maxTurmas).map((_, i) => {
          const t = s.turmas[i];
          return `<td style="text-align:center;padding:5px 10px;border:1px solid #ddd;">${t ? t.num_alunos : ""}</td>`;
        }).join("");
        const tot  = s.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
        const base = cxBase(s.turmas, escola.nome, projDe(s));
        const proj = projDe(s) + (s.introNome ? " (Introdutório)" : "");
        const comp = compDe(s, escola);
        rows += `
          <tr style="background:${si % 2 === 0 ? "#fff" : "#f9f9f9"}">
            <td style="padding:5px 10px;border:1px solid #ddd;">${si === 0 ? esc(escola.idioma) : ""}</td>
            <td style="padding:5px 10px;border:1px solid #ddd;font-weight:${si === 0 ? "700" : "400"}">${si === 0 ? esc(escola.nome) : ""}</td>
            <td style="padding:5px 10px;border:1px solid #ddd;">${esc(proj)}</td>
            <td style="text-align:center;padding:5px 10px;border:1px solid #ddd;">${esc(s.serie)}</td>
            ${cols}
            <td style="text-align:center;font-weight:700;padding:5px 10px;border:1px solid #ddd;">${tot}</td>
            <td style="text-align:center;font-weight:800;padding:5px 10px;border:1px solid #ddd;background:#e8f5e9;">${base}</td>
            <td style="text-align:center;padding:5px 10px;border:1px solid #ddd;">1</td>
            <td style="text-align:center;font-weight:800;padding:5px 10px;border:1px solid #ddd;background:#fff3e0;">${comp}</td>
          </tr>`;
      });
    });

    const win = window.open("", "_blank");
    win.document.write(`
      <!DOCTYPE html><html><head>
      <meta charset="UTF-8">
      <title>${nomeAba} — ${progRot}</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: Arial, sans-serif; font-size: 12px; color: #111; padding: 20px; }
        .print-btn { background: #39DF18; border: none; padding: 8px 18px; font-size: 12px; font-weight: 700; cursor: pointer; border-radius: 4px; margin-bottom: 14px; }
        h1 { font-size: 15px; margin-bottom: 3px; }
        p { font-size: 10px; color: #888; margin-bottom: 14px; }
        table { border-collapse: collapse; width: 100%; font-size: 11px; }
        @media print { .print-btn { display: none; } }
      </style>
      </head><body>
      <button class="print-btn" onclick="window.print()">Imprimir / Salvar como PDF</button>
      <h1>Mundo Maker — ${nomeAba} | ${progRot}</h1>
      <p>Gerado em ${new Date().toLocaleDateString("pt-BR")} — ${legenda}</p>
      <table>
        <thead>
          <tr>
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:left;">Idioma</th>
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:left;">Escola/Turma</th>
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:left;">Projeto</th>
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:center;">Ano Escolar</th>
            ${headerCols}
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:center;">Alunado Total</th>
            <th style="padding:6px 10px;background:#39DF18;color:#000;border:1px solid #333;text-align:center;font-style:italic;">Base</th>
            <th style="padding:6px 10px;background:#111;color:#fff;border:1px solid #333;text-align:center;">Professor</th>
            <th style="padding:6px 10px;background:#FFA300;color:#000;border:1px solid #333;text-align:center;font-style:italic;">${rotComp}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr style="background:#111;">
            <td colspan="4" style="padding:8px 10px;color:#fff;font-weight:700;border:1px solid #333;">TOTAL GERAL</td>
            ${TURMA_LABELS.slice(0, maxTurmas).map(() => `<td style="border:1px solid #333;"></td>`).join("")}
            <td style="padding:8px 10px;color:#fff;font-weight:800;text-align:center;border:1px solid #333;">${totalAlunosGeral}</td>
            <td style="padding:8px 10px;color:#39DF18;font-weight:800;text-align:center;border:1px solid #333;">${totalBaseGeral}</td>
            <td style="padding:8px 10px;color:#aaa;text-align:center;border:1px solid #333;">${totalProfGeral}</td>
            <td style="padding:8px 10px;color:#FFA300;font-weight:800;text-align:center;border:1px solid #333;">${totalCompGeral}</td>
          </tr>
        </tfoot>
      </table>
      </body></html>
    `);
    win.document.close();
  }

  async function gerarExcel() {
    try {
      const ExcelJS = (await import("exceljs")).default;
      const { saveAs } = await import("file-saver");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(nomeAba);

      const turmaCols = TURMA_LABELS.slice(0, maxTurmas);
      const cabecalho = ["Idioma", "Escola/Turma", "Projeto", "Ano Escolar", ...turmaCols, "Alunado Total", "Base", "Professor", rotComp];

      ws.addRow([`Mundo Maker — ${nomeAba} | ${progRot}`]).font = { bold: true, size: 14 };
      ws.addRow([`Gerado em ${new Date().toLocaleDateString("pt-BR")} — ${legenda}`]).font = { italic: true, color: { argb: "FF888888" }, size: 10 };
      ws.addRow([]);

      const head = ws.addRow(cabecalho);
      head.eachCell((cell, col) => {
        const nome = cabecalho[col - 1];
        cell.font = { bold: true, color: { argb: nome === "Base" || nome === rotComp ? "FF000000" : "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: nome === "Base" ? "FF39DF18" : nome === rotComp ? "FFFFA300" : "FF111111" } };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      });

      const colBase = cabecalho.indexOf("Base") + 1;
      const colComp = cabecalho.indexOf(rotComp) + 1;

      filtrados.forEach(escola => {
        escola.series.forEach((s, si) => {
          const tot  = s.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
          const base = cxBase(s.turmas, escola.nome, projDe(s));
          const comp = compDe(s, escola);
          const linha = ws.addRow([
            si === 0 ? escola.idioma : "",
            si === 0 ? escola.nome : "",
            projDe(s) + (s.introNome ? " (Introdutório)" : ""),
            s.serie,
            ...turmaCols.map((_, i) => (s.turmas[i] ? s.turmas[i].num_alunos : "")),
            tot, base, 1, comp,
          ]);
          if (si === 0) linha.getCell(2).font = { bold: true };
          linha.getCell(colBase).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F5E9" } };
          linha.getCell(colComp).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF3E0" } };
          linha.getCell(colBase).font = { bold: true };
          linha.getCell(colComp).font = { bold: true };
          linha.eachCell((cell, col) => { if (col >= 4) cell.alignment = { horizontal: "center" }; });
        });
      });

      const total = ws.addRow([
        "TOTAL GERAL", "", "", "",
        ...turmaCols.map(() => ""),
        totalAlunosGeral, totalBaseGeral, totalProfGeral, totalCompGeral,
      ]);
      total.eachCell(cell => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111111" } };
        cell.alignment = { horizontal: "center" };
      });
      total.getCell(1).alignment = { horizontal: "left" };

      ws.columns.forEach((c, i) => { c.width = i === 1 ? 28 : i === 2 ? 24 : i < 4 ? 14 : 13; });
      ws.views = [{ state: "frozen", ySplit: 4 }];

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      saveAs(blob, `${nomeAba}_${new Date().toLocaleDateString("pt-BR").replace(/\//g, "-")}.xlsx`);
    } catch (e) {
      console.error(e);
      alert("Erro ao gerar Excel: " + e.message);
    }
  }

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "32px 20px", fontFamily: font }}>
      <div style={{ marginBottom: 24 }}>
        <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666", fontSize: 13, cursor: "pointer", fontFamily: font, padding: 0, marginBottom: 8, display: "block" }}>
          Voltar ao Dashboard
        </button>
        <div style={{ fontSize: 26, fontWeight: 800, color: "#111" }}>{nomeAba}</div>
        <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>{progRot} — {legenda}
          <span style={{ marginLeft: 12, color: "#999" }}>Atualiza sozinho · última: {atualizadoEm || "—"}</span>
          <button onClick={() => carregar(true)} style={{ marginLeft: 10, background: "none", border: "1px solid #ccc", borderRadius: 4, padding: "2px 10px", fontSize: 12, cursor: "pointer", fontFamily: font }}>↻ Atualizar</button>
        </div>
      </div>

      {mostrarProj && (
        <div onClick={() => setMostrarProj(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 860, maxHeight: "90vh", display: "flex", flexDirection: "column", overflow: "hidden", fontFamily: font }}>
            <div style={{ background: "#111", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: 1.5 }}>Projeção por projeto</div>
                <div style={{ fontSize: 11, color: "#aaa", marginTop: 2 }}>
                  {filtrados.length} escola(s){busca ? ` — filtro: "${busca}"` : " — todas"} · soma por título do projeto
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={gerarExcelProjecao}
                  style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "7px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>Excel</button>
                <button onClick={() => setMostrarProj(false)}
                  style={{ background: "#333", color: "#fff", border: "none", borderRadius: 4, padding: "7px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>Fechar</button>
              </div>
            </div>
            <div style={{ overflow: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5", position: "sticky", top: 0 }}>
                    <th style={{ ...TH, textAlign: "left" }}>Projeto</th>
                    <th style={{ ...TH, textAlign: "center" }}>Escolas</th>
                    <th style={{ ...TH, textAlign: "right", color: "#39DF18", fontStyle: "italic" }}>Caixa base</th>
                    <th style={{ ...TH, textAlign: "right", color: "#FFA300", fontStyle: "italic" }}>{rotComp}</th>
                    <th style={{ ...TH, textAlign: "right" }}>Professor</th>
                  </tr>
                </thead>
                <tbody>
                  {projecaoLinhas.length === 0 && (
                    <tr><td colSpan={5} style={{ padding: 28, textAlign: "center", color: "#aaa" }}>Nenhum projeto para somar.</td></tr>
                  )}
                  {projecaoLinhas.map((l, i) => (
                    <tr key={l.nome} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                      <td style={{ padding: "8px 14px", fontWeight: 600, color: "#111" }}>
                        {l.nome}
                        {l.introdutorio && <span style={{ marginLeft: 8, fontSize: 9, fontWeight: 800, letterSpacing: ".05em", color: "#0B6BCB", background: "#E8F1FB", borderRadius: 3, padding: "2px 6px" }}>INTRODUTÓRIO</span>}
                      </td>
                      <td style={{ padding: "8px 14px", textAlign: "center", color: "#666" }}>{l.escolas}</td>
                      <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 800, color: "#1a8a00", background: "#f3fbf1" }}>{l.base.toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 800, color: "#b36f00", background: "#fff7ec" }}>{l.comp.toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 700, color: "#333" }}>{l.prof.toLocaleString("pt-BR")}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#111", color: "#fff" }}>
                    <td style={{ padding: "10px 14px", fontWeight: 800 }}>TOTAL</td>
                    <td />
                    <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#39DF18" }}>{projecaoTotais.base.toLocaleString("pt-BR")}</td>
                    <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#FFA300" }}>{projecaoTotais.comp.toLocaleString("pt-BR")}</td>
                    <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 800 }}>{projecaoTotais.prof.toLocaleString("pt-BR")}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "#aaa", fontSize: 15 }}>Carregando...</div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 24 }}>
            <div style={{ background: "#111", borderRadius: 8, padding: "20px 24px" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalBaseGeral.toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 11, color: "#aaa", textTransform: "uppercase", marginTop: 4 }}>Caixas {nomeAba}</div>
            </div>
            <div style={{ background: "#FFA300", borderRadius: 8, padding: "20px 24px" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#000", lineHeight: 1 }}>{totalCompGeral.toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 11, color: "#333", textTransform: "uppercase", marginTop: 4 }}>Total {rotComp}</div>
            </div>
            <div style={{ background: "#fff", borderRadius: 8, padding: "20px 24px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#111", lineHeight: 1 }}>{totalAlunosGeral.toLocaleString("pt-BR")}</div>
              <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4 }}>Total de Alunos</div>
            </div>
            <div style={{ background: "#fff", borderRadius: 8, padding: "20px 24px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
              <div style={{ fontSize: 40, fontWeight: 800, color: "#111", lineHeight: 1 }}>{filtrados.length}</div>
              <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4 }}>Escolas MakerLab</div>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: 8, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", overflow: "hidden" }}>
            <div style={{ background: "#111", padding: "14px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: 1.5 }}>Tabela de Produção</div>
              <div style={{ display: "flex", gap: 10 }}>
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar escola..."
                  style={{ padding: "7px 12px", borderRadius: 4, border: "none", fontSize: 13, fontFamily: font, width: 200 }} />
                <button onClick={() => setMostrarProj(true)} title="Soma por título de projeto: caixa base, complementar e professor"
                  style={{ background: "#FFA300", color: "#000", border: "none", borderRadius: 4, padding: "7px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                  Projeção por projeto
                </button>
                <button onClick={gerarPlanilha} title="Abre a planilha para imprimir ou salvar como PDF"
                  style={{ background: "#e53935", color: "#fff", border: "none", borderRadius: 4, padding: "7px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                  PDF
                </button>
                <button onClick={gerarExcel} title="Baixa a planilha em Excel (.xlsx)"
                  style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "7px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                  Excel
                </button>
              </div>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5" }}>
                    <th style={{ padding: "8px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>Idioma</th>
                    <th style={{ padding: "8px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>Escola / Turma</th>
                    <th style={{ padding: "8px 14px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>Projeto</th>
                    <th style={{ padding: "8px 14px", textAlign: "center", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>Ano Escolar</th>
                    {labels.map(l => (
                      <th key={l} style={{ padding: "8px 6px", textAlign: "center", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", width: 44 }}>{l}</th>
                    ))}
                    <th style={{ padding: "8px 14px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", whiteSpace: "nowrap" }}>Total</th>
                    <th style={{ padding: "8px 14px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#39DF18", textTransform: "uppercase", whiteSpace: "nowrap", fontStyle: "italic" }}>Base</th>
                    <th style={{ padding: "8px 14px", textAlign: "center", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Prof.</th>
                    <th style={{ padding: "8px 14px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#FFA300", textTransform: "uppercase", whiteSpace: "nowrap", fontStyle: "italic" }}>{ehClass ? "Coletiva" : "Compl."}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.length === 0 ? (
                    <tr><td colSpan={5 + labels.length} style={{ padding: 32, textAlign: "center", color: "#aaa" }}>Nenhuma escola {progRot} com alunos cadastrada.</td></tr>
                  ) : filtrados.map(escola =>
                    escola.series.map((s, si) => {
                      const tot    = s.turmas.reduce((a, t) => a + (t.num_alunos || 0), 0);
                      const base   = cxBase(s.turmas, escola.nome, projDe(s));
                      const comp   = compDe(s, escola);
                      const primeiro = si === 0;
                      const ultimo   = si === escola.series.length - 1;
                      return (
                        <tr key={`${escola.id}-${s.gcId}`} style={{ borderTop: primeiro ? "2px solid #ddd" : "1px solid #f0f0f0", background: si % 2 === 0 ? "#fff" : "#fafafa" }}>
                          <td style={{ padding: "8px 14px", color: "#555", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>{primeiro ? escola.idioma : ""}</td>
                          <td style={{ padding: "8px 14px", fontWeight: primeiro ? 700 : 400, color: "#111", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>
                            {primeiro ? escola.nome : ""}
                            {primeiro && onGerarRomaneio && !ehClass && (
                              <button onClick={() => onGerarRomaneio({
                                chave: `${escola.id}-${Date.now()}`,
                                escola: escola.nome,
                                itens: escola.series.map(sr => ({
                                  serie: sr.serie,
                                  projeto: projDe(sr),
                                  introdutorio: !!sr.introNome,
                                  base: cxBase(sr.turmas, escola.nome, projDe(sr)),
                                  comp: Number(compDe(sr, escola)) || 0,
                                  prof: 1,
                                })),
                              })}
                                title="Abre o Romaneio já preenchido com esta escola"
                                style={{ display: "block", marginTop: 4, background: "#111", color: "#39DF18", border: "none", borderRadius: 4, padding: "3px 8px", fontSize: 10, fontWeight: 700, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
                                → Gerar romaneio
                              </button>
                            )}
                          </td>
                          <td style={{ padding: "4px 8px", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>
                            {s.introNome ? (
                              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 140 }}>
                                <span style={{ fontSize: 12, color: "#111", fontWeight: 600 }}>{s.introNome}</span>
                                <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: ".05em", color: "#0B6BCB", background: "#E8F1FB", borderRadius: 3, padding: "2px 6px" }}>INTRODUTÓRIO</span>
                              </div>
                            ) : editandoGc === s.gcId ? (
                              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                <input
                                  autoFocus
                                  value={rascunho}
                                  onChange={e => setRascunho(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === "Enter") confirmarEdicao(s.gcId);
                                    if (e.key === "Escape") setEditandoGc(null);
                                  }}
                                  placeholder="Digite o projeto..."
                                  style={{ width: 140, padding: "5px 8px", border: "1.5px solid #39DF18", borderRadius: 4, fontSize: 11, fontFamily: font, background: "#fff" }}
                                />
                                <button onClick={() => confirmarEdicao(s.gcId)} title="Salvar"
                                  style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "5px 8px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>✓</button>
                                <button onClick={() => setEditandoGc(null)} title="Cancelar"
                                  style={{ background: "#eee", color: "#555", border: "none", borderRadius: 4, padding: "5px 8px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}>✕</button>
                              </div>
                            ) : (
                              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 140 }}>
                                <span style={{ fontSize: 12, color: projetos[s.gcId] ? "#111" : "#bbb", fontWeight: projetos[s.gcId] ? 600 : 400 }}>
                                  {projetos[s.gcId] || "—"}
                                </span>
                                <button onClick={() => iniciarEdicao(s.gcId)} title="Editar projeto"
                                  style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, padding: "2px 6px", fontSize: 11, color: "#777", cursor: "pointer" }}>✎</button>
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "8px 10px", textAlign: "center", color: "#555", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>{s.serie}</td>
                          {labels.map((_, i) => {
                            const t = s.turmas[i];
                            return (
                              <td key={i} style={{ padding: "8px 4px", textAlign: "center", width: 44, color: t ? "#111" : "#ddd", fontWeight: t ? 600 : 400, borderBottom: ultimo ? "2px solid #ddd" : "none" }}>
                                {t ? t.num_alunos : "—"}
                              </td>
                            );
                          })}
                          <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 700, borderBottom: ultimo ? "2px solid #ddd" : "none" }}>{tot}</td>
                          <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 800, color: "#39DF18", fontSize: 14, background: "#f9fff5", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>{base}</td>
                          <td style={{ padding: "8px 14px", textAlign: "center", color: "#888", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>1</td>
                          <td style={{ padding: "8px 14px", textAlign: "right", fontWeight: 800, color: "#FFA300", fontSize: 14, background: "#fff8f0", borderBottom: ultimo ? "2px solid #ddd" : "none" }}>{comp}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {filtrados.length > 0 && (
                  <tfoot>
                    <tr style={{ background: "#111" }}>
                      <td colSpan={4} style={{ padding: "10px 14px", fontWeight: 700, color: "#fff", fontSize: 12 }}>TOTAL GERAL</td>
                      {labels.map((_, i) => <td key={i} />)}
                      <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right", color: "#fff" }}>{totalAlunosGeral.toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right", color: "#39DF18", fontSize: 16 }}>{totalBaseGeral.toLocaleString("pt-BR")}</td>
                      <td style={{ padding: "10px 14px", textAlign: "center", color: "#aaa" }}>{totalProfGeral}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 800, textAlign: "right", color: "#FFA300", fontSize: 16 }}>{totalCompGeral.toLocaleString("pt-BR")}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ModalDetalhes({ escola, onClose, onDelete, isAdmin }) {
  const [detalhes, setDetalhes] = useState(null);
  const [hist, setHist] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!escola) return;
    setDetalhes(null);
    setHist(null);
    async function buscar() {
      const [{ data: gc }, { data: cl }, { data: h }] = await Promise.all([
        supabase.from("grade_classes").select("id, serie, ordem").eq("school_id", escola.id).order("ordem"),
        supabase.from("classes").select("grade_class_id, turma, num_alunos, professor_maker").eq("school_id", escola.id),
        supabase.from("alunado_history").select("*").eq("school_id", escola.id)
          .order("data_submissao", { ascending: false }).limit(1).single(),
      ]);
      setDetalhes({ series: gc || [], turmas: cl || [] });
      setHist(h ? await assinarHist(h) : null);
    }
    buscar();
  }, [escola]);

  if (!escola) return null;

  const seriesComTurmas = detalhes
    ? detalhes.series.map(s => ({ ...s, turmas: detalhes.turmas.filter(t => t.grade_class_id === s.id) }))
    : [];

  const clus = escola.cluster || "Bronze";

  const enderecoLinhas = [
    escola.rua && `${escola.rua}${escola.numero ? ", " + escola.numero : ""}${escola.complemento ? " — " + escola.complemento : ""}`,
    escola.bairro,
    [escola.cidade, escola.estado].filter(Boolean).join(" — "),
    escola.cep,
  ].filter(Boolean);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20, fontFamily: font }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#fff", borderRadius: 10, width: "100%", maxWidth: 700, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 8px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ background: "#111", padding: "20px 28px", borderRadius: "10px 10px 0 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#fff" }}>{escola.nome}</div>
            <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ background: CLUSTER_INFO[clus]?.bg, color: CLUSTER_INFO[clus]?.text, padding: "3px 12px", borderRadius: 50, fontSize: 12, fontWeight: 700 }}>
                {CLUSTER_PT[clus]}
              </span>
              <span style={{ color: "#39DF18", fontWeight: 800, fontSize: 16 }}>
                {escola.total_alunos?.toLocaleString("pt-BR")} alunos
              </span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "#aaa", fontSize: 24, cursor: "pointer" }}>x</button>
        </div>
        <div style={{ padding: "20px 28px", borderBottom: "1px solid #f0f0f0" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: 1, marginBottom: 14 }}>Dados da Escola</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 24px", fontSize: 13 }}>
            <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Responsável</div><div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.responsavel_escola || "—"}</div></div>
            <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Telefone</div><div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.telefone || "—"}</div></div>
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Endereço</div>
              <div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{enderecoLinhas.length > 0 ? enderecoLinhas.join(" · ") : (escola.endereco || "—")}</div>
            </div>
            <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Tipo de Frete</div><div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.tipo_frete || "—"}</div></div>
            <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Início das Aulas</div><div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.data_inicio ? new Date(escola.data_inicio + "T12:00:00").toLocaleDateString("pt-BR") : "—"}</div></div>
            <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Recebimento do Material</div><div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.data_recebimento ? new Date(escola.data_recebimento + "T12:00:00").toLocaleDateString("pt-BR") : "—"}</div></div>
            {escola.num_salas_maker != null && (
              <div>
                <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Salas Maker</div>
                <div style={{ fontWeight: 600, color: "#222", marginTop: 2 }}>{escola.num_salas_maker}</div>
              </div>
            )}
          </div>
        </div>
        {(escola.programa || escola.idioma_material) && (
          <div style={{ padding: "16px 28px", borderBottom: "1px solid #f0f0f0", display: "flex", gap: 32 }}>
            {escola.programa && <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Programa</div><div style={{ fontWeight: 700, color: "#111", marginTop: 2, fontSize: 13 }}>{escola.programa}</div></div>}
            {escola.idioma_material && <div><div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Idioma do Material</div><div style={{ fontWeight: 700, color: "#111", marginTop: 2, fontSize: 13 }}>{escola.idioma_material}</div></div>}
          </div>
        )}
        {hist && hist.responsavel_preenchimento && (
          <div style={{ padding: "12px 28px", borderBottom: "1px solid #f0f0f0" }}>
            <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Responsável pelo Preenchimento</div>
            <div style={{ fontWeight: 600, color: "#222", marginTop: 2, fontSize: 13 }}>{hist.responsavel_preenchimento}</div>
          </div>
        )}
        <div style={{ padding: "20px 28px", borderBottom: "1px solid #f0f0f0" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: 1, marginBottom: 16 }}>
            Séries e Turmas ({escola.num_series} série{escola.num_series !== 1 ? "s" : ""}, {escola.num_turmas} turma{escola.num_turmas !== 1 ? "s" : ""})
          </div>
          {!detalhes ? (
            <div style={{ color: "#aaa", fontSize: 13 }}>Carregando...</div>
          ) : seriesComTurmas.length === 0 ? (
            <div style={{ color: "#aaa", fontSize: 13 }}>Nenhuma série cadastrada.</div>
          ) : (
            seriesComTurmas.map(serie => (
              <div key={serie.id} style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#111", background: "#f5f5f5", padding: "6px 12px", borderRadius: 4, marginBottom: 6 }}>{serie.serie}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingLeft: 8 }}>
                  {serie.turmas.map((t, i) => (
                    <div key={i} style={{ background: "#fff", border: "1.5px solid #e8e8e8", borderRadius: 6, padding: "8px 14px", fontSize: 12, minWidth: 110 }}>
                      <div style={{ fontWeight: 700, color: "#111" }}>Turma {t.turma}</div>
                      <div style={{ color: "#39DF18", fontWeight: 800, fontSize: 16, lineHeight: 1.2 }}>{t.num_alunos}</div>
                      <div style={{ color: "#aaa", fontSize: 10 }}>alunos</div>
                      {t.professor_maker && <div style={{ color: "#777", fontSize: 10, marginTop: 4 }}>Prof: {t.professor_maker}</div>}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        {hist && hist.calendario_url && (
          <div style={{ padding: "14px 28px", borderBottom: "1px solid #f0f0f0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>Calendário Escolar Anexado</div>
              <div style={{ fontWeight: 600, color: "#222", fontSize: 13, marginTop: 2 }}>{hist.calendario_nome || "Arquivo"}</div>
            </div>
            <a href={hist.calendario_url} target="_blank" rel="noreferrer"
              style={{ background: "#111", color: "#fff", padding: "8px 16px", borderRadius: 4, fontSize: 12, fontWeight: 700, textDecoration: "none" }}>
              Baixar
            </a>
          </div>
        )}
        <div style={{ padding: "16px 28px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <button onClick={() => gerarPDF(escola, detalhes, hist)}
            style={{ background: "#39DF18", color: "#000", border: "none", borderRadius: 4, padding: "9px 20px", fontSize: 13, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
            Gerar PDF
          </button>
          {isAdmin && (!confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)}
              style={{ background: "#fff", color: "#e53935", border: "1.5px solid #e53935", borderRadius: 4, padding: "9px 20px", fontSize: 13, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              Excluir Escola
            </button>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, color: "#e53935", fontWeight: 600 }}>Confirmar exclusão?</span>
              <button onClick={() => setConfirmDelete(false)}
                style={{ background: "#f5f5f5", color: "#333", border: "none", borderRadius: 4, padding: "9px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>Cancelar</button>
              <button onClick={() => onDelete(escola.id)}
                style={{ background: "#e53935", color: "#fff", border: "none", borderRadius: 4, padding: "9px 14px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>Excluir</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjecaoMaterial({ escolas, onVoltar }) {
  const [subView, setSubView] = useState("datas");

  const porData = {};
  const semData = [];
  escolas.forEach(e => {
    if (e.data_recebimento) {
      if (!porData[e.data_recebimento]) porData[e.data_recebimento] = [];
      porData[e.data_recebimento].push(e);
    } else {
      semData.push(e);
    }
  });

  const datasOrdenadas = Object.keys(porData).sort();

  const porMes = {};
  datasOrdenadas.forEach(dt => {
    const mes = dt.substring(0, 7);
    if (!porMes[mes]) porMes[mes] = { escolas: [], alunos: 0 };
    porData[dt].forEach(e => {
      porMes[mes].escolas.push(e);
      porMes[mes].alunos += e.total_alunos || 0;
    });
  });

  const porFrete = {};
  escolas.forEach(e => {
    const f = e.tipo_frete || "Não informado";
    if (!porFrete[f]) porFrete[f] = { escolas: 0, alunos: 0 };
    porFrete[f].escolas++;
    porFrete[f].alunos += e.total_alunos || 0;
  });

  const porPrograma = {};
  escolas.forEach(e => {
    const p = e.programa || "Não informado";
    if (!porPrograma[p]) porPrograma[p] = { escolas: 0, alunos: 0 };
    porPrograma[p].escolas++;
    porPrograma[p].alunos += e.total_alunos || 0;
  });

  const totalProjetado = datasOrdenadas.reduce((acc, dt) =>
    acc + porData[dt].reduce((a, e) => a + (e.total_alunos || 0), 0), 0);

  const nomeMes = (mes) => {
    const [ano, m] = mes.split("-");
    const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
    return `${nomes[parseInt(m) - 1]}/${ano}`;
  };

  const btnStyle = (ativo) => ({
    padding: "8px 16px", borderRadius: 4, border: "none", fontFamily: font,
    fontSize: 12, fontWeight: 700, cursor: "pointer",
    background: ativo ? "#111" : "#f0f0f0",
    color: ativo ? "#fff" : "#555",
  });

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666", fontSize: 13, cursor: "pointer", fontFamily: font, padding: 0, marginBottom: 6 }}>
            Voltar ao Dashboard
          </button>
          <div style={{ fontSize: 22, fontWeight: 800, color: "#111" }}>Projeção de Saída de Material</div>
          <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Planejamento de entregas, produção e emissão de NF</div>
        </div>
        <div style={{ background: "#111", borderRadius: 8, padding: "16px 24px", textAlign: "center" }}>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalProjetado.toLocaleString("pt-BR")}</div>
          <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase", marginTop: 4 }}>Alunos Projetados</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap" }}>
        <button style={btnStyle(subView === "datas")} onClick={() => setSubView("datas")}>Por Data de Entrega</button>
        <button style={btnStyle(subView === "mensal")} onClick={() => setSubView("mensal")}>Visão Mensal</button>
        <button style={btnStyle(subView === "frete")} onClick={() => setSubView("frete")}>Por Tipo de Frete</button>
        <button style={btnStyle(subView === "programa")} onClick={() => setSubView("programa")}>Por Programa</button>
      </div>

      {subView === "datas" && (
        <div>
          {datasOrdenadas.length === 0 && semData.length === 0 && (
            <div style={{ background: "#fff", borderRadius: 8, padding: 40, textAlign: "center", color: "#aaa" }}>
              Nenhuma escola com data de recebimento cadastrada.
            </div>
          )}
          {datasOrdenadas.map(dt => {
            const lista = porData[dt];
            const totalDia = lista.reduce((a, e) => a + (e.total_alunos || 0), 0);
            const dataFmt = new Date(dt + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
            return (
              <div key={dt} style={{ background: "#fff", borderRadius: 8, marginBottom: 16, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                <div style={{ background: "#111", padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#39DF18", textTransform: "capitalize" }}>{dataFmt}</div>
                    <div style={{ fontSize: 11, color: "#aaa", marginTop: 2 }}>{lista.length} escola{lista.length !== 1 ? "s" : ""}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 28, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalDia.toLocaleString("pt-BR")}</div>
                    <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase" }}>alunos</div>
                  </div>
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f9f9f9" }}>
                      <th style={{ padding: "8px 20px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Escola</th>
                      <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Programa</th>
                      <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Frete</th>
                      <th style={{ padding: "8px 16px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Alunos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((e, i) => (
                      <tr key={e.id} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                        <td style={{ padding: "10px 20px", fontWeight: 600, color: "#111" }}>{e.nome}</td>
                        <td style={{ padding: "10px 16px", color: "#555", fontSize: 12 }}>{e.programa || "—"}</td>
                        <td style={{ padding: "10px 16px" }}>
                          <span style={{ background: e.tipo_frete === "CIF" ? "#e8f5e9" : "#fff3e0", color: e.tipo_frete === "CIF" ? "#2e7d32" : "#e65100", padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                            {e.tipo_frete || "—"}
                          </span>
                        </td>
                        <td style={{ padding: "10px 16px", fontWeight: 800, color: "#39DF18", fontSize: 15, textAlign: "right" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "2px solid #111", background: "#f5f5f5" }}>
                      <td colSpan={3} style={{ padding: "10px 20px", fontWeight: 700, color: "#111", fontSize: 12 }}>TOTAL DO DIA</td>
                      <td style={{ padding: "10px 16px", fontWeight: 800, color: "#111", fontSize: 15, textAlign: "right" }}>{totalDia.toLocaleString("pt-BR")}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })}
          {semData.length > 0 && (
            <div style={{ background: "#fff8e1", borderRadius: 8, padding: "16px 24px", border: "1.5px dashed #FFD902", marginTop: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#9a7c00", marginBottom: 12 }}>
                {semData.length} escola{semData.length !== 1 ? "s" : ""} sem data de recebimento definida
              </div>
              {semData.map(e => (
                <div key={e.id} style={{ fontSize: 13, color: "#555", padding: "4px 0", borderBottom: "1px solid #f0e68c", display: "flex", justifyContent: "space-between" }}>
                  <span>{e.nome}</span>
                  <span style={{ fontWeight: 700, color: "#111" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")} alunos</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subView === "mensal" && (
        <div>
          {Object.keys(porMes).length === 0 ? (
            <div style={{ background: "#fff", borderRadius: 8, padding: 40, textAlign: "center", color: "#aaa" }}>Nenhuma data cadastrada.</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
              {Object.keys(porMes).sort().map(mes => {
                const { escolas: lista, alunos } = porMes[mes];
                const pct = totalProjetado > 0 ? (alunos / totalProjetado) * 100 : 0;
                return (
                  <div key={mes} style={{ background: "#fff", borderRadius: 8, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                    <div style={{ background: "#111", padding: "16px 20px" }}>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "#39DF18" }}>{nomeMes(mes)}</div>
                      <div style={{ fontSize: 11, color: "#aaa", marginTop: 2 }}>{lista.length} escola{lista.length !== 1 ? "s" : ""}</div>
                    </div>
                    <div style={{ padding: "16px 20px" }}>
                      <div style={{ fontSize: 36, fontWeight: 800, color: "#111", lineHeight: 1 }}>{alunos.toLocaleString("pt-BR")}</div>
                      <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4, marginBottom: 12 }}>alunos projetados</div>
                      <div style={{ height: 6, background: "#f0f0f0", borderRadius: 3 }}>
                        <div style={{ height: 6, background: "#39DF18", borderRadius: 3, width: `${pct}%` }} />
                      </div>
                      <div style={{ fontSize: 11, color: "#aaa", marginTop: 4 }}>{pct.toFixed(0)}% do total</div>
                    </div>
                    <div style={{ padding: "0 20px 16px" }}>
                      {lista.map(e => (
                        <div key={e.id} style={{ fontSize: 12, color: "#555", padding: "3px 0", borderBottom: "1px solid #f5f5f5", display: "flex", justifyContent: "space-between" }}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "70%" }}>{e.nome}</span>
                          <span style={{ fontWeight: 700 }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subView === "frete" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16, marginBottom: 24 }}>
            {Object.entries(porFrete).map(([frete, dados]) => (
              <div key={frete} style={{ background: frete === "CIF" ? "#e8f5e9" : frete === "FOB" ? "#fff3e0" : "#f5f5f5", borderRadius: 8, padding: "20px 24px" }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: frete === "CIF" ? "#2e7d32" : frete === "FOB" ? "#e65100" : "#555", lineHeight: 1 }}>{frete}</div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "#111", lineHeight: 1.1, marginTop: 8 }}>{dados.alunos.toLocaleString("pt-BR")}</div>
                <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 2 }}>alunos - {dados.escolas} escola{dados.escolas !== 1 ? "s" : ""}</div>
              </div>
            ))}
          </div>
          <div style={{ background: "#fff", borderRadius: 8, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <div style={{ background: "#111", padding: "12px 24px", fontSize: 11, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: 1 }}>Detalhe por Escola</div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f9f9f9" }}>
                  <th style={{ padding: "8px 20px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Escola</th>
                  <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Frete</th>
                  <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Data Entrega</th>
                  <th style={{ padding: "8px 16px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Alunos</th>
                </tr>
              </thead>
              <tbody>
                {escolas.sort((a, b) => (a.tipo_frete || "").localeCompare(b.tipo_frete || "")).map((e, i) => (
                  <tr key={e.id} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                    <td style={{ padding: "10px 20px", fontWeight: 600 }}>{e.nome}</td>
                    <td style={{ padding: "10px 16px" }}>
                      <span style={{ background: e.tipo_frete === "CIF" ? "#e8f5e9" : "#fff3e0", color: e.tipo_frete === "CIF" ? "#2e7d32" : "#e65100", padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                        {e.tipo_frete || "—"}
                      </span>
                    </td>
                    <td style={{ padding: "10px 16px", color: "#555", fontSize: 12 }}>{e.data_recebimento ? new Date(e.data_recebimento + "T12:00:00").toLocaleDateString("pt-BR") : "—"}</td>
                    <td style={{ padding: "10px 16px", fontWeight: 800, textAlign: "right" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subView === "programa" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16, marginBottom: 24 }}>
            {Object.entries(porPrograma).map(([prog, dados]) => (
              <div key={prog} style={{ background: "#fff", borderRadius: 8, padding: "20px 24px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)", borderTop: "4px solid #39DF18" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111", marginBottom: 8 }}>{prog}</div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "#111", lineHeight: 1 }}>{dados.alunos.toLocaleString("pt-BR")}</div>
                <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", marginTop: 4 }}>alunos - {dados.escolas} escola{dados.escolas !== 1 ? "s" : ""}</div>
              </div>
            ))}
          </div>
          <div style={{ background: "#fff", borderRadius: 8, overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <div style={{ background: "#111", padding: "12px 24px", fontSize: 11, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: 1 }}>Detalhe por Escola</div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f9f9f9" }}>
                  <th style={{ padding: "8px 20px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Escola</th>
                  <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Programa</th>
                  <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Idioma</th>
                  <th style={{ padding: "8px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Data Entrega</th>
                  <th style={{ padding: "8px 16px", textAlign: "right", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase" }}>Alunos</th>
                </tr>
              </thead>
              <tbody>
                {escolas.sort((a, b) => (a.programa || "").localeCompare(b.programa || "")).map((e, i) => (
                  <tr key={e.id} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                    <td style={{ padding: "10px 20px", fontWeight: 600 }}>{e.nome}</td>
                    <td style={{ padding: "10px 16px", color: "#555", fontSize: 12 }}>{e.programa || "—"}</td>
                    <td style={{ padding: "10px 16px", color: "#555", fontSize: 12 }}>{e.idioma_material || "—"}</td>
                    <td style={{ padding: "10px 16px", color: "#555", fontSize: 12 }}>{e.data_recebimento ? new Date(e.data_recebimento + "T12:00:00").toLocaleDateString("pt-BR") : "—"}</td>
                    <td style={{ padding: "10px 16px", fontWeight: 800, textAlign: "right" }}>{(e.total_alunos || 0).toLocaleString("pt-BR")}</td>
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

export default function Dashboard() {
  const [logado, setLogado]             = useState(false);
  const [equipeLogada, setEquipeLogada] = useState(null);
  const [email, setEmail]               = useState("");
  const [senha, setSenha]               = useState("");
  const [erroLogin, setErroLogin]       = useState("");
  const [manterLogado, setManterLogado] = useState(false);
  // "Esqueci minha senha": só mostra orientação (a redefinição é feita por um administrador)
  const [senhaStep, setSenhaStep]       = useState("login"); // "login"|"ajuda"
  const [msgLogin, setMsgLogin]         = useState("");
  const [menuAberto, setMenuAberto]   = useState(false);
  const [gruposAbertos, setGruposAbertos] = useState({});   // grupos do menu que estão expandidos
  const [profTab, setProfTab]           = useState("");   // professor com acesso a TechLab e Curso Maker
  const [definindoSenha, setDefinindoSenha] = useState(false);
  const [novaSenha, setNovaSenha]       = useState("");
  const [novaSenha2, setNovaSenha2]     = useState("");
  const [erroSenha, setErroSenha]       = useState("");
  const [escolas, setEscolas]           = useState([]);
  const [todosEnvios, setTodosEnvios]   = useState([]);
  const [loading, setLoading]           = useState(false);
  const [busca, setBusca]               = useState("");
  const [ordenar, setOrdenar]           = useState("nome");
  const [escolaSelecionada, setEscolaSelecionada] = useState(null);
  // A tela aberta fica guardada na aba do navegador: atualizar a página (F5) não volta para o início
  const [viewSalva, setViewSalva]         = useState(() => { try { return sessionStorage.getItem("facilite:view") || "dashboard"; } catch { return "dashboard"; } });
  const setView = useCallback((v) => { setViewSalva(v); try { sessionStorage.setItem("facilite:view", v); } catch { /* sem armazenamento: segue sem lembrar */ } }, []);
  const [cicloAtivo, setCicloAtivo]     = useState(null);
  const [ciclosHist, setCiclosHist]     = useState([]);
  const [modalCiclo, setModalCiclo]     = useState(false);
  const [pedidoRomaneio, setPedidoRomaneio] = useState(null);   // pedido vindo do Inspiramaker

  // Entra no sistema a partir de uma sessão do Supabase Auth (só se o e-mail estiver ativo em "usuarios")
  async function entrarComSessao(emailAuth) {
    const { data: usuario } = await supabase
      .from("usuarios").select("*")
      .eq("email", String(emailAuth).trim().toLowerCase())
      .eq("ativo", true)
      .maybeSingle();
    if (!usuario) return false;
    setEquipeLogada({ equipe: usuario.nome, cor: "#39DF18", permissoes: usuario.permissoes || {}, email: usuario.email });
    setLogado(true);
    carregarDados();
    return true;
  }

  useEffect(() => {
    async function iniciar() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        const ok = await entrarComSessao(session.user.email);
        if (ok) {
          if (VEIO_DE_LINK) setDefinindoSenha(true);
          return;
        }
        await supabase.auth.signOut();
        setErroLogin("Este e-mail não tem acesso ativo ao sistema.");
      }
      localStorage.removeItem("mm_dashboard_equipe");   // sessão antiga (sem Supabase Auth) não é mais aceita
    }
    iniciar();
  }, []); // eslint-disable-line

  // Encerra a sessão após 30 minutos sem atividade (LGPD art. 46 — segurança)
  useEffect(() => {
    if (!logado) return;
    let t;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        alert("Sessão encerrada por inatividade. Entre novamente.");
        handleLogout();
      }, 30 * 60 * 1000);
    };
    const eventos = ["mousemove", "keydown", "click", "touchstart", "scroll"];
    eventos.forEach(ev => window.addEventListener(ev, reiniciar, { passive: true }));
    reiniciar();
    return () => { clearTimeout(t); eventos.forEach(ev => window.removeEventListener(ev, reiniciar)); };
  }, [logado]); // eslint-disable-line

  async function enviarLinkSenha(e) {
    e.preventDefault();
    setErroLogin(""); setMsgLogin("");
    const em = email.trim().toLowerCase();
    if (!em) { setErroLogin("Digite seu e-mail."); return; }
    const { error } = await supabase.auth.signInWithOtp({
      email: em,
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + "/dashboard" },
    });
    if (error && /rate|second|minute/i.test(error.message)) {
      setErroLogin("Muitas tentativas. Aguarde alguns minutos e tente de novo.");
    } else {
      // Mesma mensagem para qualquer e-mail, para não revelar quem está cadastrado
      setMsgLogin("Se este e-mail estiver cadastrado, enviamos um link de acesso. Abra o e-mail neste mesmo navegador e clique no link para criar sua senha.");
    }
  }

  async function salvarNovaSenha(e) {
    e.preventDefault();
    setErroSenha("");
    if (novaSenha.length < 8) { setErroSenha("A senha precisa ter pelo menos 8 caracteres."); return; }
    if (novaSenha !== novaSenha2) { setErroSenha("As senhas não conferem."); return; }
    const { error } = await supabase.auth.updateUser({ password: novaSenha });
    if (error) { setErroSenha("Não foi possível salvar: " + error.message); return; }
    setDefinindoSenha(false); setNovaSenha(""); setNovaSenha2("");
    window.history.replaceState(null, "", window.location.pathname);
    alert("Senha criada! Nas próximas vezes, entre com seu e-mail e essa senha.");
  }

  async function handleLogin(e) {
    e.preventDefault();
    setErroLogin(""); setMsgLogin("");
    const emailN = email.trim().toLowerCase();
    // Login (Supabase Auth)
    const { data: au } = await supabase.auth.signInWithPassword({ email: emailN, password: senha });
    if (au?.session) {
      const ok = await entrarComSessao(emailN);
      if (ok) return;
      await supabase.auth.signOut();
      setErroLogin("Este e-mail não tem acesso ativo ao sistema.");
      return;
    }
    setErroLogin("E-mail ou senha incorretos.");
  }

  async function carregarDados() {
    setLoading(true);
    try {
      const { data: todosCiclos } = await supabase
        .from("ciclos")
        .select("*")
        .order("data_inicio", { ascending: false });

      const ativo      = (todosCiclos || []).find(c => !c.data_encerramento);
      const encerrados = (todosCiclos || []).filter(c => !!c.data_encerramento);
      setCicloAtivo(ativo || null);
      setCiclosHist(encerrados);

      let schoolsQuery = supabase.from("schools").select("*").order("created_at", { ascending: false });
      if (ativo) {
        schoolsQuery = schoolsQuery.gte("created_at", ativo.data_inicio);
      }
      const { data: schools } = await schoolsQuery;

      const { data: history } = await supabase.from("alunado_history")
        .select("school_id, total_alunos, cluster, data_submissao")
        .order("data_submissao", { ascending: false });
      const { data: classes }       = await supabase.from("classes").select("school_id, num_alunos");
      const { data: grade_classes } = await supabase.from("grade_classes").select("id, school_id, serie");

      const nomesVistos = new Set();
      const schoolsUnico = [];
      (schools || []).forEach(escola => {
        const nomeNorm = (escola.nome || "").trim().toLowerCase();
        if (!nomesVistos.has(nomeNorm)) {
          nomesVistos.add(nomeNorm);
          const idsNome = (schools || []).filter(s => (s.nome || "").trim().toLowerCase() === nomeNorm).map(s => s.id);
          const histRecente = (history || []).find(h => idsNome.includes(h.school_id));
          const escolaRecente = histRecente ? (schools || []).find(s => s.id === histRecente.school_id) : escola;
          schoolsUnico.push(escolaRecente || escola);
        }
      });

      const mapEscola = (escola) => {
        const hist      = (history || []).find(h => h.school_id === escola.id);
        const turmas    = (classes || []).filter(c => c.school_id === escola.id);
        const series    = (grade_classes || []).filter(g => g.school_id === escola.id);
        const totalCalc = turmas.reduce((a, c) => a + (c.num_alunos || 0), 0);
        return {
          ...escola,
          total_alunos:   hist ? hist.total_alunos   : totalCalc,
          cluster:        hist ? hist.cluster        : calcularCluster(totalCalc),
          data_submissao: hist ? hist.data_submissao : escola.created_at,
          num_series:     series.length,
          num_turmas:     turmas.length,
        };
      };

      setEscolas(schoolsUnico.map(mapEscola));
      setTodosEnvios((schools || []).map(mapEscola));
    } catch (err) {
      console.error("Erro ao carregar dados:", err);
    } finally {
      setLoading(false);
    }
  }

  async function encerrarCiclo(nomeCiclo) {
    if (!cicloAtivo) return;
    try {
      // Busca snapshot dos cortes para salvar junto ao ciclo
      const { data: cortesSnap } = await supabase
        .from("cortes_conferencia")
        .select("*");

      await supabase.from("ciclos").update({
        nome:              nomeCiclo,
        data_encerramento: new Date().toISOString(),
        total_alunos:      totalAlunos,
        total_escolas:     totalEscolas,
        snapshot:          escolas,
        cortes_snapshot:   cortesSnap || [],
      }).eq("id", cicloAtivo.id);

      // Arquiva os romaneios em aberto com o mesmo nome do ciclo
      await supabase.from("romaneios_historico")
        .update({ ciclo_nome: nomeCiclo })
        .is("ciclo_nome", null);

      // Zera alunos de todas as turmas para o novo ciclo
      await supabase.from("classes").update({ num_alunos: 0 }).gte("num_alunos", 0);
      // Limpa histórico para zerar contadores do dashboard
      await supabase.from("alunado_history").delete().gte("total_alunos", 0);

      await supabase.from("ciclos").insert({
        nome:        "Novo Ciclo",
        data_inicio: new Date().toISOString(),
      });

      setModalCiclo(false);
      await carregarDados();
    } catch (err) {
      console.error("Erro ao encerrar ciclo:", err);
    }
  }

  // Inicia um ciclo quando não há nenhum ativo (ex.: tabela de ciclos zerada)
  async function iniciarCiclo() {
    if (cicloAtivo) return;
    const now = new Date();
    const sugestao = `Ciclo ${now.getMonth() < 6 ? "1" : "2"}S ${now.getFullYear()}`;
    const nome = window.prompt("Nome do novo ciclo:", sugestao);
    if (!nome || !nome.trim()) return;

    // Escolas enviadas depois do último ciclo encerrado entram neste ciclo:
    // o início passa a ser o do primeiro envio ainda não arquivado.
    let inicio = new Date().toISOString();
    const ultimoEncerramento = ciclosHist[0]?.data_encerramento;
    let q = supabase.from("schools").select("created_at").order("created_at", { ascending: true }).limit(1);
    if (ultimoEncerramento) q = q.gt("created_at", ultimoEncerramento);
    const { data: primeira } = await q;
    if (primeira && primeira[0]?.created_at) inicio = primeira[0].created_at;

    const { error } = await supabase.from("ciclos").insert({ nome: nome.trim(), data_inicio: inicio });
    if (error) { alert("Erro ao iniciar o ciclo: " + error.message); return; }
    await carregarDados();
  }

  // Salva o romaneio fechado (PDF + Excel + dados) no histórico
  async function salvarRomaneioFechado({ manifest, rotulo, pdf, xlsx }) {
    const base = `${Date.now()}_${(manifest.schoolName || "Escola").replace(/[^a-zA-Z0-9_-]/g, "_")}_${rotulo}`;
    const pdfPath = `${base}.pdf`;
    const xlsxPath = `${base}.xlsx`;

    const up1 = await supabase.storage.from("romaneios").upload(pdfPath, pdf, { contentType: "application/pdf" });
    if (up1.error) throw new Error("Falha ao salvar o PDF: " + up1.error.message);
    const up2 = await supabase.storage.from("romaneios").upload(xlsxPath, xlsx, {
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    if (up2.error) throw new Error("Falha ao salvar o Excel: " + up2.error.message);

    const { error } = await supabase.from("romaneios_historico").insert({
      escola:        manifest.schoolName || "Escola",
      linha:         manifest.linha || null,
      remessa:       rotulo,
      data_romaneio: manifest.date || null,
      total_volumes: manifest.summary?.totalVolumes ?? manifest.volumes?.length ?? null,
      peso_total:    manifest.summary?.totalWeight ?? null,
      pdf_path:      pdfPath,
      xlsx_path:     xlsxPath,
      manifest:      manifest,
      criado_por:    equipeLogada?.equipe || null,
      ciclo_id:      cicloAtivo?.id != null ? String(cicloAtivo.id) : null,
      ciclo_nome:    null, // em aberto até o ciclo ser encerrado
    });
    if (error) throw new Error("Falha ao registrar no histórico: " + error.message);
    alert("Romaneio fechado e salvo no histórico!");
  }

  async function handleDelete(schoolId) {
    await supabase.from("schools").delete().eq("id", schoolId);
    auditar("excluir_escola", "schools", schoolId);
    setEscolaSelecionada(null);
    carregarDados();
  }

  function handleLogout() {
    supabase.auth.signOut();
    localStorage.removeItem("mm_dashboard_equipe");
    setLogado(false);
    setEquipeLogada(null);
    setView("dashboard");
  }

  const escolasFiltradas = todosEnvios
    .filter(e => e.nome.toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => {
      if (ordenar === "nome")   return a.nome.localeCompare(b.nome);
      if (ordenar === "alunos") return b.total_alunos - a.total_alunos;
      if (ordenar === "data")   return new Date(b.data_submissao) - new Date(a.data_submissao);
      return 0;
    });

  const totalAlunos  = escolas.reduce((a, e) => a + e.total_alunos, 0);
  const totalEscolas = escolas.length;
  const porCluster   = ["Diamond", "Gold", "Silver", "Bronze"].map(c => ({
    cluster: c,
    count:  escolas.filter(e => e.cluster === c).length,
    alunos: escolas.filter(e => e.cluster === c).reduce((a, e) => a + e.total_alunos, 0),
  }));

  const perm    = equipeLogada?.permissoes || {};
  const isAdmin = perm.admin === true;
  // Professor: só tem escolas de chamada liberadas (sem nenhuma outra permissão)
  const profTL = !isAdmin && !perm.familias && Array.isArray(perm.chamadaEscolas) && perm.chamadaEscolas.length > 0;
  const profCM = !isAdmin && !perm.cursoMaker && perm.cmProfessor === true;
  const isProfessor = !perm.familias && !perm.cursoMaker && (profTL || profCM);

  const inpLogin = { width: "100%", padding: "11px 14px", border: "1.5px solid #ddd", borderRadius: 4, fontSize: 14, fontFamily: font, boxSizing: "border-box" };

  if (definindoSenha) return (
    <div style={{ minHeight: "100vh", background: "#39DF18", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font }}>
      <form onSubmit={salvarNovaSenha} style={{ background: "#fff", borderRadius: 8, padding: "40px 48px", maxWidth: 400, width: "100%", margin: 20, boxShadow: "0 4px 24px rgba(0,0,0,0.12)" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <LogoMM size={50} cor="#111" />
          <div style={{ fontSize: 20, fontWeight: 800, color: "#111", marginTop: 8 }}>Crie sua senha</div>
          <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Use pelo menos 8 caracteres.</div>
        </div>
        {erroSenha && (
          <div style={{ background: "#fff0f0", border: "1.5px solid #FF3B41", color: "#cc0000", borderRadius: 4, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>{erroSenha}</div>
        )}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: 0.8, display: "block", marginBottom: 6 }}>Nova senha</label>
          <input type="password" value={novaSenha} onChange={e => setNovaSenha(e.target.value)} style={inpLogin} autoComplete="new-password" />
        </div>
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: 0.8, display: "block", marginBottom: 6 }}>Repita a senha</label>
          <input type="password" value={novaSenha2} onChange={e => setNovaSenha2(e.target.value)} style={inpLogin} autoComplete="new-password" />
        </div>
        <button type="submit" style={{ width: "100%", padding: "14px", background: "#39DF18", color: "#000", border: "none", borderRadius: 4, fontSize: 14, fontWeight: 800, fontFamily: font, cursor: "pointer", letterSpacing: 1, textTransform: "uppercase" }}>
          Salvar senha
        </button>
      </form>
    </div>
  );

  if (!logado) return (
    <div style={{ minHeight: "100vh", background: "#39DF18", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font }}>
      <div style={{ background: "#fff", borderRadius: 8, padding: "48px 56px", maxWidth: 400, width: "100%", margin: 20, boxShadow: "0 4px 24px rgba(0,0,0,0.12)" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <LogoMM size={60} cor="#111" />
          <div style={{ fontSize: 22, fontWeight: 800, color: "#111", marginTop: 8 }}>Mundo Maker</div>
          <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>Facilite</div>
        </div>

        {/* ── Login normal ── */}
        {senhaStep === "login" && (
          <form onSubmit={handleLogin}>
            {erroLogin && (
              <div style={{ background: "#fff0f0", border: "1.5px solid #FF3B41", color: "#cc0000", borderRadius: 4, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>
                {erroLogin}
              </div>
            )}
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: 0.8, display: "block", marginBottom: 6 }}>E-mail</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="seu@email.com" style={inpLogin} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 11, fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: 0.8, display: "block", marginBottom: 6 }}>Senha</label>
              <input type="password" value={senha} onChange={e => setSenha(e.target.value)}
                placeholder="Digite a senha" style={inpLogin} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, cursor: "pointer" }}
              onClick={() => setManterLogado(m => !m)}>
              <div style={{ width: 18, height: 18, border: `2px solid ${manterLogado ? "#39DF18" : "#ccc"}`, borderRadius: 3, background: manterLogado ? "#39DF18" : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "all 0.15s" }}>
                {manterLogado && <span style={{ fontSize: 11, fontWeight: 900, color: "#000" }}>v</span>}
              </div>
              <span style={{ fontSize: 13, color: "#555", userSelect: "none" }}>Manter conectado</span>
            </div>
            <button type="submit" style={{ width: "100%", padding: "14px", background: "#39DF18", color: "#000", border: "none", borderRadius: 4, fontSize: 14, fontWeight: 800, fontFamily: font, cursor: "pointer", letterSpacing: 1, textTransform: "uppercase" }}>
              ENTRAR
            </button>
            <div style={{ textAlign: "center", marginTop: 16 }}>
              <button type="button" onClick={() => setSenhaStep("ajuda")}
                style={{ background: "none", border: "none", color: "#888", fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: font }}>
                Primeiro acesso / Esqueci minha senha
              </button>
            </div>
            <div style={{ textAlign: "center", marginTop: 10 }}>
              <a href="/privacidade" target="_blank" rel="noreferrer" style={{ color: "#aaa", fontSize: 12, fontFamily: font }}>Aviso de Privacidade</a>
            </div>
          </form>
        )}

        {/* ── Criar / redefinir senha por e-mail ── */}
        {senhaStep === "ajuda" && (
          <form onSubmit={enviarLinkSenha}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111", marginBottom: 8 }}>Criar ou redefinir senha</div>
            <div style={{ fontSize: 13, color: "#666", marginBottom: 16, lineHeight: 1.5 }}>
              Digite seu e-mail de acesso. Vamos enviar um link para você criar uma nova senha.
            </div>
            {erroLogin && (
              <div style={{ background: "#fff0f0", border: "1.5px solid #FF3B41", color: "#cc0000", borderRadius: 4, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>{erroLogin}</div>
            )}
            {msgLogin && (
              <div style={{ background: "#f0fff0", border: "1.5px solid #39DF18", color: "#1a6b08", borderRadius: 4, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>{msgLogin}</div>
            )}
            <input type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com" style={{ ...inpLogin, marginBottom: 14 }} />
            <button type="submit" style={{ width: "100%", padding: "13px", background: "#39DF18", color: "#000", border: "none", borderRadius: 4, fontSize: 14, fontWeight: 800, fontFamily: font, cursor: "pointer", marginBottom: 10 }}>
              Enviar link por e-mail
            </button>
            <button type="button" onClick={() => { setSenhaStep("login"); setMsgLogin(""); setErroLogin(""); }}
              style={{ width: "100%", padding: "11px", background: "none", color: "#555", border: "1.5px solid #ddd", borderRadius: 4, fontSize: 13, fontFamily: font, cursor: "pointer" }}>
              ← Voltar ao login
            </button>
          </form>
        )}
      </div>
    </div>
  );

  if (isProfessor) {
    const ambos = profTL && profCM;
    const aba = ambos ? (profTab || "tl") : profCM ? "cm" : "tl";
    const tabBtn = (id, nome) => (
      <button onClick={() => setProfTab(id)}
        style={{ background: aba === id ? "#39DF18" : "rgba(255,255,255,.12)", color: aba === id ? "#231F20" : "#fff", border: "none", borderRadius: 4, padding: "8px 16px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>{nome}</button>
    );
    return (
      <div>
        {ambos && <div style={{ background: "#231F20", padding: "10px clamp(16px,4vw,40px) 0", display: "flex", gap: 8 }}>{tabBtn("tl", "TechLab")}{tabBtn("cm", "Curso Maker")}</div>}
        {aba === "cm"
          ? <CursoMaker modoProfessor onSair={handleLogout} nomeUsuario={equipeLogada?.equipe} />
          : <Familias modoProfessor onSair={handleLogout} nomeUsuario={equipeLogada?.equipe} />}
      </div>
    );
  }

  if (perm.comprasExclusivo && perm.comprasVM && !isAdmin) {
    return (
      <div style={{ minHeight: "100vh", background: "#f4f4f4", fontFamily: font }}>
        <div style={{ background: "#231F20", color: "#fff", padding: "12px clamp(16px,4vw,40px)", display: "flex", alignItems: "center", gap: 14 }}>
          <LogoMM size={30} cor="#39DF18" />
          <div style={{ fontWeight: 800, fontSize: 15 }}>Mundo Maker · Compras Vila Madalena</div>
          <div style={{ marginLeft: "auto", fontSize: 12, opacity: 0.8 }}>{equipeLogada?.equipe}</div>
          <button onClick={handleLogout} style={{ background: "transparent", color: "#fff", border: "1px solid #666", borderRadius: 4, padding: "6px 14px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>SAIR</button>
        </div>
        <Compras quadro="vila_madalena" semVoltar usuario={equipeLogada?.email || ""} nome={equipeLogada?.equipe}
          podeAprovar={!!perm.comprasAprovar} isAdmin={false} />
      </div>
    );
  }

  const itensMenu = [
    { grupo: "Geral", itens: [
      { id: "dashboard", label: "Início", show: true },
      { id: "historico", label: `Histórico de Ciclos${ciclosHist.length > 0 ? ` (${ciclosHist.length})` : ""}`, show: !!perm.historico },
      { id: "escolas", label: "Escolas", show: !!perm.escolas },
    ] },
    { grupo: "Produção", itens: [
      { id: "inspiramaker", label: "Inspiramaker", show: !!perm.inspiramaker },
      { id: "class", label: "Class", show: !!perm.inspiramaker },
      { id: "projecao", label: "Projeção de Material", show: !!perm.projecao },
      { id: "cortes", label: "Conf. Cortes", show: !!perm.projecao },
      { id: "conferencia", label: "Conferência Facilite", show: !!(perm.conferencia || isAdmin) },
      { id: "romaneio", label: "Romaneio", show: true },
      { id: "histromaneios", label: "Hist. Romaneios", show: true },
      { id: "etiquetas", label: "Etiquetas", show: !!(perm.etiquetas || isAdmin) },
      { id: "histetiquetas", label: "Hist. Etiquetas", show: !!(perm.etiquetasHistorico || isAdmin) },
    ] },
    { grupo: "Compras", itens: [
      { id: "compras", label: "Compras Produção", show: !!(perm.compras || isAdmin) },
      { id: "comprasvm", label: "Compras Vila Madalena", show: !!(perm.comprasVM || isAdmin) },
    ] },
    { grupo: "Cadastros", itens: [
      { id: "baseescolas", label: "Base Escolas", show: !!perm.baseEscolas || !!perm.baseEscolasRelatos },
      { id: "pops", label: "POPs", show: true },
    ] },
    { grupo: "Cursos", itens: [
      { id: "familias", label: "TechLab", show: !!(perm.familias || isAdmin) },
      { id: "cursomaker", label: "Curso Maker", show: !!(perm.cursoMaker || isAdmin) },
    ] },
    { grupo: "Planejamento", itens: [
      { id: "mapeamentos", label: "Mapeamentos", show: !!(perm.mapeamentos || isAdmin) },
    ] },
    { grupo: "Administração", itens: [
      { id: "usuarios", label: "Usuários", show: isAdmin },
      { id: "lgpd", label: "LGPD e auditoria", show: isAdmin },
    ] },
  ].map(g => ({ ...g, itens: g.itens.filter(i => i.show) })).filter(g => g.itens.length > 0);
  // só abre a tela lembrada se a pessoa ainda tem acesso a ela; senão, volta ao início
  const viewsPermitidas = new Set(itensMenu.flatMap(g => g.itens).filter(i => i.show).map(i => i.id));
  const view = viewsPermitidas.has(viewSalva) || (viewSalva === "dashboard") ? viewSalva : "dashboard";
  const itemAtual = itensMenu.flatMap(g => g.itens).find(i => i.id === view);

  return (
    <div style={{ minHeight: "100vh", background: "#f5f5f5", fontFamily: font }}>
      <div className="mm-topo" style={{ background: "#39DF18", padding: "16px 40px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <LogoMM size={44} cor="#111" />
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#000", lineHeight: 1.1 }}>Mundo Maker</div>
            {cicloAtivo && (
              <div style={{ fontSize: 11, color: "#333" }}>
                Ciclo ativo: <strong>{cicloAtivo.nome}</strong> — desde {new Date(cicloAtivo.data_inicio).toLocaleDateString("pt-BR")}
              </div>
            )}
          </div>
        </div>
        <div className="mm-acoes" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <SinoNotificacoes tema="claro" onAbrirMapeamentos={() => setView("mapeamentos")} />
          <div style={{ position: "relative" }}>
            <button onClick={() => { if (!menuAberto) { const g = itensMenu.find(x => x.itens.some(i => i.id === view)); setGruposAbertos(g ? { [g.grupo]: true } : {}); } setMenuAberto(m => !m); }}
              style={{ background: "#000", color: "#fff", border: "none", borderRadius: 4, padding: "9px 18px", fontSize: 13, fontWeight: 800, fontFamily: font, cursor: "pointer", whiteSpace: "nowrap" }}>
              ☰ Menu{itemAtual && itemAtual.id !== "dashboard" ? ` · ${itemAtual.label}` : ""}
            </button>
            {menuAberto && (
              <>
                <div onClick={() => setMenuAberto(false)} style={{ position: "fixed", inset: 0, zIndex: 900 }} />
                <div style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 901, background: "#fff", borderRadius: 8, boxShadow: "0 8px 28px rgba(0,0,0,.25)", minWidth: 250, maxHeight: "75vh", overflowY: "auto", padding: "6px 0" }}>
                  {itensMenu.map(g => (
                    <div key={g.grupo}>
                      <button onClick={() => setGruposAbertos(o => ({ ...o, [g.grupo]: !o[g.grupo] }))}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", border: "none", background: "#fff", cursor: "pointer", padding: "11px 18px 6px", fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: "#888", fontFamily: font, textAlign: "left" }}>
                        <span>{g.grupo}</span><span style={{ fontSize: 10 }}>{gruposAbertos[g.grupo] ? "▾" : "▸"}</span>
                      </button>
                      {gruposAbertos[g.grupo] && g.itens.map(i => (
                        <button key={i.id} onClick={() => { if (i.id === "romaneio") setPedidoRomaneio(null); setView(i.id); setMenuAberto(false); }}
                          style={{ display: "block", width: "100%", textAlign: "left", border: "none", cursor: "pointer", padding: "10px 18px", fontSize: 14, fontFamily: font,
                            background: view === i.id ? "#39DF18" : "#fff", color: "#111", fontWeight: view === i.id ? 800 : 600 }}>
                          {i.label}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          {isAdmin && cicloAtivo && (
            <button onClick={() => setModalCiclo(true)}
              style={{ background: "#e53935", color: "#fff", border: "none", borderRadius: 4, padding: "8px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
              Encerrar Ciclo
            </button>
          )}
          {isAdmin && !cicloAtivo && !loading && (
            <button onClick={iniciarCiclo}
              style={{ background: "#fff", color: "#000", border: "2px solid #000", borderRadius: 4, padding: "6px 16px", fontSize: 12, fontWeight: 800, fontFamily: font, cursor: "pointer" }}>
              Iniciar Ciclo
            </button>
          )}
          {equipeLogada && (
            <span style={{ background: equipeLogada.cor, color: "#000", padding: "5px 12px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>
              {equipeLogada.equipe}
            </span>
          )}
          <button onClick={handleLogout}
            style={{ background: "#000", color: "#fff", border: "none", borderRadius: 4, padding: "8px 16px", fontSize: 12, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
            SAIR
          </button>
        </div>
      </div>

      {view === "historico" && (
        <HistoricoCiclos ciclos={ciclosHist} onVoltar={() => setView("dashboard")} />
      )}

      {view === "escolas" && (
        <EscolasDashboard onVoltar={() => setView("dashboard")} />
      )}

      {view === "inspiramaker" && (
        <InspiramakerDashboard onVoltar={() => setView("dashboard")}
          onGerarRomaneio={(pedido) => { setPedidoRomaneio(pedido); setView("romaneio"); }} />
      )}

      {view === "class" && perm.inspiramaker && (
        <InspiramakerDashboard key="class" modo="class" onVoltar={() => setView("dashboard")} />
      )}

      {view === "baseescolas" && (
        <BaseEscolas onVoltar={() => setView("dashboard")} equipeLogada={equipeLogada} limitado={!perm.baseEscolas && !isAdmin && !!perm.baseEscolasRelatos} podeExcluirForm={perm.excluirFormularios === true} />
      )}

      {view === "cortes" && (
        <CortesDashboard onVoltar={() => setView("dashboard")} />
      )}

      {view === "conferencia" && (perm.conferencia || isAdmin) && (
        <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "8px 16px", background: "#f5f5f5", borderBottom: "1px solid #e0e0e0", display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={() => setView("dashboard")}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font }}>
              ← Voltar ao Dashboard
            </button>
            <span style={{ fontSize: 13, fontWeight: 800, fontFamily: font }}>Conferência Facilite</span>
            <a href="https://conferencia-facilite.vercel.app/" target="_blank" rel="noreferrer"
              style={{ marginLeft: "auto", fontSize: 12, fontWeight: 700, fontFamily: font, color: "#111" }}>
              Abrir em nova aba ↗
            </a>
          </div>
          <iframe title="Conferência Facilite" src="https://conferencia-facilite.vercel.app/" allow="camera; clipboard-write; fullscreen"
            style={{ flex: 1, width: "100%", border: "none" }} />
        </div>
      )}

      {view === "romaneio" && (
        <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "8px 16px", background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
            <button onClick={() => setView("dashboard")}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font }}>
              ← Voltar ao Dashboard
            </button>
          </div>
          <div style={{ flex: 1, overflow: "hidden" }}>
            <RomaneioTab altura="calc(100vh - 41px)" onFecharRomaneio={salvarRomaneioFechado} pedidoInicial={pedidoRomaneio || undefined} />
          </div>
        </div>
      )}

      {view === "etiquetas" && (perm.etiquetas || isAdmin) && (
        <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "8px 16px", background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
            <button onClick={() => setView("dashboard")}
              style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#555", fontFamily: font }}>
              ← Voltar ao Dashboard
            </button>
          </div>
          <div style={{ flex: 1, overflow: "hidden" }}>
            <Suspense fallback={<div style={{ padding: 24, fontFamily: font }}>Carregando etiquetas…</div>}>
              <EtiquetasTab
                altura="calc(100vh - 41px)"
                usuario={{ email: equipeLogada?.email || "", nome: equipeLogada?.equipe }}
                onRegistrar={registrarEtiqueta}
                armazenamento={armazenamentoEtiquetas}
              />
            </Suspense>
          </div>
        </div>
      )}

      {view === "comprasvm" && (perm.comprasVM || isAdmin) && (
        <Compras key="vm" quadro="vila_madalena" onVoltar={() => setView("dashboard")} usuario={equipeLogada?.email || ""} nome={equipeLogada?.equipe}
          podeAprovar={!!(perm.comprasAprovar || isAdmin)} isAdmin={!!isAdmin} />
      )}

      {view === "compras" && (perm.compras || isAdmin) && (
        <Compras onVoltar={() => setView("dashboard")} usuario={equipeLogada?.email || ""} nome={equipeLogada?.equipe}
          podeAprovar={!!(perm.comprasAprovar || isAdmin)} isAdmin={!!isAdmin} />
      )}

      {view === "histetiquetas" && (perm.etiquetasHistorico || isAdmin) && (
        <HistoricoEtiquetas onVoltar={() => setView("dashboard")} />
      )}

      {view === "histromaneios" && (
        <HistoricoRomaneios onVoltar={() => setView("dashboard")} />
      )}

      {view === "familias" && (perm.familias || isAdmin) && (
        <Familias onVoltar={() => setView("dashboard")} podeExcluir={isAdmin} />
      )}

      {view === "cursomaker" && (perm.cursoMaker || isAdmin) && (
        <CursoMaker onVoltar={() => setView("dashboard")} podeExcluir={isAdmin} />
      )}

      {view === "pops" && (
        <PopsDocumentos onVoltar={() => setView("dashboard")} isAdmin={isAdmin} usuario={equipeLogada?.equipe} email={equipeLogada?.email} permissoesIniciais={equipeLogada?.permissoes} />
      )}

      {view === "usuarios" && (
        <GerenciarUsuarios onVoltar={() => setView("dashboard")} />
      )}

      {view === "mapeamentos" && (perm.mapeamentos || isAdmin) && (
        <Mapeamentos onVoltar={() => setView("dashboard")} />
      )}

      {view === "lgpd" && isAdmin && (
        <LgpdAdmin onVoltar={() => setView("dashboard")} />
      )}

      {view === "projecao" && (
        <ProjecaoMaterial escolas={escolas} onVoltar={() => setView("dashboard")} />
      )}

      {view === "dashboard" && (
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: 60, color: "#666", fontSize: 16 }}>Carregando dados...</div>
          ) : (
            <>
              {(perm.mapeamentos || isAdmin) && <FaixaMapeamentos onAbrir={() => setView("mapeamentos")} />}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
                <div style={{ background: "#111", borderRadius: 8, padding: "24px 28px" }}>
                  <div style={{ fontSize: 48, fontWeight: 800, color: "#39DF18", lineHeight: 1 }}>{totalAlunos.toLocaleString("pt-BR")}</div>
                  <div style={{ fontSize: 12, color: "#aaa", textTransform: "uppercase", letterSpacing: 1, marginTop: 4 }}>Total de Alunos</div>
                  {cicloAtivo && <div style={{ fontSize: 11, color: "#555", marginTop: 6 }}>Ciclo: {cicloAtivo.nome}</div>}
                </div>
                <div style={{ background: "#fff", borderRadius: 8, padding: "24px 28px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                  <div style={{ fontSize: 48, fontWeight: 800, color: "#111", lineHeight: 1 }}>{totalEscolas}</div>
                  <div style={{ fontSize: 12, color: "#888", textTransform: "uppercase", letterSpacing: 1, marginTop: 4 }}>Escolas Cadastradas</div>
                  {cicloAtivo && <div style={{ fontSize: 11, color: "#aaa", marginTop: 6 }}>Ciclo: {cicloAtivo.nome}</div>}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 32 }}>
                {porCluster.map(({ cluster, count, alunos }) => (
                  <div key={cluster} style={{ background: CLUSTER_INFO[cluster].bg, color: CLUSTER_INFO[cluster].text, borderRadius: 8, padding: "20px" }}>
                    <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{count}</div>
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.8, marginTop: 2 }}>{CLUSTER_PT[cluster]}</div>
                    <div style={{ fontSize: 12, marginTop: 6, opacity: 0.8 }}>{alunos.toLocaleString("pt-BR")} alunos</div>
                  </div>
                ))}
              </div>

              <div style={{ background: "#fff", borderRadius: 8, padding: "24px 28px", marginBottom: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#111", textTransform: "uppercase", letterSpacing: 1, marginBottom: 20 }}>Distribuição por Cluster</div>
                {porCluster.map(({ cluster, count }) => {
                  const pct = totalEscolas > 0 ? (count / totalEscolas) * 100 : 0;
                  return (
                    <div key={cluster} style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#333" }}>{CLUSTER_PT[cluster]}</span>
                        <span style={{ fontSize: 12, color: "#666" }}>{count} escola{count !== 1 ? "s" : ""} ({pct.toFixed(0)}%)</span>
                      </div>
                      <div style={{ height: 10, background: "#f0f0f0", borderRadius: 5 }}>
                        <div style={{ height: 10, background: CLUSTER_INFO[cluster].bg, borderRadius: 5, width: `${pct}%`, transition: "width 0.5s ease" }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ background: "#fff", borderRadius: 8, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", overflow: "hidden" }}>
                <div style={{ background: "#111", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: 1.5 }}>Envio de Formulários</div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar escola..."
                      style={{ padding: "7px 12px", borderRadius: 4, border: "none", fontSize: 13, fontFamily: font, width: 200 }} />
                    <select value={ordenar} onChange={e => setOrdenar(e.target.value)}
                      style={{ padding: "7px 12px", borderRadius: 4, border: "none", fontSize: 13, fontFamily: font, background: "#fff" }}>
                      <option value="nome">Ordenar: Nome</option>
                      <option value="alunos">Ordenar: Alunos</option>
                      <option value="data">Ordenar: Data</option>
                    </select>
                  </div>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#f5f5f5" }}>
                        {["Escola", "Programa", "Idioma", "Cluster", "Alunos", "Frete", "Data", "Ações"].map(h => (
                          <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontSize: 10, fontWeight: 700, color: "#888", textTransform: "uppercase", letterSpacing: 0.8, whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {escolasFiltradas.length === 0 ? (
                        <tr><td colSpan={8} style={{ padding: "32px", textAlign: "center", color: "#aaa", fontSize: 14 }}>
                          {busca ? "Nenhuma escola encontrada." : "Nenhum formulário enviado neste ciclo."}
                        </td></tr>
                      ) : escolasFiltradas.map((escola, i) => (
                        <tr key={escola.id} style={{ borderTop: "1px solid #f0f0f0", background: i % 2 === 0 ? "#fff" : "#fafafa" }}>
                          <td style={{ padding: "12px 16px", fontWeight: 600, color: "#111" }}>{escola.nome}</td>
                          <td style={{ padding: "12px 16px", color: "#555", fontSize: 12 }}>{escola.programa || "—"}</td>
                          <td style={{ padding: "12px 16px", color: "#555", fontSize: 12 }}>{escola.idioma_material || "—"}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{ background: CLUSTER_INFO[escola.cluster]?.bg || "#eee", color: CLUSTER_INFO[escola.cluster]?.text || "#000", padding: "3px 10px", borderRadius: 50, fontSize: 11, fontWeight: 700 }}>
                              {CLUSTER_PT[escola.cluster] || escola.cluster}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", fontWeight: 700, color: "#111" }}>{escola.total_alunos.toLocaleString("pt-BR")}</td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{ background: escola.tipo_frete === "CIF" ? "#e8f5e9" : "#fff3e0", color: escola.tipo_frete === "CIF" ? "#2e7d32" : "#e65100", padding: "3px 8px", borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                              {escola.tipo_frete || "—"}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", color: "#888", whiteSpace: "nowrap" }}>
                            {new Date(escola.data_submissao).toLocaleDateString("pt-BR")}
                          </td>
                          <td style={{ padding: "12px 16px", whiteSpace: "nowrap" }}>
                            <button onClick={() => setEscolaSelecionada(escola)}
                              style={{ background: "#111", color: "#fff", border: "none", borderRadius: 4, padding: "6px 12px", fontSize: 11, fontWeight: 700, fontFamily: font, cursor: "pointer" }}>
                              Ver mais
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ModalDetalhes
        escola={escolaSelecionada}
        onClose={() => setEscolaSelecionada(null)}
        onDelete={handleDelete}
        isAdmin={isAdmin}
      />

      {modalCiclo && (
        <ModalEncerrarCiclo
          cicloAtivo={cicloAtivo}
          totalAlunos={totalAlunos}
          totalEscolas={totalEscolas}
          escolas={escolas}
          onConfirmar={encerrarCiclo}
          onClose={() => setModalCiclo(false)}
        />
      )}
    </div>
  );
}