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

const PROGRAMAS = ["Oficina - Quinzenal", "Oficina - Semanal", "Class - Uno", "Class - Duo", "TechLab", "PensAÍ"];
const SEGMENTOS = ["Infantil", "Fundamental 1", "Fundamental 2", "Ensino Médio"];
const FORMACAO = ["São Paulo (Mundo Maker)", "Na escola"];

// PDF com o mesmo formato do formulário (mesmas seções, perguntas e opções, com a resposta marcada)
export function abrirPDFTransicao(d, enviadoEm) {
  d = d || {};
  const cnpj = String(d.cnpj || "").replace(/\D/g, "");
  const cnpjFmt = cnpj.length === 14 ? cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : d.cnpj;
  const validade = d.validade ? new Date(d.validade + "T12:00:00").toLocaleDateString("pt-BR") : "";

  const q = (rotulo, valor, full) =>
    `<div class="q${full ? " full" : ""}"><div class="ql">${esc(rotulo)}</div><div class="qa${valor === "" || valor == null ? " vazio" : ""}">${valor === "" || valor == null ? "Não informado" : esc(valor)}</div></div>`;
  const opcoes = (rotulo, lista, marcados) =>
    `<div class="q full"><div class="ql">${esc(rotulo)}</div><div class="ops">${lista.map(o => {
      const on = marcados.includes(o);
      return `<span class="op${on ? " on" : ""}"><i>${on ? "✔" : ""}</i>${esc(o)}</span>`;
    }).join("")}</div></div>`;

  const win = window.open("", "_blank");
  if (!win) { alert("Permita pop-ups para gerar o PDF."); return; }
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Documento de Transição — ${esc(d.nome)}</title>
  <style>*{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111;background:#fff;padding:24px;max-width:800px;margin:0 auto}
  .print-btn{background:#111;color:#fff;border:none;padding:10px 22px;font-size:13px;font-weight:700;cursor:pointer;border-radius:4px;margin-bottom:18px}
  .head{background:#39DF18;padding:22px 26px;border-radius:4px;margin-bottom:6px}
  .head small{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
  .head h1{font-size:23px;font-weight:800;line-height:1.15;margin-top:6px}
  .quem{font-size:11px;color:#444;margin:8px 2px 16px}
  .card{border:1px solid #ddd;border-radius:6px;margin-bottom:14px;overflow:hidden;page-break-inside:avoid}
  .ct{background:#111;color:#fff;padding:9px 16px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
  .cb{padding:6px 16px 14px;display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
  .q{padding-top:10px;min-width:0}.full{grid-column:1/-1}
  .ql{font-size:11px;font-weight:700;color:#444;margin-bottom:3px}
  .qa{font-size:14px;font-weight:600;border:2px solid #DCDDDE;border-radius:6px;padding:8px 11px;overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.45;background:#fafafa}
  .qa.vazio{color:#aaa;font-weight:400;font-style:italic}
  .ops{display:flex;flex-wrap:wrap;gap:6px 22px;padding:2px 0}
  .op{display:flex;align-items:center;gap:7px;font-size:13px;color:#777}
  .op i{width:15px;height:15px;border:2px solid #999;border-radius:3px;display:inline-block;font-style:normal;font-size:11px;line-height:11px;text-align:center;font-weight:800}
  .op.on{color:#111;font-weight:800}.op.on i{background:#39DF18;border-color:#111;color:#111}
  .rod{margin-top:14px;font-size:10px;color:#888;text-align:center}
  @media print{.print-btn{display:none}body{padding:0}}</style></head><body>
  <button class="print-btn" onclick="window.print()">🖨️ Imprimir / Salvar como PDF</button>
  <div class="head"><small>Mundo Maker · Facilite</small><h1>Documento de Transição<br>Comercial para Sucesso do Cliente</h1></div>
  <div class="quem">Preenchido em <b>${esc(fmtDataHora(enviadoEm) || "—")}</b></div>

  <div class="card"><div class="ct">1. Quem está preenchendo</div><div class="cb">
    ${q("Nome", d.vendedor_nome)}${q("E-mail", d.vendedor_email)}
  </div></div>

  <div class="card"><div class="ct">2. Escola</div><div class="cb">
    ${q("Nome da escola", d.nome, true)}${q("CNPJ", cnpjFmt, true)}
    ${q("CEP", d.cep)}${q("Número", d.numero)}
    ${q("Rua / Avenida", d.logradouro, true)}
    ${q("Complemento", d.complemento)}${q("Bairro", d.bairro)}
    ${q("Cidade", d.cidade)}${q("UF", d.uf)}
  </div></div>

  <div class="card"><div class="ct">3. Contato principal da escola</div><div class="cb">
    ${q("Nome do contato", d.contato_nome)}${q("Cargo", d.contato_cargo)}
    ${q("E-mail", d.contato_email)}${q("Telefone", d.contato_telefone)}
  </div></div>

  <div class="card"><div class="ct">4. Contratação</div><div class="cb">
    ${q("Número de alunos contratados", d.num_alunos)}${q("Duração de aula", d.duracao_aula)}
    ${q("Validade do contrato", validade)}${q("Escola usará o serviço de arquitetura?", d.usa_arquitetura)}
    ${opcoes("Segmento de ensino", SEGMENTOS, d.segmentos || [])}
    ${opcoes("Qual programa a escola utilizará?", PROGRAMAS, [d.programa])}
    ${opcoes("Formação será em São Paulo (Mundo Maker) ou na escola?", FORMACAO, [d.formacao_local])}
    ${q("Contexto de negociação da escola", d.contexto, true)}
  </div></div>
  <div class="rod">Documento gerado pelo Facilite · Mundo Maker</div>
  </body></html>`);
  win.document.close();
}
