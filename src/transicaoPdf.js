// PDF (janela de impressão → "Salvar como PDF") do Documento de Transição preenchido pelo Comercial.
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function fmtDataHora(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const dia = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${dia} às ${hora}`;
}

// Lista de campos (rótulo + valor) do documento, na ordem do formulário
export function camposTransicao(d) {
  d = d || {};
  const cnpj = String(d.cnpj || "").replace(/\D/g, "");
  const cnpjFmt = cnpj.length === 14 ? cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.cnpj;
  const endereco = [
    d.logradouro && `${d.logradouro}${d.numero ? ", " + d.numero : ""}${d.complemento ? " — " + d.complemento : ""}`,
    d.bairro, [d.cidade, d.uf].filter(Boolean).join("/"), d.cep,
  ].filter(Boolean).join(" · ");
  return [
    ["Nome da escola", d.nome],
    ["CNPJ", cnpjFmt],
    ["Endereço", endereco],
    ["Contato principal da escola", [d.contato_nome, d.contato_cargo].filter(Boolean).join(" — ")],
    ["E-mail do contato", d.contato_email],
    ["Telefone do contato", d.contato_telefone],
    ["Alunos contratados", d.num_alunos],
    ["Segmento de ensino", (d.segmentos || []).join(", ")],
    ["Duração de aula", d.duracao_aula],
    ["Programa", d.programa],
    ["Validade do contrato", d.validade ? new Date(d.validade + "T12:00:00").toLocaleDateString("pt-BR") : ""],
    ["Serviço de arquitetura", d.usa_arquitetura],
    ["Formação", d.formacao_local],
  ].filter(([, v]) => v !== undefined && v !== null && v !== "");
}

export function abrirPDFTransicao(d, enviadoEm) {
  d = d || {};
  const campos = camposTransicao(d);
  const win = window.open("", "_blank");
  if (!win) { alert("Permita pop-ups para gerar o PDF."); return; }
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Documento de Transição — ${esc(d.nome)}</title>
  <style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;font-size:13px;color:#111;background:#fff;padding:24px;max-width:800px;margin:0 auto}
  .print-btn{background:#39DF18;border:none;padding:10px 22px;font-size:13px;font-weight:700;cursor:pointer;border-radius:4px;margin-bottom:20px}
  .header{background:#39DF18;padding:20px 24px;border-radius:4px;margin-bottom:20px}.header h1{font-size:18px;font-weight:800}.header p{margin-top:4px;font-size:12px}
  .section{border:1px solid #ddd;border-radius:4px;overflow:hidden;margin-bottom:16px}.sec-title{background:#111;color:#fff;padding:9px 16px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1px}
  .sec-body{padding:16px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.f-label{font-size:10px;color:#888;text-transform:uppercase;letter-spacing:.8px;margin-bottom:2px}
  .f-val{font-weight:600;font-size:13px;overflow-wrap:anywhere}.full{grid-column:1/-1}.ctx{white-space:pre-wrap;line-height:1.5}
  @media print{.print-btn{display:none}body{padding:0}}</style></head><body>
  <button class="print-btn" onclick="window.print()">🖨️ Imprimir / Salvar como PDF</button>
  <div class="header"><h1>Mundo Maker — Documento de Transição</h1>
  <p>Comercial para Sucesso do Cliente · ${esc(d.nome || "")}</p>
  <p>Preenchido em ${esc(fmtDataHora(enviadoEm) || "—")} por ${esc(d.vendedor_nome || "—")}${d.vendedor_email ? " (" + esc(d.vendedor_email) + ")" : ""}</p></div>
  <div class="section"><div class="sec-title">Dados da venda</div><div class="sec-body"><div class="grid">
  ${campos.map(([l, v]) => `<div${String(v).length > 60 ? ' class="full"' : ""}><div class="f-label">${esc(l)}</div><div class="f-val">${esc(v)}</div></div>`).join("")}
  </div></div></div>
  <div class="section"><div class="sec-title">Contexto de negociação</div><div class="sec-body"><div class="f-val ctx">${esc(d.contexto || "—")}</div></div></div>
  </body></html>`);
  win.document.close();
}
