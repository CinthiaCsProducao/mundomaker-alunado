/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/pedidoScript.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Pedido por SCRIPT: JSON ou tabela CSV/TSV colada, para uma escola ou várias.
 *
 * Nasceu como remendo direto no HTML (versão do Gemini, 17/12/2026). Aqui está
 * no código-fonte, com o motor de verdade por baixo, e sem os defeitos que a
 * revisão apontou:
 *
 * - O pedido vira `OrderItem[]` pela MESMA conta da tela (`montarItens`): uma
 *   linha por caixa de aluno, uma só de professor. Quem decide quais caixas o
 *   professor recebe é o motor, lendo o catálogo.
 * - Nome de projeto casa EXATO (sem acento/maiúscula). Nunca por aproximação:
 *   "Nossa" não vira "Nossa Água" calado — adivinhar projeto é pior que reprovar.
 * - Projeto pedido para série diferente da do catálogo é aceito (a casa faz
 *   isso: "Can you hear me?" do 3º no 1º), mas AVISA, com a série do catálogo.
 * - Série que não se lê com segurança, quantidade não inteira, linha curta,
 *   linha com quantidade e sem projeto: erro com o NÚMERO DA LINHA, nunca
 *   descarte calado.
 * - A coluna "Alunos" NÃO é kits: 32 alunos não são 32 kits. A coluna de kits
 *   se chama Base (ou Kits). `base = alunado ÷ 4` é conta de quem pede.
 */

import { OrderItem, Product } from '../types';
import { products as catalogoFixo } from '../data/products';
import { parseSchoolYear, avisoDeSerie } from './schoolYears';
import { cleanProjectName } from './packaging';

export interface ItemDoScript {
  projeto: string;
  serie: string;
  base: number;
  comp: number;
  prof: number;
  /** De onde veio (linha do CSV ou nº do item no JSON), para a mensagem de erro. */
  origem: string;
}

export interface PedidoDoScript {
  escola: string;
  linha: string;
  data: string;
  separarRemessas: boolean;
  itens: ItemDoScript[];
}

export const normalizar = (s: unknown): string =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function dataDeHoje(): string {
  const d = new Date();
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Série em branco ("sem série", "n/a", "-") = projeto sem série (suporte). */
export function limparSerieDoScript(raw: unknown): string {
  const t = String(raw ?? '').trim();
  return /^(sem\s*s[eé]rie|n\/?a|-|nenhuma?)$/i.test(t) ? '' : t;
}

function lerQuantidade(v: unknown, campo: string, onde: string): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v)) {
      throw new Error(`${onde}: "${campo}" = ${v} não é um inteiro >= 0.`);
    }
    return v;
  }
  const bruto = String(v).trim();
  if (!bruto) return 0;
  if (!/^\d+$/.test(bruto)) {
    throw new Error(`${onde}: "${campo}" = "${bruto}" não é um inteiro >= 0.`);
  }
  return Number(bruto);
}

function lerBooleano(v: unknown, onde: string): boolean {
  if (v === null || v === undefined || v === '') return false;
  if (typeof v === 'boolean') return v;
  const t = String(v).trim().toLowerCase();
  if (/^(false|0|n|nao|não|no)$/.test(t)) return false;
  if (/^(true|1|s|sim|yes)$/.test(t)) return true;
  throw new Error(`${onde}: "separarRemessas" = "${v}" não é sim/não.`);
}

function linhasDoCsv(texto: string, sep: string): Array<{ n: number; cols: string[] }> {
  const linhas: Array<{ n: number; cols: string[] }> = [];
  let cols: string[] = [], atual = '', aspas = false, n = 1, inicio = 1;
  const fecha = () => {
    cols.push(atual.trim());
    if (cols.some(Boolean)) linhas.push({ n: inicio, cols });
    cols = []; atual = ''; inicio = n + 1;
  };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i], prox = texto[i + 1];
    if (aspas) {
      if (ch === '"' && prox === '"') { atual += '"'; i++; }
      else if (ch === '"') aspas = false;
      else { if (ch === '\n') n++; atual += ch; }
    } else if (ch === '"' && atual === '') aspas = true;
    else if (ch === sep) { cols.push(atual.trim()); atual = ''; }
    else if (ch === '\r' && prox === '\n') { fecha(); i++; n++; }
    else if (ch === '\n' || ch === '\r') { fecha(); n++; }
    else atual += ch;
  }
  if (aspas) throw new Error('CSV inválido: há aspas abertas sem fechamento.');
  cols.push(atual.trim());
  if (cols.some(Boolean)) linhas.push({ n: inicio, cols });
  return linhas;
}

function normalizarPedidoJson(o: any, idx: number): PedidoDoScript {
  if (!o || typeof o !== 'object' || Array.isArray(o)) {
    throw new Error(`Pedido #${idx + 1} inválido: esperado um objeto.`);
  }
  const brutos = o.itens ?? o.items ?? o.projetos;
  if (!Array.isArray(brutos)) throw new Error(`Pedido #${idx + 1}: falta a lista "itens".`);
  const escola = String(o.escola ?? o.schoolName ?? o.school ?? '').trim();
  if (!escola) throw new Error(`Pedido #${idx + 1}: falta o nome da escola ("escola").`);
  const itens: ItemDoScript[] = [];
  brutos.forEach((it: any, i: number) => {
    const projeto = String(it?.projeto ?? it?.produto ?? it?.project ?? it?.name ?? '').trim();
    const onde = `${escola} / item #${i + 1}${projeto ? ` (${projeto})` : ''}`;
    const base = lerQuantidade(it?.base ?? it?.kits, 'base', onde);
    const comp = lerQuantidade(it?.comp ?? it?.complementar, 'comp', onde);
    const prof = lerQuantidade(it?.prof ?? it?.professor ?? it?.professores, 'prof', onde);
    if (!projeto) {
      if (base || comp || prof) throw new Error(`${onde}: tem quantidade e não tem projeto.`);
      return;
    }
    if (!base && !comp && !prof) return;
    itens.push({ projeto, serie: String(it?.serie ?? it?.ano ?? it?.year ?? '').trim(), base, comp, prof, origem: `item #${i + 1}` });
  });
  return {
    escola,
    linha: String(o.linha ?? o.line ?? 'Linha 1').trim(),
    data: String(o.data ?? o.date ?? dataDeHoje()).trim(),
    separarRemessas: lerBooleano(o.separarRemessas ?? o.separar, escola),
    itens
  };
}

/** JSON (um pedido ou uma lista) ou CSV/TSV (separador detectado no cabeçalho). */
export function lerScript(texto: string): PedidoDoScript[] {
  const txt = String(texto || '').replace(/^﻿/, '').trim();
  if (!txt) throw new Error('Cole um JSON ou uma tabela CSV/TSV no campo de script.');

  if (txt.startsWith('{') || txt.startsWith('[')) {
    let parsed: any;
    try { parsed = JSON.parse(txt); } catch (e: any) { throw new Error(`JSON inválido: ${e?.message || e}`); }
    return (Array.isArray(parsed) ? parsed : [parsed]).map((o, i) => normalizarPedidoJson(o, i));
  }

  const primeira = txt.split(/\r?\n/)[0] || '';
  const sep = primeira.includes('\t') ? '\t' : primeira.includes(';') ? ';' : ',';
  const linhas = linhasDoCsv(txt, sep);
  if (linhas.length < 2) throw new Error('CSV/TSV precisa de cabeçalho e pelo menos uma linha de dados.');

  const hdr = linhas[0].cols.map(normalizar);
  const usadas = new Set<number>();
  const col = (nomes: string[]): number => {
    const ix = hdr.findIndex((h, i) => !usadas.has(i) && nomes.includes(h));
    if (ix >= 0) usadas.add(ix);
    return ix;
  };
  const iEsc = col(['escola', 'school', 'unidade', 'colegio']);
  const iLin = col(['linha', 'line']);
  const iDat = col(['data', 'date', 'data expedicao']);
  const iSep = col(['separar', 'separar remessas', 'separarremessas', 'remessa', 'remessas']);
  const iProj = col(['projeto', 'produto', 'project', 'kit', 'material']);
  const iSer = col(['serie', 'ano', 'year', 'grade']);
  const iBase = col(['base', 'kits', 'qtd base', 'qtd kits', 'quantidade base', 'quantidade kits']);
  const iComp = col(['comp', 'complementar', 'qtd comp', 'qtd complementar', 'quantidade complementar']);
  const iProf = col(['prof', 'professor', 'professores', 'qtd prof', 'qtd professor', 'quantidade professor']);

  if (iProj < 0) throw new Error("Coluna 'Projeto' não encontrada no cabeçalho.");
  if (iBase < 0 && iComp < 0 && iProf < 0) {
    const temAlunos = hdr.some(h => /^(aluno|alunos|alunado|qtd alunos|alunado total)$/.test(h));
    throw new Error(temAlunos
      ? "Não há coluna de KITS. A coluna de alunos não é kits (32 alunos são 8 kits, não 32): " +
        "use uma coluna 'Base' com o número de kits."
      : "Nenhuma coluna de quantidade ('Base', 'Complementar' ou 'Professor') no cabeçalho.");
  }

  const porEscola = new Map<string, PedidoDoScript & { _temData: boolean; _temSep: boolean }>();
  for (let r = 1; r < linhas.length; r++) {
    const { n, cols } = linhas[r];
    if (cols.length > hdr.length) {
      throw new Error(`Linha ${n}: ${cols.length} colunas, mas o cabeçalho tem ${hdr.length}. Verifique separadores e aspas.`);
    }
    if (cols.length < hdr.length) {
      throw new Error(`Linha ${n}: só ${cols.length} colunas, o cabeçalho tem ${hdr.length}. Coluna faltando vira quantidade 0 sem aviso — complete a linha.`);
    }
    const escola = iEsc >= 0 ? cols[iEsc] : '';
    if (!escola) throw new Error(`Linha ${n}: escola em branco.`);
    const linha = (iLin >= 0 && cols[iLin]) || 'Linha 1';
    const temData = iDat >= 0 && !!cols[iDat];
    const data = temData ? cols[iDat] : dataDeHoje();
    const temSep = iSep >= 0 && cols[iSep] !== '';
    const sep = temSep ? lerBooleano(cols[iSep], `linha ${n}`) : false;
    const chave = `${normalizar(escola)}|||${normalizar(linha)}`;
    let ped = porEscola.get(chave);
    if (!ped) {
      ped = { escola, linha, data, separarRemessas: sep, itens: [], _temData: temData, _temSep: temSep };
      porEscola.set(chave, ped);
    } else {
      if (temData && ped._temData && ped.data !== data) throw new Error(`Linha ${n}: "${escola}" (${linha}) aparece com datas diferentes.`);
      if (temSep && ped._temSep && ped.separarRemessas !== sep) throw new Error(`Linha ${n}: "${escola}" (${linha}) aparece com valores diferentes em separarRemessas.`);
      if (temData && !ped._temData) { ped.data = data; ped._temData = true; }
      if (temSep && !ped._temSep) { ped.separarRemessas = sep; ped._temSep = true; }
    }
    const projeto = iProj >= 0 ? cols[iProj] : '';
    const onde = `Linha ${n} (${escola} / ${projeto || 'sem projeto'})`;
    const base = iBase >= 0 ? lerQuantidade(cols[iBase], 'Base', onde) : 0;
    const comp = iComp >= 0 ? lerQuantidade(cols[iComp], 'Complementar', onde) : 0;
    const prof = iProf >= 0 ? lerQuantidade(cols[iProf], 'Professor', onde) : 0;
    if (!projeto) {
      if (base || comp || prof) throw new Error(`${onde}: tem quantidade e não tem projeto.`);
      continue;
    }
    if (!base && !comp && !prof) continue;
    ped.itens.push({ projeto, serie: iSer >= 0 ? cols[iSer] : '', base, comp, prof, origem: `linha ${n}` });
  }
  return [...porEscola.values()].map(({ _temData, _temSep, ...resto }) => resto);
}

/* ------------------------------------------------------------------------ */
/*  Projeto do script -> grupos do catálogo                                  */
/* ------------------------------------------------------------------------ */

export interface GrupoDoCatalogo {
  /** Série do catálogo, como cadastrada ("5º Ano"). */
  serie: string;
  nome: string;
  base: Product[];
  comp: Product[];
}

/** Agrupa o catálogo por (série, projeto), com a Base e a Complementar juntas. */
export function agruparCatalogo(produtos: Product[]): GrupoDoCatalogo[] {
  const mapa = new Map<string, GrupoDoCatalogo>();
  for (const p of produtos) {
    // "Introdutório - Cola quente" é só "Cola quente" para quem pede (a tela também tira o prefixo).
    const nome = cleanProjectName(p.name).replace(/^Introdut[óo]rio\s*-\s*/i, '').trim();
    const chave = `${p.year}___${nome}`;
    let g = mapa.get(chave);
    if (!g) { g = { serie: p.year, nome, base: [], comp: [] }; mapa.set(chave, g); }
    (p.type === 'Complementar' ? g.comp : g.base).push(p);
  }
  mapa.forEach(g => {
    g.base.sort((a, b) => a.boxNumber.localeCompare(b.boxNumber));
    g.comp.sort((a, b) => a.boxNumber.localeCompare(b.boxNumber));
  });
  return [...mapa.values()];
}

const semSerie = (g: GrupoDoCatalogo) => g.base.some(p => p.semSerie);

function chaveDaSerie(raw: string): string | null {
  try { return parseSchoolYear(raw).key; } catch { return null; }
}

export interface ProjetoResolvido {
  grupo: GrupoDoCatalogo;
  /** Série de destino (rótulo canônico) — a do pedido, ou a do catálogo se o pedido não disse. */
  serieDestino: string;
  chaveDestino: string | null;
  avisos: string[];
}

/** Acha o projeto do catálogo. Exato ou erro; fora da série do catálogo, aceita e avisa. */
export function resolverProjeto(
  grupos: GrupoDoCatalogo[], projeto: string, serie: string
): { ok: ProjetoResolvido | null; erro: string | null } {
  const alvo = normalizar(projeto);
  if (!alvo) return { ok: null, erro: 'Nome do projeto vazio.' };
  const serieLimpa = limparSerieDoScript(serie);
  const fmt = (g: GrupoDoCatalogo) => `${g.nome} [${g.serie || 'sem série'}]`;

  const casaNome = (g: GrupoDoCatalogo) => {
    const nomes = [g.nome, ...g.base.map(p => p.nomeNoRomaneio || ''), ...g.base.map(p => p.name)];
    return nomes.some(n => n && normalizar(n) === alvo);
  };
  const doNome = grupos.filter(casaNome);
  if (doNome.length === 0) return { ok: null, erro: `Projeto não encontrado: "${projeto}"${serieLimpa ? ` (${serieLimpa})` : ''}. O nome tem de ser o do catálogo.` };

  const avisos: string[] = [];
  if (serieLimpa) {
    const duvida = avisoDeSerie(serieLimpa);
    if (duvida) return { ok: null, erro: `Série ambígua: ${duvida}.` };
  }
  const chavePedida = serieLimpa ? chaveDaSerie(serieLimpa) : null;
  // Nome de turma na coluna Série ("Inventores do Futuro", Lyceu): sem número e sem palavra
  // de série, e o projeto existe numa série só -> vale a do catálogo, com aviso. O que
  // parece série mal escrita ("terceiro ano") continua reprovando.
  const pareceSerie = /\d|\b(ano|anos|serie|ensino|medio|infantil|fundamental|ef|ei|em|primeir|segund|terceir|quart|quint|sext|setim|oitav|non)/
    .test(normalizar(serieLimpa)) || /primeir|segund|terceir|quart|quint|sext|setim|oitav/.test(normalizar(serieLimpa));
  if (serieLimpa && !chavePedida && !pareceSerie && doNome.length === 1) {
    const g = doNome[0];
    avisos.push(`"${serieLimpa}" não é série (nome de turma?): "${g.nome}" saiu na série do catálogo (${g.serie || 'sem série'}).`);
    return { ok: { grupo: g, serieDestino: g.serie, chaveDestino: chaveDaSerie(g.serie), avisos }, erro: null };
  }
  if (serieLimpa && !chavePedida) return { ok: null, erro: `Série não reconhecida: "${serieLimpa}" (${projeto}).` };

  // Projeto sem série (suporte): vale para qualquer série pedida.
  const semS = doNome.filter(semSerie);
  if (semS.length === 1 && doNome.length === 1) {
    return { ok: { grupo: semS[0], serieDestino: semS[0].serie, chaveDestino: chaveDaSerie(semS[0].serie), avisos }, erro: null };
  }

  if (!serieLimpa) {
    if (doNome.length === 1) {
      const g = doNome[0];
      return { ok: { grupo: g, serieDestino: g.serie, chaveDestino: chaveDaSerie(g.serie), avisos }, erro: null };
    }
    return { ok: null, erro: `"${projeto}" existe em mais de uma série (${doNome.map(fmt).join(', ')}). Informe a série.` };
  }

  const exatos = doNome.filter(g => chaveDaSerie(g.serie) === chavePedida);
  if (exatos.length >= 1) {
    const g = exatos[0];
    return { ok: { grupo: g, serieDestino: parseSchoolYear(serieLimpa).label, chaveDestino: chavePedida, avisos }, erro: null };
  }
  if (doNome.length === 1) {
    const g = doNome[0];
    avisos.push(`"${g.nome}" é do ${g.serie || 'catálogo'} e foi pedido para ${parseSchoolYear(serieLimpa).label}: confirme que a escola usa o projeto nessa série.`);
    return { ok: { grupo: g, serieDestino: parseSchoolYear(serieLimpa).label, chaveDestino: chavePedida, avisos }, erro: null };
  }
  return { ok: null, erro: `"${projeto}" não tem versão para ${serieLimpa} e existe em mais de uma série (${doNome.map(fmt).join(', ')}). Informe a série do catálogo.` };
}

export interface PedidoResolvido {
  itens: OrderItem[];
  /** Por item do script: onde a tela guarda as quantidades (para "Carregar no formulário"). */
  alvos: Array<{ baseId?: string; compId?: string; item: ItemDoScript; serieDestino: string; serieDoCatalogo: string }>;
  erros: string[];
  avisos: string[];
}

/** Mesma conta da tela (`montarItens`): aluno por caixa, professor numa linha só. */
export function resolverPedido(pedido: PedidoDoScript, produtos: Product[] = catalogoFixo): PedidoResolvido {
  const grupos = agruparCatalogo(produtos);
  const itens: OrderItem[] = [];
  const alvos: PedidoResolvido['alvos'] = [];
  const erros: string[] = [];
  const avisos: string[] = [];

  for (const it of pedido.itens) {
    const { ok, erro } = resolverProjeto(grupos, it.projeto, it.serie);
    if (!ok) { erros.push(`${it.origem}: ${erro}`); continue; }
    ok.avisos.forEach(a => avisos.push(`${it.origem}: ${a}`));
    const g = ok.grupo;
    const anoCat = g.serie;
    const carimbo = (p: Product): Pick<OrderItem, 'targetYearKey' | 'catalogYearKey'> => ({
      targetYearKey: ok.chaveDestino ?? undefined,
      catalogYearKey: chaveDaSerie(p.year) ?? undefined
    });
    // O produto leva a série de DESTINO no `year`, como a tela faz com `customYears`.
    const comAno = (p: Product, extra: Partial<Product> = {}): Product =>
      ({ ...p, ...extra, year: semSerie(g) ? p.year : ok.serieDestino });

    if (it.base > 0) {
      const caixas = g.base.filter(p => !p.professorOnly);
      if (caixas.length === 0) erros.push(`${it.origem}: "${g.nome}" pediu ${it.base} de Base, mas o catálogo não tem caixa de aluno.`);
      caixas.forEach(c => itens.push({ product: comAno(c), quantity: it.base, destination: 'Aluno', ...carimbo(c) }));
    }
    if (it.comp > 0) {
      if (g.comp.length === 0) erros.push(`${it.origem}: "${g.nome}" pediu ${it.comp} Complementar, mas o catálogo não tem complementar.`);
      g.comp.forEach(c => itens.push({ product: comAno(c), quantity: it.comp, destination: 'Aluno', ...carimbo(c) }));
    }
    if (it.prof > 0) {
      const rep = g.base.find(c => !c.professorOnly) || g.base[0];
      if (!rep) erros.push(`${it.origem}: "${g.nome}" pediu ${it.prof} de Professor, mas o catálogo não tem item base/professor.`);
      else itens.push({ product: comAno(rep, { ratio: '1x Professor' }), quantity: it.prof, destination: 'Professor', ...carimbo(rep) });
    }
    alvos.push({
      baseId: g.base[0]?.id, compId: g.comp[0]?.id, item: it,
      serieDestino: ok.serieDestino, serieDoCatalogo: anoCat
    });
  }
  return { itens, alvos, erros, avisos };
}

/** O exemplo do botão "Inserir exemplo". */
export const SCRIPT_DE_EXEMPLO = JSON.stringify([
  {
    escola: 'Colégio Exemplo 1', linha: 'Linha 1', separarRemessas: false,
    itens: [
      { projeto: 'Nosso Primeiro Atelie', serie: 'EI', base: 4, comp: 0, prof: 1 },
      { projeto: 'Nossa Água', serie: '5º Ano', base: 5, comp: 1, prof: 1 },
      { projeto: 'Suporte de cola quente', prof: 4 }
    ]
  },
  {
    escola: 'Colégio Exemplo 2', linha: 'Linha 1', separarRemessas: false,
    itens: [
      { projeto: 'Our first Atelier', serie: 'EI', base: 6, comp: 0, prof: 1 },
      { projeto: 'Sustainable me', serie: '5º Ano', base: 4, comp: 1, prof: 1 }
    ]
  }
], null, 2);
