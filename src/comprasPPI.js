// Leitor do arquivo do PPI (página salva do sistema de compras): lista de projetos + lista de insumos.
// Insumos "em vermelho" = linha com a classe table-danger (saldo pós compra negativo).

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// "1.301,0" -> 1301 ; "R$ 0,494" -> 0.494
export function numBR(t) {
  const x = String(t || "").replace(/R\$/g, "").replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = parseFloat(x);
  return Number.isFinite(n) ? n : 0;
}

const txt = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

export function lerPPI(doc) {
  const titulo = txt(doc.querySelector("h1")).replace(/^PPI\s*/i, "").trim() || "PPI";
  const tabelas = Array.from(doc.querySelectorAll("table"));
  const cab = (t) => txt(t.rows[0]).toLowerCase();
  const tIns = tabelas.find((t) => cab(t).includes("insumo") && cab(t).includes("saldo"));
  const tProj = tabelas.find((t) => cab(t).includes("projeto") && !cab(t).includes("insumo"));
  if (!tIns) throw new Error("Não encontrei a tabela de insumos neste arquivo. É a página do PPI salva do sistema?");

  const projetos = [];
  if (tProj) {
    Array.from(tProj.rows).slice(1).forEach((tr) => {
      const c = tr.cells;
      if (!c || c.length < 2) return;
      const bruto = txt(c[1]);
      const prj = (bruto.match(/#PRJ(\d+)/) || [])[1] || "";
      const tituloProj = bruto.replace(/\(#PRJ\d+\)/, "").replace(/[\s:\-–]+$/, "").trim();
      if (!tituloProj) return;
      projetos.push({ titulo: tituloProj, prj, qtd: numBR(txt(c[0])) });
    });
  }

  const insumos = [];
  Array.from(tIns.rows).slice(1).forEach((tr) => {
    const c = tr.cells;
    if (!c || c.length < 18) return;
    const bruto = txt(c[2]);
    const link = c[2].querySelector("a")?.getAttribute("href") || "";
    const mtr = (link.match(/mtr_id=(\d+)/) || bruto.match(/#MTR(\d+)/) || [])[1] || "";
    if (!mtr) return;
    const linhas = Array.from(c[3].querySelectorAll("li")).map((li) => txt(li).replace(/^-+\s*/, "")).filter(Boolean);
    const saldoPos = numBR(txt(c[14]));
    insumos.push({
      vermelho: tr.classList.contains("table-danger"),
      mtr_id: mtr,
      grupo: txt(c[1]),
      nome: bruto.replace(/\(#MTR\d+\)/, "").trim(),
      linhas,
      demanda_ppi: numBR(txt(c[4])),
      unidade: txt(c[5]),
      estoque: numBR(txt(c[6])),
      reserva: numBR(txt(c[8])),
      compras_andamento: numBR(txt(c[10])),
      saldo: numBR(txt(c[12])),
      saldo_pos: saldoPos,
      ultimo_valor: numBR(txt(c[16])),
      link: link || "",
    });
  });
  return { titulo, projetos, insumos };
}

// Qtd necessária = o que falta para o saldo pós compra chegar a zero. Com 10% de margem (unidade inteira arredonda para cima).
export function qtdNecessaria(saldoPos) {
  return Math.max(0, Math.round(-saldoPos * 100) / 100);
}
export function qtdCom10(q, unidade) {
  const v = q * 1.1;
  return /^un/i.test(String(unidade || "")) ? Math.ceil(v - 1e-9) : Math.ceil(v * 100 - 1e-9) / 100;
}

// Projetos que o insumo atende: o arquivo não traz a lista de materiais por projeto,
// então procuramos o título do projeto dentro do nome do insumo (ex.: "Fossil Hunters ...").
export function projetosDoInsumo(nomeInsumo, projetos) {
  const nn = " " + norm(nomeInsumo) + " ";
  const mapa = {};
  projetos.forEach((p) => {
    const t = norm(p.titulo);
    if (t.length < 5) return;
    if (nn.includes(" " + t + " ")) {
      const m = mapa[t] || (mapa[t] = { titulo: p.titulo, prj: [], qtd: 0 });
      if (p.prj) m.prj.push(p.prj);
      m.qtd += p.qtd;
    }
  });
  return Object.values(mapa);
}
