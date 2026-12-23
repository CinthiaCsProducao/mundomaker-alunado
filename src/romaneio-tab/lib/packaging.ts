/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/packaging.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
import {
  OrderItem,
  Volume,
  PackedItem,
  Manifest,
  ProjectAssignment,
  PhysicalItem,
  SchoolYear,
  EXTERNAL_PACKAGES,
  ExternalPackageType
} from '../types';
import { products as catalogProducts } from '../data/products';
import { parseSchoolYear, compareSchoolYears, formatYearHeader, avisoDeSerie, rotuloDaSerie } from './schoolYears';
import { tipoCanonico, qntEmUnidades } from './formatoRomaneio';

export const CAPACIDADE_PONTOS = 36;
export const PONTOS_CAIXA_10CM = 5;
export const PONTOS_CAIXA_5CM = 3;
export const PONTOS_SACO = 5;
export const MAX_CAIXAS_10CM = 6;
export const MAX_CAIXAS_5CM = 12;
export const PESO_MAXIMO_KG = 18.000;
/** Teto da coletiva em unidades de 5 cm; com folga para a soma de maletas (1,2 cada). */
export const TETO_UNIDADES = 12;
const FOLGA_U = 1e-6;

/** Maleta = a embalagem é a própria coletiva (`maletasPorColetiva` no catálogo). */
export const maletasPorColetiva = (prod: any): number => Number(prod?.maletasPorColetiva) > 0 ? Number(prod.maletasPorColetiva) : 0;

/**
 * Exceções pedidas por escola, no arquivo do pedido — nunca o padrão.
 *
 * `professorJuntoComAluno` libera o professor a dividir coletiva com material de
 * aluno. É uma **quebra de regra rígida** (CLAUDE.md, "Material do professor
 * nunca divide volume com material de aluno"), e existe só porque em carga
 * pequena ela economiza volume de verdade: 9 bases de Cinema fecham em 3
 * coletivas e o professor sozinho viraria a 4ª. Com o flag, ele entra numa das
 * três e a carga sai em 3.
 *
 * Ligar o flag não silencia nada: a auditoria continua acusando a mistura, só
 * rebaixada de erro para aviso, para que a quebra fique escrita no romaneio.
 */
export interface OpcoesEmpacotamento {
  professorJuntoComAluno?: boolean;
  /**
   * Catálogo a usar no lugar do fixo. A tela deixa editar peso/embalagem e
   * cadastrar produto novo; sem isto o motor ignorava a edição e dizia
   * "PROJETO FORA DO CATÁLOGO" para o produto novo. Vale para a expansão e
   * para a auditoria (o manifesto guarda em `catalogoUsado`).
   */
  catalogo?: typeof catalogProducts;
}

export class ShipmentCoverageError extends Error {
  missingYears: string[];
  missingProjects: string[];
  quantityDifferences: Array<{ project: string; year: string; type: string; expected: number; packed: number }>;

  constructor(details: { missingYears: string[]; missingProjects: string[]; quantityDifferences: any[] }) {
    const yearsStr = details.missingYears.length ? `Anos ausentes: [${details.missingYears.join(', ')}]. ` : '';
    const projsStr = details.missingProjects.length ? `Projetos ausentes: [${details.missingProjects.join(', ')}]. ` : '';
    const diffsStr = details.quantityDifferences.length 
      ? `Divergências: ${details.quantityDifferences.map(d => `${d.project} (${d.year} ${d.type}): esp ${d.expected}, emb ${d.packed}`).join('; ')}`
      : '';
    super(`Erro de Cobertura de Romaneio: ${yearsStr}${projsStr}${diffsStr}`);
    this.name = 'ShipmentCoverageError';
    this.missingYears = details.missingYears;
    this.missingProjects = details.missingProjects;
    this.quantityDifferences = details.quantityDifferences;
  }
}

/**
 * O nome do PROJETO, sem a série, sem a caixa, sem "Complementar".
 *
 * Tem de aceitar as duas grafias de série que existem no sistema: a do catálogo
 * (`EI - `, `5º Ano - `) e a que o documento imprime, que vem de
 * `parseSchoolYear().label` (`Educação Infantil - `, `1º Ensino Médio - `).
 * Só conhecia a primeira, e bastava alguém passar por aqui um nome lido do
 * romaneio para "Educação Infantil - O Canto do Passarinho" virar um projeto
 * diferente de "O Canto do Passarinho" — duas chaves para a mesma coisa, uma
 * faltando e a outra sobrando na conferência.
 */
export function cleanProjectName(name: string): string {
  if (!name) return '';
  let clean = name
    .replace(/^(?:(?:L\d+\.\d+\)\s*)?|(?:L\-\d+\.\d+\)\s*)?)?(?:E\.?I\.?|Educa[çc][ãa]o Infantil|\d+[\º°ª]\s*(?:Ano|S[ée]rie|Ensino M[ée]dio|E\.?M\.?)|Ensino Infantil(?: I| II| III)?)\s*[-–]\s*/i, '')
    .replace(/\s\d\/\d$/, '')
    /*
      Sufixo de VARIANTE que o romaneio acrescenta: "— 38 com furo".

      É decoração de papel, não nome de projeto. Sem tirar, um nome lido de volta
      do documento vira um projeto diferente a cada variante — e a conferência
      acusa "Nossa Água" faltando e "Nossa Água — 38 com furo" sobrando.

      O travessão "—" é usado só para isto: nenhum nome do catálogo tem um.
    */
    .replace(/\s+—\s+\d+\s+.+$/, '')
    .replace(/\s*[-–]\s*Complementar$/i, '')
    .replace(/\s*-\s*Complementar$/i, '')
    .replace(/\s*\(Pacote c\/\s*\d+\)$/i, '')
    .replace(/\s*\(Material do Professor\)$/i, '')
    .replace(/^\(L\-?\d+\.\d+\)\s*/i, '')
    .trim();
  if (clean.includes("Porquinhos")) clean = "Os Três Porquinhos";
  if (clean.includes("maker piggies")) clean = "Three maker piggies";
  return clean;
}

/**
 * O nome do projeto como o PAPEL o escreve, para textos ao operador (avisos da
 * auditoria, conferência do CLI). Igual a `cleanProjectName`, exceto quando o
 * catálogo fixa o nome impresso (`nomeNoRomaneio`): o suporte é "Suporte de
 * Cola Quente" no romaneio e não pode aparecer de outro jeito no aviso.
 * Não serve de CHAVE de conferência — para isso continua `cleanProjectName`.
 */
export function nomeDoProjetoParaOperador(prod: { name: string; nomeNoRomaneio?: string }): string {
  return prod.nomeNoRomaneio || cleanProjectName(prod.name);
}

export function extractSequence(prod: any): string {
  if (prod?.boxNumber) {
    const m = String(prod.boxNumber).match(/(\d+\/\d+)/);
    if (m) return m[1];
  }
  if (prod?.name) {
    const nameMatch = String(prod.name).match(/(\d+\/\d+)/);
    if (nameMatch) return nameMatch[1];
  }
  return '1/1';
}

export function getItemHeightCm(prod: any): number {
  if (!prod) return 10;
  const pkg = prod.packagingType || '';
  if (pkg === 'Inspiramaker 10cm') return 10;
  if (pkg === 'Inspiramaker 5cm') return 5;
  if (pkg === 'Saco') return 0;
  // Envelope do Maker Lab Class (35 x 27 x 5 cm): tem 5 cm de altura mas a
  // pegada de uma caixa de 10 cm (35 x 27 contra ~26 x 38 — meio piso da
  // coletiva de 52 x 38). Deitado, ocupa uma camada inteira de 5 cm: cabem 6,
  // as mesmas 6 vagas de uma caixa de 10 cm. Conta como 10 cm de propósito —
  // em pé caberiam 10, mas envelope em pé amassa, então a conta é a deitada.
  if (pkg === 'Envelope') return 10;
  return 10;
}

export function getProductPoints(prod: any): number {
  if (!prod) return 0;
  if (maletasPorColetiva(prod)) return CAPACIDADE_PONTOS / maletasPorColetiva(prod);
  const pkg = prod.packagingType || '';
  if (pkg === 'Inspiramaker 10cm') return 5;
  if (pkg === 'Inspiramaker 5cm') return 3;
  if (pkg === 'Saco') return 5;
  if (pkg === 'Envelope') return 5; // mesma vaga de uma caixa de 10 cm (ver getItemHeightCm)

  // Havia aqui um `if` por nome de projeto (Comunicamão / Lend a Hand) que
  // retornava 5 — exatamente o mesmo que o retorno abaixo. Código morto: nunca
  // mudou resultado nenhum. Os `if` por nome que de fato pesam estão em
  // `ehSaco`, e esses saem quando o catálogo ganhar o campo próprio.
  return 5;
}

/**
 * O complementar que viaja em saco, e não em caixa rígida.
 *
 * Isto DEVERIA ser campo de catálogo — o CLAUDE.md é explícito: "dado de
 * catálogo nunca vira `if` no código". Vira aqui porque o catálogo ainda não
 * tem o campo, e enquanto não tiver, o reconhecimento por nome mora num lugar
 * só. Estava repetido em três pontos do arquivo, cada um com a sua cópia da
 * lista de nomes — se um projeto novo entrasse em saco, dava para acertar dois
 * e esquecer o terceiro sem quebrar nada visível.
 *
 * Quando o catálogo ganhar `packagingBehavior: 'SACO'` (ou equivalente), é
 * esta função que muda, e mais nada.
 */
export function ehSacoComplementar(prod: { name?: string; packagingType?: string; type?: string } | null | undefined): boolean {
  if (!prod) return false;
  if (prod.packagingType === 'Saco') return true;
  const nome = (prod.name || '').toLowerCase();
  return prod.type === 'Complementar'
    && (nome.includes('comunicamão') || nome.includes('lend a hand'));
}

export function isSpecialPackaging(packagingType: string): boolean {
  return ['Espaguete', 'Caixa Tubo', 'Tubo', 'Caixa Plástica'].includes(packagingType);
}

export function normalizeSchoolYear(p: string): string {
  try {
    const sy = parseSchoolYear(p);
    return sy.label;
  } catch {
    return p || '1º Ano';
  }
}

export function getCycleKey(yearStr: string): "EI" | "FI" | "FII" | "EM" {
  try {
    const sy = parseSchoolYear(yearStr);
    return sy.cycle;
  } catch {
    return "FI";
  }
}

export interface VolumeState {
  ocupacaoPontos: number;
  pesoTotal: number;
  quantidade10cm: number;
  quantidade5cm: number;
  quantidadeSaco: number;
  /** Unidades de 5 cm ocupadas só pelas maletas (cada uma 12 ÷ maletasPorColetiva). */
  unidadesMaleta: number;
}

/**
 * Peso de UMA unidade física da linha — a caixa inteira, com os kits que leva.
 *
 * `product.weight` é o peso de um kit. Enquanto toda caixa levava um kit só, os
 * dois números eram o mesmo e dava para usar `product.weight` à vontade. Com o
 * Cola quente indo 5 por caixa deixaram de ser: as passadas que simulavam
 * capacidade com `product.weight` achavam que cabia cinco vezes mais peso, e
 * fechavam volume de 20 kg dizendo que estava dentro dos 18.
 */
const pesoUnitario = (it: { product?: { weight?: number }; bundleSize?: number }): number =>
  Number(((it.product?.weight || 0) * (it.bundleSize || 1)).toFixed(3));

export function getVolumeState(vol: Volume): VolumeState {
  let ocupacaoPontos = 0;
  let pesoTotal = 0;
  let quantidade10cm = 0;
  let quantidade5cm = 0;
  let quantidadeSaco = 0;
  let unidadesMaleta = 0;

  vol.items.forEach(it => {
    const q = it.quantity;
    const prod = it.product;
    const heightCm = getItemHeightCm(prod);
    const isSaco = ehSacoComplementar(prod);

    ocupacaoPontos += getProductPoints(prod) * q;
    pesoTotal += (it.totalWeight || Number((q * (prod?.weight || 0)).toFixed(3)));

    if (maletasPorColetiva(prod)) {
      unidadesMaleta += q * (TETO_UNIDADES / maletasPorColetiva(prod));
    } else if (isSaco) {
      quantidadeSaco += q;
    } else if (heightCm === 10) {
      quantidade10cm += q;
    } else if (heightCm === 5) {
      quantidade5cm += q;
    }
  });

  return {
    ocupacaoPontos,
    pesoTotal: Number(pesoTotal.toFixed(3)),
    quantidade10cm,
    quantidade5cm,
    quantidadeSaco,
    unidadesMaleta
  };
}

export function canAddItemToVolumeState(
  volume: VolumeState,
  item: { weight: number; product: any }
): boolean {
  const prod = item.product;
  const heightCm = getItemHeightCm(prod);
  const isSaco = ehSacoComplementar(prod);

  const pts = getProductPoints(prod);
  const w = item.weight || prod?.weight || 0;

  const novaOcupacao = volume.ocupacaoPontos + pts;
  const novoPeso = Number((volume.pesoTotal + w).toFixed(3));

  const maleta = maletasPorColetiva(prod);
  const is10cm = heightCm === 10 && !isSaco && !maleta;
  const is5cm = heightCm === 5 && !isSaco && !maleta;

  const novasCaixas10cm = volume.quantidade10cm + (is10cm ? 1 : 0);
  const novasCaixas5cm = volume.quantidade5cm + (is5cm ? 1 : 0);
  const novosSacos = volume.quantidadeSaco + (isSaco ? 1 : 0);

  const total5cmUnits = (novasCaixas10cm * 2) + novasCaixas5cm + (novosSacos * 2)
    + volume.unidadesMaleta + (maleta ? TETO_UNIDADES / maleta : 0);

  if (total5cmUnits > TETO_UNIDADES + FOLGA_U) return false;
  if (novaOcupacao > CAPACIDADE_PONTOS + FOLGA_U) return false;
  if (novoPeso > PESO_MAXIMO_KG) return false;
  if (novasCaixas10cm > MAX_CAIXAS_10CM) return false;
  if (novasCaixas5cm > MAX_CAIXAS_5CM) return false;

  // Saquinho flexível exige ≥ 3 caixas rígidas no volume para proteção
  if (novosSacos > 0 && (novasCaixas10cm + novasCaixas5cm < 3)) {
    return false;
  }

  return true;
}

// ═════════════════════════════════════════════════════════════════════════════
//  EMPACOTAMENTO DAS COLETIVAS — desenho de dez/2026
//
//  Aluno em DUAS FASES, professor SEQUENCIAL, piso de 6 unidades nos dois.
//  Substitui as passadas antigas (fusão de volume inteiro, dissolução, equilíbrio
//  "6,6,6,1 -> 5,5,5,5", abrir espaço para o saco, juntar caixa única com o
//  professor), que misturavam séries sem noção de distância e esvaziavam de
//  propósito volumes puros que estavam cheios.
//
//  Tudo aqui trabalha com UNIDADES — uma caixa física cada — e decide só a
//  composição dos grupos. Quem confere capacidade é `cabe()`, com os mesmos
//  tetos de `canAddItemToVolumeState`: 12 unidades de 5 cm (10 cm = 2, 5 cm = 1,
//  saco = 2), 18 kg, e o saco com pelo menos 3 rígidas no mesmo volume.
// ═════════════════════════════════════════════════════════════════════════════

/** Unidades de 5 cm que UMA caixa física ocupa na coletiva: 10 cm = 2, 5 cm = 1, saco = 2. */
export function unidadesDaCaixa(prod: any): number {
  if (!prod) return 0;
  if (maletasPorColetiva(prod)) return TETO_UNIDADES / maletasPorColetiva(prod);
  if (ehSacoComplementar(prod)) return 2;
  const h = getItemHeightCm(prod);
  return h === 10 ? 2 : h === 5 ? 1 : 0;
}

/**
 * Item que não pertence a série nenhuma (campo `semSerie` do catálogo) — hoje o
 * Suporte de cola quente. Não entra na faixa do volume nem na ordem por série,
 * e no professor vai sempre na última linha da última coletiva.
 */
export function ehSemSerie(prod: { semSerie?: boolean } | null | undefined): boolean {
  return !!prod?.semSerie;
}

const rankDaSerie = (k?: string): number => {
  try { return parseSchoolYear(k || '').sortRank; } catch { return 999; }
};

/** 0 Introdutório, 1 Base, 2 Complementar — pelo campo do catálogo, nunca pelo nome. */
const categoriaDaLinha = (prod: any): number =>
  prod?.type === 'Complementar' ? 2 : prod?.introdutorio ? 0 : 1;

const numeroDaSequencia = (prod: any): number => {
  const n = parseInt(extractSequence(prod).split('/')[0] || '1', 10);
  return Number.isFinite(n) ? n : 1;
};

const comparar = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A ordem de uma caixa, a mesma para empacotar e para escrever a linha:
 * série crescente -> Introdutório, Base, Complementar -> projeto -> 1/3, 2/3, 3/3.
 * Item sem série vai depois de tudo.
 *
 * Só depende do que a caixa É, nunca da ordem em que o pedido foi digitado: o
 * CLI recebe na ordem do planejamento e o app na ordem alfabética da tela, e os
 * dois têm de sair com a mesma numeração.
 */
export function chaveDeOrdem(it: { product: any; targetYearKey?: string; bundleSize?: number; variante?: string }): string {
  const p = it.product || {};
  const semSerie = ehSemSerie(p);
  const rank = semSerie ? 999 : rankDaSerie(it.targetYearKey || p.year);
  return [
    semSerie ? 1 : 0,
    String(rank).padStart(3, '0'),
    categoriaDaLinha(p),
    cleanProjectName(p.name || '').toLowerCase(),
    String(numeroDaSequencia(p)).padStart(3, '0'),
    String(99 - (it.bundleSize || 1)).padStart(2, '0'),
    it.variante || '',
    p.id || ''
  ].join('|');
}

interface Unidade {
  item: PhysicalItem;
  chave: string;
  /** sortRank da série de destino; 999 para item sem série. */
  rank: number;
  u: number;
  kg: number;
  saco: boolean;
  semSerie: boolean;
}

function paraUnidade(item: PhysicalItem): Unidade {
  const semSerie = ehSemSerie(item.product);
  return {
    item,
    chave: chaveDeOrdem(item),
    rank: semSerie ? 999 : rankDaSerie(item.targetYearKey),
    u: unidadesDaCaixa(item.product),
    kg: item.unitWeightKg || 0,
    saco: ehSacoComplementar(item.product),
    semSerie
  };
}

const somaU = (g: Unidade[]): number => g.reduce((s, x) => s + x.u, 0);

/** Séries do grupo, em ordem. O item sem série não conta. */
const seriesDoGrupo = (g: Unidade[]): number[] =>
  [...new Set(g.filter(x => !x.semSerie).map(x => x.rank))].sort((a, b) => a - b);

/** O grupo cabe numa coletiva? Mesmos tetos de `canAddItemToVolumeState`. */
function cabe(g: Unidade[]): boolean {
  let u = 0, kg = 0, rigidas = 0, sacos = 0;
  for (const x of g) {
    u += x.u;
    kg += x.kg;
    if (x.saco) sacos++; else rigidas++;
  }
  if (u > TETO_UNIDADES + FOLGA_U) return false;
  if (Number(kg.toFixed(3)) > PESO_MAXIMO_KG) return false;
  if (sacos > 0 && rigidas < 3) return false;
  return true;
}

const porChave = (g: Unidade[]): Unidade[] => [...g].sort((a, b) => comparar(a.chave, b.chave));

const menorCusto = (a: number[], b: number[]): boolean => {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
};

/**
 * Ordem de enchimento de uma série: a ordem das caixas, com o SACO logo depois da
 * 3ª rígida. O saco só viaja com 3 rígidas em volta; deixado no fim da fila (ele
 * é complementar), caía sempre no volume de sobra e muitas vezes sozinho. Isto
 * decide só em que GRUPO ele entra — a linha continua depois da base no papel.
 */
function ordemDeEnchimento(us: Unidade[]): Unidade[] {
  const ord = porChave(us);
  const sacos = ord.filter(x => x.saco);
  if (sacos.length === 0) return ord;
  const rigidas = ord.filter(x => !x.saco);
  const k = Math.min(3, rigidas.length);
  return [...rigidas.slice(0, k), ...sacos, ...rigidas.slice(k)];
}

/**
 * FASE 1 do aluno: a série SOZINHA fecha os seus volumes puros cheios.
 *
 * Cheio é 12 unidades, ou SATURADO: ainda há caixa da série esperando e nenhuma
 * cabe (o peso cortou antes do espaço — Cinema fecha com 4 caixas, 8 unidades, e
 * essa folga não é defeito). O que não fecha é a SOBRA da série, que vai para a
 * fase 2. Uma série que fecha exata não deixa sobra nenhuma.
 *
 * Cada volume enche na ordem das caixas e, antes de fechar, completa a vaga com
 * a caixa mais leve da série que ainda couber: quando a 1/3 do Três Porquinhos
 * trava o volume por peso, uma 3/3 ainda entra no sexto lugar.
 */
function fecharPurosDaSerie(us: Unidade[], trocar = true): { puros: Unidade[][]; sobra: Unidade[] } {
  let pendentes = ordemDeEnchimento(us);
  const puros: Unidade[][] = [];
  while (pendentes.length > 0) {
    const vol: Unidade[] = [];
    const resto = [...pendentes];
    while (resto.length > 0 && cabe([...vol, resto[0]])) vol.push(resto.shift()!);
    for (;;) {
      let k = -1;
      for (let q = 0; q < resto.length; q++) {
        if (cabe([...vol, resto[q]]) && (k < 0 || resto[q].kg < resto[k].kg)) k = q;
      }
      if (k < 0) break;
      vol.push(resto.splice(k, 1)[0]);
    }
    /*
      TROCA para fechar cheio. A vaga que sobra pode ser de 1 unidade quando só
      há caixa de 10 cm esperando: no Albertino, o 1º ano fechava 7 Ateliês (5 cm)
      + 2 Rodopios (10 cm) = 11 u e abria outro volume, quando 6 + 3 = 12 u
      cabiam. Devolve uma caixa menor à fila e põe uma maior no lugar, enquanto
      isso enche mais o volume sem furar teto nenhum (`cabe` confere peso e saco).
    */
    for (;;) {
      const u = somaU(vol);
      if (u >= TETO_UNIDADES - FOLGA_U || !trocar) break;
      let troca: [number, number] | null = null;
      let melhorU = u;
      for (let a = vol.length - 1; a >= 0; a--) {
        for (let b = 0; b < resto.length; b++) {
          const nu = u - vol[a].u + resto[b].u;
          if (nu <= melhorU) continue;
          if (!cabe([...vol.slice(0, a), ...vol.slice(a + 1), resto[b]])) continue;
          melhorU = nu;
          troca = [a, b];
        }
      }
      if (!troca) break;
      const entra = resto.splice(troca[1], 1)[0];
      const sai = vol.splice(troca[0], 1, entra)[0];
      const reordenado = ordemDeEnchimento([...resto, sai]);
      resto.splice(0, resto.length, ...reordenado);
    }
    if (vol.length === 0) {
      // Caixa que não cabe sozinha numa coletiva: sai sozinha, e a auditoria fala.
      puros.push([resto.shift()!]);
      pendentes = resto;
      continue;
    }
    if (somaU(vol) >= TETO_UNIDADES - FOLGA_U || resto.length > 0) {
      puros.push(porChave(vol));
      pendentes = resto;
      continue;
    }
    return { puros, sobra: porChave(vol) };
  }
  return { puros, sobra: [] };
}

/**
 * FASE 2 do aluno: partição ótima das SOBRAS em grupos CONTÍGUOS, na ordem das
 * séries.
 *
 * Contíguo é o que garante as duas regras de mistura de uma vez: só se juntam
 * séries vizinhas (3º + 4º, 8º + 9º), e uma série só é pulada quando não deixou
 * sobra — fechou exata na fase 1 ou não está no pedido (5º + 7º com o 6º cheio).
 * O volume misto, por construção, fica na transição entre as duas séries.
 *
 * Programação dinâmica sobre o fluxo, O(n·12). Objetivo, nesta ordem: nenhuma
 * coletiva acima do teto; menos volumes; menos coletivas abaixo de 6 unidades;
 * menos mistos; menos séries por volume.
 */
function particionarSobras(fluxo: Unidade[]): Unidade[][] {
  const n = fluxo.length;
  if (n === 0) return [];
  const melhor: Array<{ custo: number[]; de: number } | null> = Array(n + 1).fill(null);
  melhor[0] = { custo: [0, 0, 0, 0, 0], de: -1 };
  for (let i = 1; i <= n; i++) {
    let u = 0;
    for (let j = i - 1; j >= 0; j--) {
      u += fluxo[j].u;
      if (u > TETO_UNIDADES + FOLGA_U && i - j > 1) break;
      if (!melhor[j]) continue;
      const seg = fluxo.slice(j, i);
      const ok = cabe(seg);
      if (!ok && i - j > 1) continue;     // só caixa SOZINHA pode furar o teto
      const nSeries = seriesDoGrupo(seg).length;
      const c = melhor[j]!.custo.slice();
      c[0] += ok ? 0 : 1;
      c[1] += 1;
      c[2] += somaU(seg) < 6 ? 1 : 0;
      c[3] += nSeries > 1 ? 1 : 0;
      c[4] += nSeries;
      if (!melhor[i] || menorCusto(c, melhor[i]!.custo)) melhor[i] = { custo: c, de: j };
    }
  }
  const grupos: Unidade[][] = [];
  for (let i = n; i > 0; i = melhor[i]!.de) grupos.unshift(fluxo.slice(melhor[i]!.de, i));
  return grupos;
}

/**
 * Elimina volume espalhando as caixas dele pelas folgas dos outros — mas só
 * onde o volume que recebe continua com no máximo DUAS séries vizinhas.
 *
 * É o que mantém o frete: o Cinemakers fecha por peso com 8 das 12 unidades, e
 * uma caixa leve da série vizinha entra em cada um desses volumes em vez de
 * abrir outro. A antiga dissolução fazia o mesmo sem trava nenhuma, e um único
 * volume do 8º virava quatro mistos 7º + 8º, mais 5º + 9º, 1º + 8º...
 *
 * Só desmancha se TODAS as caixas acharem lugar: esvaziar pela metade não
 * elimina volume e ainda espalha o projeto.
 */
function economizarVolumes(vols: Unidade[][], vizinhas: (a: number, b: number) => boolean): Unidade[][] {
  const janelaOk = (g: Unidade[]): boolean => {
    const rs = seriesDoGrupo(g);
    if (rs.length <= 1) return true;
    return rs.length === 2 && vizinhas(rs[0], rs[1]);
  };
  for (let mudou = true; mudou;) {
    mudou = false;
    const candidatos = vols.map((_, i) => i).sort((a, b) => somaU(vols[a]) - somaU(vols[b]) || a - b);
    for (const d of candidatos) {
      const alvos = vols.map(v => [...v]);
      const doador = alvos[d];
      alvos[d] = [];
      let ok = true;
      // Caixa mais pesada primeiro: a folga escassa costuma ser a de peso.
      for (const x of [...doador].sort((a, b) => b.kg - a.kg || comparar(a.chave, b.chave))) {
        let melhorAlvo = -1, melhorMesma = 2, melhorU = -1;
        for (let t = 0; t < alvos.length; t++) {
          if (t === d) continue;
          const novo = [...alvos[t], x];
          if (!cabe(novo) || !janelaOk(novo)) continue;
          // Mesma série primeiro; depois o mais cheio (fecha volume em vez de espalhar).
          const mesma = alvos[t].some(y => y.rank === x.rank) ? 0 : 1;
          const ut = somaU(alvos[t]);
          if (melhorAlvo < 0 || mesma < melhorMesma || (mesma === melhorMesma && ut > melhorU)) {
            melhorAlvo = t; melhorMesma = mesma; melhorU = ut;
          }
        }
        if (melhorAlvo < 0) { ok = false; break; }
        alvos[melhorAlvo].push(x);
      }
      if (ok) {
        vols = alvos.filter((_, i) => i !== d).map(porChave);
        mudou = true;
        break;
      }
    }
  }
  return vols;
}

/** O grupo só tem item sem série (o suporte) — ele não pode ter coletiva própria. */
const soSemSerie = (g: Unidade[]): boolean => g.length > 0 && g.every(x => x.semSerie);

/**
 * Regras de um grupo válido depois do piso: cabe; tem pelo menos `piso`
 * unidades; e, se a carga tem outros itens, não é só de suporte.
 */
type RegraDoPiso = { piso: number; exigeCompanhia: boolean };
const grupoValido = (g: Unidade[], r: RegraDoPiso): boolean =>
  cabe(g) && somaU(g) >= r.piso && !(r.exigeCompanhia && soSemSerie(g));

/**
 * Reparte um trecho contíguo em EXATAMENTE `m` grupos válidos. Preferência:
 * menos mistos, menos séries por volume e, no empate, os primeiros grupos mais
 * cheios (move o mínimo para a cauda). Devolve null se não houver jeito.
 */
function repartir(fluxo: Unidade[], m: number, regra: RegraDoPiso): Unidade[][] | null {
  type Sol = { custo: number[]; cortes: number[]; tamanhos: number[] };
  const memo = new Map<number, Sol | null>();
  const n = fluxo.length;
  const resolver = (pos: number, partes: number): Sol | null => {
    if (partes === 0) return pos === n ? { custo: [0, 0], cortes: [], tamanhos: [] } : null;
    const k = pos * 1000 + partes;
    if (memo.has(k)) return memo.get(k)!;
    let best: Sol | null = null;
    let u = 0;
    for (let fim = pos + 1; fim <= n - (partes - 1); fim++) {
      u += fluxo[fim - 1].u;
      if (u > TETO_UNIDADES + FOLGA_U) break;
      const seg = fluxo.slice(pos, fim);
      if (!grupoValido(seg, regra)) continue;
      const resto = resolver(fim, partes - 1);
      if (!resto) continue;
      const ns = seriesDoGrupo(seg).length;
      const cand: Sol = {
        custo: [resto.custo[0] + (ns > 1 ? 1 : 0), resto.custo[1] + ns],
        cortes: [u, ...resto.cortes],
        tamanhos: [fim - pos, ...resto.tamanhos]
      };
      if (!best || menorCusto(cand.custo, best.custo)
        || (cand.custo.every((c, i) => c === best!.custo[i]) && menorCusto(cand.cortes.map(x => -x), best.cortes.map(x => -x)))) {
        best = cand;
      }
    }
    memo.set(k, best);
    return best;
  };
  const sol = resolver(0, m);
  if (!sol) return null;
  const grupos: Unidade[][] = [];
  let pos = 0;
  for (const tam of sol.tamanhos) { grupos.push(fluxo.slice(pos, pos + tam)); pos += tam; }
  return grupos;
}

/**
 * PISO: toda coletiva com 6 a 12 unidades. Coletiva vazia demais amassa.
 *
 * Para cada coletiva abaixo de 6 (ou só com o suporte), na ordem do documento:
 *   1. funde com a anterior ou a seguinte, se couber (elimina um volume);
 *   2. senão reparte com as vizinhas, em trechos CONTÍGUOS — a ordem das séries
 *      e das caixas não muda, só onde cada volume começa. Tenta 2 volumes, depois
 *      3, e assim por diante: 9 caixas de Cinema (4 por volume, teto de peso)
 *      saem 3 + 3 + 3, que puxar só do penúltimo (4 + 3 + 2) não resolve.
 *
 * Exceção única: o destino inteiro tem menos de 6 unidades (professor da ESC
 * Olaria II, 5) — aí não existe arranjo que cumpra, e ele sai numa coletiva só.
 */
function aplicarPiso(vols: Unidade[][]): Unidade[][] {
  const total = vols.reduce((s, g) => s + somaU(g), 0);
  const regra: RegraDoPiso = {
    piso: total >= 6 ? 6 : 0,
    exigeCompanhia: vols.some(g => g.some(x => !x.semSerie))
  };
  vols = vols.map(g => [...g]);
  const semSaida = new Set<Unidade[]>();
  for (let guarda = 0; guarda < 500; guarda++) {
    const i = vols.findIndex(g => cabe(g) && !grupoValido(g, regra) && !semSaida.has(g));
    if (i < 0) break;
    if (i > 0 && cabe([...vols[i - 1], ...vols[i]])) {
      vols.splice(i - 1, 2, [...vols[i - 1], ...vols[i]]);
      continue;
    }
    if (i < vols.length - 1 && cabe([...vols[i], ...vols[i + 1]])) {
      vols.splice(i, 2, [...vols[i], ...vols[i + 1]]);
      continue;
    }
    let resolvido = false;
    for (let m = 2; m <= vols.length && !resolvido; m++) {
      for (let ini = i - m + 1; ini <= i && !resolvido; ini++) {
        if (ini < 0 || ini + m > vols.length) continue;
        const trecho = vols.slice(ini, ini + m);
        if (trecho.some(g => !cabe(g))) continue;
        const novos = repartir(trecho.flat(), m, regra);
        if (novos) { vols.splice(ini, m, ...novos); resolvido = true; }
      }
    }
    if (!resolvido) semSaida.add(vols[i]);
  }
  return vols;
}

/**
 * Três volumes seguidos que cabem em DOIS, reorganizando as caixas entre eles.
 *
 * Último recurso do aluno, depois da economia por vizinhança. A economia só
 * move caixa para uma folga que já existe; às vezes a folga só aparece trocando
 * caixas de lugar. Caso guardado em teste: 5 Rodopios (1º), 3 Locomotiva (4º) e
 * 4 Cinema (5º), 24 unidades. Em ordem não fecha em 2 — o Cinema com as duas
 * Locomotivas que sobram passa de 18 kg —, mas dividindo o peso, sim:
 * [4 Rodopios + 1 Locomotiva + 1 Cinema] e [1 Rodopios + 2 Locomotivas + 3 Cinema].
 *
 * Só séries em sequência no volume (`podeJuntar`): nunca pula uma série que
 * deixou sobra, e no máximo três. Cada volume é conferido inteiro por `cabe` e
 * pelo piso de 6 unidades.
 */
function reempacotarTrios(vols: Unidade[][], podeJuntar: (series: number[]) => boolean): Unidade[][] {
  for (let mudou = true; mudou;) {
    mudou = false;
    for (let i = 0; i + 3 <= vols.length; i++) {
      const todas = vols.slice(i, i + 3).flat();
      const kg = todas.reduce((s, x) => s + x.kg, 0);
      if (somaU(todas) > 24 || kg > 2 * PESO_MAXIMO_KG) continue;
      const dois = dividirEmDois(todas, podeJuntar);
      if (dois) {
        vols.splice(i, 3, ...dois);
        mudou = true;
        break;
      }
    }
  }
  return vols;
}

/** Busca exata (por tipo de caixa) de uma divisão em dois volumes válidos. */
function dividirEmDois(unidades: Unidade[], podeJuntar: (series: number[]) => boolean): Unidade[][] | null {
  const tipos = new Map<string, Unidade[]>();
  for (const x of porChave(unidades)) {
    if (!tipos.has(x.chave)) tipos.set(x.chave, []);
    tipos.get(x.chave)!.push(x);
  }
  const lista = [...tipos.values()];
  const valido = (g: Unidade[]) =>
    g.length > 0 && cabe(g) && somaU(g) >= 6 && podeJuntar(seriesDoGrupo(g));

  let melhor: { a: Unidade[]; b: Unidade[]; custo: number[] } | null = null;
  let passos = 0;
  const escolha: number[] = [];
  const buscar = (t: number, uA: number, kgA: number, uB: number, kgB: number): void => {
    if (++passos > 200000) return;
    if (uA > TETO_UNIDADES + FOLGA_U || uB > TETO_UNIDADES + FOLGA_U || kgA > PESO_MAXIMO_KG + 1e-9 || kgB > PESO_MAXIMO_KG + 1e-9) return;
    if (t === lista.length) {
      const a: Unidade[] = [], b: Unidade[] = [];
      lista.forEach((grupo, k) => { a.push(...grupo.slice(0, escolha[k])); b.push(...grupo.slice(escolha[k])); });
      if (!valido(a) || !valido(b)) return;
      const sa = seriesDoGrupo(a).length, sb = seriesDoGrupo(b).length;
      const custo = [(sa > 1 ? 1 : 0) + (sb > 1 ? 1 : 0), sa + sb, -somaU(a)];
      if (!melhor || menorCusto(custo, melhor.custo)) melhor = { a, b, custo };
      return;
    }
    const grupo = lista[t];
    for (let c = grupo.length; c >= 0; c--) {
      escolha[t] = c;
      const u1 = grupo[0].u, k1 = grupo[0].kg;
      buscar(t + 1, uA + c * u1, kgA + c * k1, uB + (grupo.length - c) * u1, kgB + (grupo.length - c) * k1);
    }
  };
  buscar(0, 0, 0, 0, 0);
  if (!melhor) return null;
  const m = melhor as { a: Unidade[]; b: Unidade[] };
  return [porChave(m.a), porChave(m.b)];
}

/** Ordem dos volumes de aluno: menor série, puro antes de misto, faixa, caixa. */
function compararGruposDeAluno(a: Unidade[], b: Unidade[]): number {
  const sa = seriesDoGrupo(a), sb = seriesDoGrupo(b);
  const ma = sa.length ? sa[0] : 999, mb = sb.length ? sb[0] : 999;
  if (ma !== mb) return ma - mb;
  if (sa.length !== sb.length) return sa.length - sb.length;
  for (let k = 0; k < sa.length; k++) if (sa[k] !== sb[k]) return sa[k] - sb[k];
  const c = comparar(porChave(a)[0]?.chave || '', porChave(b)[0]?.chave || '');
  if (c !== 0) return c;
  return somaU(b) - somaU(a);
}

/**
 * As coletivas do ALUNO: fase 1 (puros cheios, série a série, EI -> EM), fase 2
 * (sobras contíguas), economia com trava de vizinhança, trios que cabem em dois
 * e, por último, o piso.
 */
function empacotarColetivasDeAluno(itens: PhysicalItem[]): Unidade[][] {
  /*
    A TROCA da fase 1 (ver `fecharPurosDaSerie`) fecha o puro cheio, mas é
    míope: no Agostiniano Mendel ela gasta na EI as Ilhas Mágicas que, sobrando,
    completavam as coletivas do Três Porquinhos travadas pelo peso — e a carga
    ganhava 1 volume. Volume a mais é frete a mais, então as duas montagens são
    feitas e vence a de MENOS volumes; empatando, a da troca (puros cheios).
  */
  const comTroca = empacotarColetivasDeAlunoCom(itens, true);
  const semTroca = empacotarColetivasDeAlunoCom(itens, false);
  return semTroca.length < comTroca.length ? semTroca : comTroca;
}

function empacotarColetivasDeAlunoCom(itens: PhysicalItem[], trocar: boolean): Unidade[][] {
  const unidades = itens.map(paraUnidade);
  const porSerie = new Map<number, Unidade[]>();
  for (const x of unidades) {
    if (!porSerie.has(x.rank)) porSerie.set(x.rank, []);
    porSerie.get(x.rank)!.push(x);
  }
  const series = [...porSerie.keys()].sort((a, b) => a - b);

  const puros: Unidade[][] = [];
  const fluxo: Unidade[] = [];
  const comSobra = new Set<number>();
  for (const s of series) {
    const { puros: p, sobra } = fecharPurosDaSerie(porSerie.get(s)!, trocar);
    puros.push(...p);
    if (sobra.length) { comSobra.add(s); fluxo.push(...sobra); }
  }

  // Vizinhas = nenhuma série do pedido ENTRE as duas deixou sobra.
  const vizinhas = (a: number, b: number): boolean =>
    !series.some(s => s > a && s < b && comSobra.has(s));

  // Até 3 séries em sequência, sem pular série que deixou sobra.
  const emSequencia = (rs: number[]): boolean =>
    rs.length <= 3 && rs.every((r, k) => k === 0 || vizinhas(rs[k - 1], r));

  let vols = [...puros, ...particionarSobras(fluxo)];
  vols = economizarVolumes(vols, vizinhas);
  vols = vols.map(porChave).sort(compararGruposDeAluno);
  vols = reempacotarTrios(vols, emSequencia);
  vols = vols.map(porChave).sort(compararGruposDeAluno);
  return aplicarPiso(vols);
}

/**
 * As coletivas do PROFESSOR: um fluxo só, em série estritamente crescente
 * (Introdutório -> Base -> Complementar dentro da série), abrindo coletiva nova
 * só quando a próxima caixa estoura 12 unidades ou 18 kg. O item sem série
 * (suporte) entra no FIM do fluxo, e por isso cai na última linha da última
 * coletiva. Depois, o piso — que só mexe entre coletivas vizinhas e nunca
 * reordena o fluxo.
 */
function empacotarColetivasDeProfessor(itens: PhysicalItem[]): Unidade[][] {
  const fluxo = porChave(itens.map(paraUnidade));   // semSerie já sai por último pela chave
  const encher = (seq: Unidade[]): Unidade[][] => {
    const vols: Unidade[][] = [];
    let atual: Unidade[] = [];
    for (const x of seq) {
      if (atual.length > 0 && !cabe([...atual, x])) { vols.push(atual); atual = []; }
      atual.push(x);
    }
    if (atual.length) vols.push(atual);
    return vols;
  };

  /*
    Encher em ordem estrita às vezes desperdiça volume por causa da caixa de 5 cm
    (1 unidade) que deixa a conta ímpar. Arqui, professor: 48 unidades em ordem
    davam 11 + 11 + 12 + 14 -> 5 coletivas; levando o Cola quente (2º, Intro)
    para depois do Casarão (2º, Base) fecha 12 + 12 + 12 + 12 -> 4. Por isso,
    DENTRO de cada série, testa-se a ordem dos tipos de caixa (a série continua
    crescente de volume a volume; o suporte, sem série, segue no fim). Ganha a
    montagem com menos coletivas; empatando, a ordem canônica. Nas linhas de cada
    volume a ordem volta a ser a canônica (`volumeDeColetiva` reordena).
  */
  const blocos: Unidade[][][] = [];   // série -> tipos de caixa (cada tipo, suas unidades)
  for (const x of fluxo) {
    const serie = blocos[blocos.length - 1];
    const tipo = serie?.[serie.length - 1];
    if (serie && serie[0][0].rank === x.rank && !x.semSerie && !serie[0][0].semSerie) {
      if (tipo[0].chave === x.chave) tipo.push(x); else serie.push([x]);
    } else if (serie && x.semSerie && serie[0][0].semSerie) {
      if (tipo[0].chave === x.chave) tipo.push(x); else serie.push([x]);
    } else blocos.push([[x]]);
  }
  const permutacoes = <T,>(a: T[]): T[][] => a.length <= 1 ? [a]
    : a.flatMap((v, i) => permutacoes([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [v, ...r]));
  const ordem = blocos.map(s => s.map((_, i) => i));
  const sequencia = () => blocos.flatMap((s, k) => ordem[k].flatMap(i => s[i]));
  let melhor = encher(sequencia());
  for (let mudou = true, voltas = 0; mudou && voltas < 5; voltas++) {
    mudou = false;
    blocos.forEach((s, k) => {
      if (s.length < 2 || s.length > 5 || s[0][0].semSerie) return;
      const atual = ordem[k];
      for (const p of permutacoes(s.map((_, i) => i))) {
        ordem[k] = p;
        const tentativa = encher(sequencia());
        if (tentativa.length < melhor.length) { melhor = tentativa; mudou = true; return; }
      }
      ordem[k] = atual;
    });
  }
  return aplicarPiso(melhor);
}

function volumeDeColetiva(grupo: Unidade[], categoria: 'Aluno' | 'Professor'): Volume {
  const vol: Volume = {
    volumeNumber: 0,
    type: EXTERNAL_PACKAGES.COLLECTIVE.label,
    dimensions: EXTERNAL_PACKAGES.COLLECTIVE.dimensions,
    items: [],
    totalWeight: 0,
    year: '',
    category: categoria,
    targetYearKeys: []
  };
  for (const x of porChave(grupo)) addItemToVolume(vol, x.item);
  const comSerie = grupo.filter(x => !x.semSerie);
  vol.targetYearKeys = [...new Set((comSerie.length ? comSerie : grupo).map(x => x.item.targetYearKey))];
  vol.year = buildYearHeading(vol);
  return vol;
}


/**
 * Expand ProjectAssignments into individual physical items.
 * Ensures ALL physical items inherit `targetYearKey` for sectioning/packing while conserving catalog product name!
 */
/**
 * Quantas unidades de espaguete acompanham CADA kit.
 *
 * São duas, não uma. Estava em aberto no CLAUDE.md desde o início ("consta que
 * a regra seja 2 por base — confirmar antes de mexer") e foi confirmado: 1 base
 * é um pacote com 2, 2 bases um pacote com 4, e assim por diante.
 *
 * Muda peso em toda expedição que leva Nossa Água ou Sustainable me — os dois
 * únicos projetos com espaguete no catálogo.
 */
export const UNIDADES_ESPAGUETE_POR_KIT = 2;

const repeticoesPorKit = (prod: { packagingType?: string }): number =>
  prod?.packagingType === 'Espaguete' ? UNIDADES_ESPAGUETE_POR_KIT : 1;

/**
 * Como as bases de um projeto se dividem em CAIXAS FÍSICAS.
 *
 * Devolve quantas bases vão em cada caixa. Sem `basesPorCaixa` no catálogo a
 * regra é a de sempre — 1 base, 1 caixa — e a função devolve `null` para quem
 * chama seguir pelo caminho antigo.
 *
 * O Cola quente e o Circuito Elétrico levam 5 kits por caixa de 5 cm. A SOBRA
 * tem regra própria, confirmada pela casa:
 *
 *   10 bases -> [5, 5]        exato
 *   12 bases -> [5, 5, 2]     sobrando 2 ou mais, abre caixa nova
 *   91 bases -> [5 ×17, 6]    sobrando 1, ela entra numa caixa que fica com 6
 *    6 bases -> [6]           mesma regra, com uma caixa só
 *    3 bases -> [3]           menos que a capacidade, uma caixa incompleta
 *
 * A soma SEMPRE bate com o pedido: nada é arredondado para cima, porque expedir
 * base a mais é EXCEDENTE na auditoria, não cortesia.
 */
export function caixasDoKit(
  prod: { basesPorCaixa?: number; sobraAbreCaixa?: boolean } | undefined,
  quantidade: number
): number[] | null {
  const cap = prod?.basesPorCaixa;
  if (!cap || cap < 2) return null;
  if (quantidade <= 0) return [];
  if (quantidade <= cap) return [quantidade];

  const cheias = Math.floor(quantidade / cap);
  const resto = quantidade % cap;
  if (resto === 0) return Array(cheias).fill(cap);
  // `sobraAbreCaixa` (catálogo): a caixa não comporta cap + 1 — o suporte de
  // cola quente vai no máximo 4 por caixa, então 5 suportes são [4, 1].
  if (resto === 1 && !prod?.sobraAbreCaixa) return [...Array(cheias - 1).fill(cap), cap + 1];
  return [...Array(cheias).fill(cap), resto];
}

/**
 * Os produtos do catálogo que um nome de projeto do pedido designa.
 *
 * Casa pelo nome limpo; se a grafia exata não existir, sem diferenciar
 * maiúsculas ("Suporte de cola quente" no pedido, "Suporte de Cola Quente" na
 * casa). Nada além disso: "A Ilha Mágica" NÃO vira "Ilha Mágica" — adivinhar
 * projeto é pior que reprovar.
 */
export function produtosDoProjeto(
  projectId: string,
  allProducts: typeof catalogProducts = catalogProducts
): typeof catalogProducts {
  const pedidoLimpo = cleanProjectName(projectId);
  let achados = allProducts.filter(p => cleanProjectName(p.name) === pedidoLimpo);
  if (achados.length === 0) {
    const minusculo = pedidoLimpo.toLowerCase();
    achados = allProducts.filter(p => cleanProjectName(p.name).toLowerCase() === minusculo);
  }
  return achados;
}

/**
 * O que o pedido pede e o catálogo não tem como atender — e por isso a
 * expansão deixaria cair EM SILÊNCIO.
 *
 * A conferência da auditoria compara o romaneio com os itens ESPERADOS, e os
 * esperados saem da mesma expansão: projeto que não casa com o catálogo não
 * gera esperado nenhum, então não falta nada e a carga sai APROVADA com o
 * projeto inteiro a menos. Foi o que aconteceu com "A Ilha Mágica" (o catálogo
 * diz "Ilha Mágica") e "All Aboard" ("All aboard!"): 80,9 kg e 21,7 kg sumindo
 * sem erro nenhum. Por isso a conferência também olha o PEDIDO, não só os
 * esperados.
 */
export function pedidosSemCatalogo(
  assignments: ProjectAssignment[],
  allProducts: typeof catalogProducts = catalogProducts
): { erros: string[]; avisos: string[] } {
  const erros: string[] = [];
  const avisos: string[] = [];
  for (const a of assignments) {
    const pedidos = [
      ['Base', a.baseQuantity], ['Complementar', a.complementQuantity], ['Professor', a.teacherQuantity]
    ] as const;
    if (!pedidos.some(([, q]) => (q || 0) > 0)) continue;
    const prods = produtosDoProjeto(a.projectId, allProducts);
    if (prods.length === 0) {
      erros.push(
        `PROJETO FORA DO CATÁLOGO: "${a.projectId}" (${a.targetYearKey}) foi pedido e não existe no ` +
        `catálogo — nada dele foi expedido. Corrija o nome do projeto no pedido.`
      );
      continue;
    }
    // Maleta complementar (Class/EM): 1 por grupo, sempre necessária. Base pedida
    // com complementar 0 sai "Caixa 1/2" sem a 2/2 — pergunte à escola os grupos.
    if ((a.baseQuantity || 0) > 0 && !(a.complementQuantity > 0) && prods.some(p => p.volumeIsolado && !p.professorOnly)) {
      avisos.push(
        `COMPLEMENTAR NÃO PEDIDA: "${cleanProjectName(prods[0].name)}" (${rotuloDaSerie(a.targetYearKey)}) tem maleta complementar ` +
        `(Caixa 2/2, 1 por grupo de 6) e o pedido veio com 0 — o romaneio sai só com a Caixa 1/2. Confirme os grupos com a escola.`
      );
    }
    for (const [tipo, q] of pedidos) {
      if (!q || q <= 0) continue;
      const temProduto = tipo === 'Base'
        ? prods.some(p => p.type === 'Base' && !p.professorOnly)
        : tipo === 'Complementar'
          ? prods.some(p => p.type === 'Complementar' && !p.professorOnly)
          : prods.some(p => p.professorOnly === true || p.ratio === '1x Professor' || (p.type === 'Base' && !p.professorOnly));
      // O projeto existe e foi expedido; só a parte pedida não existe no
      // catálogo (complementar do Teatro Robótico, do Bichinhos de jardim). É
      // AVISO, não reprovação: a carga está completa, o pedido é que pede algo
      // que não há — pergunta para a escola, não erro de empacotamento.
      if (!temProduto) {
        avisos.push(
          `SEM PRODUTO NO CATÁLOGO: "${cleanProjectName(prods[0].name)}" (${a.targetYearKey}) pede ${q} ` +
          `${tipo === 'Professor' ? 'de professor' : tipo.toLowerCase()} e o catálogo não tem esse item — nada foi expedido.`
        );
      }
    }
  }
  return { erros, avisos };
}

export function expandAssignmentsToPhysicalItems(
  assignments: ProjectAssignment[],
  allProducts: typeof catalogProducts = catalogProducts
): PhysicalItem[] {
  const physicalItems: PhysicalItem[] = [];

  assignments.forEach((assignment) => {
    const { id: assignmentId, projectId, catalogYearKey, targetYearKey, baseQuantity, complementQuantity, teacherQuantity } = assignment;
    const targetSy = parseSchoolYear(targetYearKey);
    const catalogSy = parseSchoolYear(catalogYearKey);

    /*
      O nome do pedido casa com o do catálogo SEM diferenciar maiúsculas quando a
      grafia exata não existe: o pedido gravado diz "Suporte de cola quente" e o
      catálogo "Suporte de Cola Quente". O projeto passa a ser chamado pelo nome
      DO CATÁLOGO, que é o que a linha impressa carrega — senão a conferência
      teria duas chaves para a mesma caixa, uma faltando e a outra sobrando.
    */
    const matchingProds = produtosDoProjeto(projectId, allProducts);
    const cleanProjTarget = matchingProds.length > 0 ? cleanProjectName(matchingProds[0].name) : cleanProjectName(projectId);

    /*
      Quantas UNIDADES FÍSICAS uma quantidade pedida vira, e quanto cada uma pesa.

      Três casos, e é aqui que os três se encontram:
      - normal      -> 1 pedido = 1 caixa de `weight` kg
      - espaguete   -> 1 base = 2 unidades (`repeticoesPorKit`)
      - `basesPorCaixa` -> N bases numa caixa só, que pesa N × `weight`

      O peso tem de sair daqui junto com a contagem. Se a caixa com 5 fosse
      emitida com o peso de uma base, a carga inteira sairia cinco vezes mais
      leve e nada acusaria — o romaneio se acha coerente consigo mesmo.
    */
    const unidadesDe = (prod: typeof matchingProds[number]) => (quantidade: number) => {
      const caixas = caixasDoKit(prod, quantidade);
      if (caixas) {
        return caixas.map(bases => ({
          bundleSize: bases,
          peso: Number((bases * (prod.weight || 0)).toFixed(3)),
          variante: undefined as string | undefined
        }));
      }

      /*
        VARIANTES: cada base leva uma unidade de cada tipo, com o seu peso.

        No espaguete do Nossa Água são um com furo (0,220 kg) e um sem furo
        (0,288 kg). Antes era um produto só de 0,254 kg emitido duas vezes — a
        média exata dos dois, então o peso da carga sempre bateu; o que faltava
        era o romaneio dizer o que ia dentro do saco.

        Quem tem variantes NÃO usa `repeticoesPorKit`: a repetição por base é o
        número de variantes, senão sairia o dobro.
      */
      const variantes = (prod as any).variantes as Array<{ rotulo: string; peso: number }> | undefined;
      if (variantes && variantes.length > 0) {
        const out: Array<{ bundleSize: undefined; peso: number; variante: string }> = [];
        for (let q = 0; q < quantidade; q++)
          for (const v of variantes) out.push({ bundleSize: undefined, peso: v.peso, variante: v.rotulo });
        return out;
      }

      const n = quantidade * repeticoesPorKit(prod);
      return Array.from({ length: n }, () => ({
        bundleSize: undefined, peso: prod.weight || 0, variante: undefined as string | undefined
      }));
    };

    // 1. Expand Base student boxes
    if (baseQuantity > 0) {
      const studentBaseProds = matchingProds.filter(p => p.type === 'Base' && !p.professorOnly);
      studentBaseProds.forEach(prod => {
        const seq = extractSequence(prod);
        unidadesDe(prod)(baseQuantity).forEach((u, q) => {
          physicalItems.push({
            id: `phys-${assignmentId}-base-${prod.id}-${q}`,
            assignmentId,
            projectId: cleanProjTarget,
            catalogYearKey: catalogSy.key,
            targetYearKey: targetSy.key,
            destination: 'Aluno',
            type: 'Base',
            sequence: seq,
            packagingType: prod.packagingType,
            unitWeightKg: u.peso,
            bundleSize: u.bundleSize,
            variante: u.variante,
            relation: prod.ratio || '4 alunos',
            product: {
              ...prod, // Keeps original catalog product.name (e.g., "6º Ano - Através da lente")
              year: targetSy.label
            }
          });
        });
      });
    }

    // 2. Expand Complementar student boxes
    if (complementQuantity > 0) {
      const studentCompProds = matchingProds.filter(p => p.type === 'Complementar' && !p.professorOnly);
      studentCompProds.forEach(prod => {
        const seq = extractSequence(prod);
        unidadesDe(prod)(complementQuantity).forEach((u, q) => {
          physicalItems.push({
            id: `phys-${assignmentId}-comp-${prod.id}-${q}`,
            assignmentId,
            projectId: cleanProjTarget,
            catalogYearKey: catalogSy.key,
            targetYearKey: targetSy.key,
            destination: 'Aluno',
            type: 'Complementar',
            sequence: seq,
            packagingType: prod.packagingType,
            unitWeightKg: u.peso,
            bundleSize: u.bundleSize,
            variante: u.variante,
            relation: prod.ratio || '4 alunos',
            product: {
              ...prod,
              year: targetSy.label
            }
          });
        });
      });
    }

    // 3. Expand Teacher items
    if (teacherQuantity > 0) {
      const explicitTeacherProds = matchingProds.filter(p => p.professorOnly === true || p.ratio === '1x Professor');
      const teacherProdsToUse = explicitTeacherProds.length > 0
        ? explicitTeacherProds
        : matchingProds.filter(p => p.type === 'Base' && !p.professorOnly);

      teacherProdsToUse.forEach(prod => {
        const seq = extractSequence(prod);
        // O Maker Lab Class chama o professor de Mediador (`professorChamadoDe`,
        // dado do catálogo); o resto continua "1x Professor".
        const relacaoDoProfessor = prod.relacaoFixa || `1x ${prod.professorChamadoDe || 'Professor'}`;
        unidadesDe(prod)(teacherQuantity).forEach((u, q) => {
          physicalItems.push({
            id: `phys-${assignmentId}-prof-${prod.id}-${q}`,
            assignmentId,
            projectId: cleanProjTarget,
            catalogYearKey: catalogSy.key,
            targetYearKey: targetSy.key,
            destination: 'Professor',
            type: prod.type,
            sequence: seq,
            packagingType: prod.packagingType,
            unitWeightKg: u.peso,
            bundleSize: u.bundleSize,
            variante: u.variante,
            relation: relacaoDoProfessor,
            product: {
              ...prod,
              ratio: relacaoDoProfessor,
              year: targetSy.label
            }
          });
        });
      });
    }
  });

  return physicalItems;
}

/**
 * @param problemas recebe as inconsistências encontradas, para virarem erro de
 *   auditoria. Não é `throw` de propósito: `App.tsx` chama isto direto no
 *   handler do botão, sem `try`, e uma exceção ali apaga a tela inteira. Erro
 *   de auditoria o operador lê; tela branca ele não.
 */
export function convertOrderItemsToAssignments(
  orderItems: OrderItem[],
  problemas?: string[]
): ProjectAssignment[] {
  const map: Record<string, {
    assignmentId: string;
    cleanProj: string;
    catalogYearKey: string;
    targetYearKey: string;
    baseSeqMap: Record<string, number>;
    compSeqMap: Record<string, number>;
    teacherSeqMap: Record<string, number>;
  }> = {};

  orderItems.forEach((item, idx) => {
    const cleanProj = cleanProjectName(item.product.name);
    let targetSy: SchoolYear;
    const serieBruta = item.targetYearKey || item.product.year;
    try {
      targetSy = parseSchoolYear(serieBruta);
    } catch {
      // Antes caía em "1º Ano" calado: volume com cabeçalho e série errados e
      // auditoria aprovando. Agora o pedido inteiro reprova, com o texto na mão.
      problemas?.push(`SÉRIE NÃO RECONHECIDA: "${serieBruta}" em ${cleanProj} — o projeto foi tratado como 1º Ano. Corrija a série.`);
      targetSy = parseSchoolYear('1º Ano');
    }
    const duvida = avisoDeSerie(serieBruta);
    if (duvida) problemas?.push(`SÉRIE AMBÍGUA: ${duvida} (${cleanProj}).`);

    let catalogSy: SchoolYear;
    try {
      catalogSy = parseSchoolYear(item.catalogYearKey || item.product.year);
    } catch {
      catalogSy = targetSy;
    }

    const key = `${cleanProj}__${targetSy.key}`;

    if (!map[key]) {
      map[key] = {
        assignmentId: `assign-${idx}`,
        cleanProj,
        catalogYearKey: catalogSy.key,
        targetYearKey: targetSy.key,
        baseSeqMap: {},
        compSeqMap: {},
        teacherSeqMap: {}
      };
    }

    const entry = map[key];
    const seq = extractSequence(item.product);
    const qty = item.quantity || 0;

    if (item.destination === 'Professor') {
      entry.teacherSeqMap[seq] = (entry.teacherSeqMap[seq] || 0) + qty;
    } else if (item.product.type === 'Complementar') {
      entry.compSeqMap[seq] = (entry.compSeqMap[seq] || 0) + qty;
    } else {
      entry.baseSeqMap[seq] = (entry.baseSeqMap[seq] || 0) + qty;
    }
  });

  /*
    Cada caixa de um projeto tem de vir na mesma quantidade: 1/3, 2/3 e 3/3
    são partes de UM kit, e pedir 10 de uma e 12 de outra não é um pedido
    válido, é um erro de digitação. Antes disto o `Math.max` escolhia 12 e
    seguia calado — o romaneio saía com 12 kits e ninguém ficava sabendo.
  */
  const quantidadeUnica = (
    seqMap: Record<string, number>,
    entry: { cleanProj: string; targetYearKey: string },
    rotulo: string
  ): number => {
    const valores = Object.values(seqMap);
    if (valores.length === 0) return 0;
    const distintos = Array.from(new Set(valores));
    if (distintos.length > 1 && problemas) {
      const detalhe = Object.entries(seqMap).map(([s, q]) => `${s}=${q}`).join(', ');
      problemas.push(
        `QUANTIDADE INCONSISTENTE: ${entry.cleanProj} (${entry.targetYearKey}, ${rotulo}) ` +
        `pede quantidades diferentes por caixa (${detalhe}). As caixas de um projeto ` +
        `são partes do mesmo kit e têm de vir na mesma quantidade.`
      );
    }
    return Math.max(...valores);
  };

  return Object.values(map).map(entry => {
    const baseQuantity = quantidadeUnica(entry.baseSeqMap, entry, 'Base');
    const complementQuantity = quantidadeUnica(entry.compSeqMap, entry, 'Complementar');
    const teacherQuantity = quantidadeUnica(entry.teacherSeqMap, entry, 'Professor');

    return {
      id: entry.assignmentId,
      projectId: entry.cleanProj,
      catalogYearKey: entry.catalogYearKey,
      targetYearKey: entry.targetYearKey,
      baseQuantity,
      complementQuantity,
      teacherQuantity
    };
  });
}

function addItemToVolume(vol: Volume, item: PhysicalItem | { product: any; quantity: number; destination?: 'Aluno' | 'Professor'; targetYearKey?: string; catalogYearKey?: string; assignmentId?: string }) {
  const prod = 'product' in item ? item.product : item;
  const qty = 'quantity' in item ? item.quantity : 1;
  const dest = ('destination' in item && item.destination) ? item.destination : (prod.destination || vol.category);
  const unitW = prod.weight || 0;

  /*
    A SÉRIE DE DESTINO faz parte da identidade da linha.

    Antes a busca era só por produto + destino, e duas remessas do MESMO produto
    para séries diferentes viravam uma linha só, com a série da primeira. No
    Brasil Canadá Santana, "Our first Atelier" vai para o Infantil e para o 1º
    ano: os dois kits de professor caíram no mesmo volume, viraram "Infantil,
    quantidade 2", e o 1º ano ficou sem nada no papel.

    A quantidade total saía certa — a escola recebia os dois. Quem mentia era o
    documento, e era a auditoria que pegava, não o motor.
  */
  const alvo = 'targetYearKey' in item ? item.targetYearKey : undefined;

  /*
    O TAMANHO DO PACOTE também faz parte da identidade da linha.

    Um volume pode levar duas caixas de 5 kits e uma de 6 (a regra da sobra do
    Cola quente). Somadas numa linha só, a quantidade viraria 3 e o "(caixa com
    N)" teria de escolher um N — o documento diria 3 caixas de 5, ou 3 de 6, e
    nos dois casos mentiria sobre o conteúdo. Separadas, saem "2 (caixa com 5)"
    e "1 (caixa com 6)", que é o que está dentro.

    O peso segue o pacote: quem tem `bundleSize` pesa `bundleSize × weight`,
    porque `weight` no catálogo é o peso de UMA base.
  */
  const pacote = ('bundleSize' in item ? item.bundleSize : undefined) as number | undefined;
  const pesoDaUnidade = unitW * (pacote || 1);

  /*
    UMA LINHA POR CAIXA quando a QNT conta unidades (`qntEmUnidades`: o suporte).

    Três caixas de 4 suportes somadas viravam "QNT 12, Caixa 1/1" — e quem lê o
    papel entende UMA caixa com 12, que não cabe (o máximo é 4 por caixa; a casa
    repetiu isso várias vezes). Cada caixa física é uma linha: QNT 4, 0,616 kg.
  */
  const umaPorCaixa = qntEmUnidades(prod);
  const existing = umaPorCaixa ? undefined : vol.items.find(i =>
    i.product.id === prod.id
    && (i.destination || vol.category) === dest
    && i.targetYearKey === alvo
    && i.bundleSize === pacote);
  if (existing) {
    existing.quantity += qty;
    existing.totalWeight = Number((existing.quantity * pesoDaUnidade).toFixed(3));
  } else {
    const linhas = umaPorCaixa ? qty : 1;
    const qtdPorLinha = umaPorCaixa ? 1 : qty;
    for (let n = 0; n < linhas; n++) vol.items.push({
      product: prod,
      quantity: qtdPorLinha,
      bundleSize: pacote,
      totalWeight: Number((qtdPorLinha * pesoDaUnidade).toFixed(3)),
      destination: dest,
      targetYearKey: 'targetYearKey' in item ? item.targetYearKey : undefined,
      catalogYearKey: 'catalogYearKey' in item ? item.catalogYearKey : undefined,
      assignmentId: 'assignmentId' in item ? item.assignmentId : undefined
    });
  }
  vol.totalWeight = Number((vol.totalWeight + qty * pesoDaUnidade).toFixed(3));
}

/**
 * A ordem das linhas dentro do volume: aluno antes de professor; depois a
 * `chaveDeOrdem` — série crescente, Introdutório -> Base -> Complementar (pelo
 * campo `introdutorio` do catálogo, não pelo nome: "Ancient Civilization" não
 * passa na frente de "Hot Glue" só porque A < H), projeto, 1/3 -> 2/3 -> 3/3.
 * Item sem série (suporte) na última linha.
 */
export function sortVolumeItems(items: PackedItem[]): void {
  items.sort((a, b) => {
    const destA = a.destination || 'Aluno';
    const destB = b.destination || 'Aluno';
    if (destA !== destB) return destA === 'Aluno' ? -1 : 1;
    return comparar(chaveDeOrdem(a), chaveDeOrdem(b));
  });
}

/**
 * Ordena e numera os volumes. Só depende do CONTEÚDO de cada volume — a mesma
 * carga sai com a mesma numeração pelo app e pelo CLI, digitada em qualquer
 * ordem, e reordenar de novo um romaneio já ordenado não muda nada.
 *
 * ALUNO, série a série (pela menor série do volume):
 *   coletivas puras da série -> tubo, plástica, espaguete da série -> mistos que
 *   começam nela. Dentro do mesmo tipo, na ordem das caixas (1/3 antes de 2/3) e,
 *   entre volumes iguais, o mais cheio primeiro.
 *
 * PROFESSOR: todas as coletivas primeiro, na ordem do fluxo (série crescente), e
 * só então as embalagens exclusivas, também por série. Caso real do Parthenon:
 * o tubo saía no volume 1 e a coletiva no 2, porque o tubo era "puro de 6º" e a
 * coletiva um "misto" que começava no 6º — a casa corrigiu à mão. O suporte não
 * tem série e não conta em nada disto.
 */
function ordenarENumerar(volumes: Volume[]): void {
  const COLETIVA = EXTERNAL_PACKAGES.COLLECTIVE.label;
  const prioridadeTipo = (tipo: string) => {
    if (tipo === COLETIVA) return 0;
    if (tipo === EXTERNAL_PACKAGES.TUBE.countFilter || tipo === EXTERNAL_PACKAGES.TUBE.label || tipo === 'Tubo') return 1;
    if (tipo === EXTERNAL_PACKAGES.PLASTIC_BOX.countFilter || tipo === EXTERNAL_PACKAGES.PLASTIC_BOX.label) return 2;
    if (tipo === EXTERNAL_PACKAGES.SPAGHETTI.label || tipo === 'Espaguete') return 3;
    return 4;
  };

  type Info = { series: number[]; chave: string; u: number; conteudo: string; tipo: number };
  const info = new Map<Volume, Info>();
  for (const v of volumes) {
    const comSerie = v.items.filter(i => !ehSemSerie(i.product));
    const series = [...new Set(comSerie.map(i => rankDaSerie(i.targetYearKey || i.product?.year)))].sort((a, b) => a - b);
    if (series.length === 0) series.push(rankDaSerie(v.year));
    const chaves = v.items.map(i => chaveDeOrdem(i)).sort(comparar);
    info.set(v, {
      series,
      chave: chaves[0] || '',
      u: v.items.reduce((s, i) => s + unidadesDaCaixa(i.product) * i.quantity, 0),
      conteudo: v.items.map(i => `${i.product?.id}|${i.quantity}|${i.bundleSize ?? 1}|${i.variante ?? ''}`).sort().join(','),
      tipo: prioridadeTipo(v.type)
    });
  }

  volumes.sort((a, b) => {
    if (a.category !== b.category) return a.category === 'Aluno' ? -1 : 1;
    const A = info.get(a)!, B = info.get(b)!;

    if (a.category === 'Professor') {
      // Coletivas antes de qualquer embalagem exclusiva.
      const ca = A.tipo === 0 ? 0 : 1, cb = B.tipo === 0 ? 0 : 1;
      if (ca !== cb) return ca - cb;
      if (A.series[0] !== B.series[0]) return A.series[0] - B.series[0];
      // No fluxo, o volume que termina numa série menor vem antes.
      const ua = A.series[A.series.length - 1], ub = B.series[B.series.length - 1];
      if (ua !== ub) return ua - ub;
      if (A.tipo !== B.tipo) return A.tipo - B.tipo;
    } else {
      if (A.series[0] !== B.series[0]) return A.series[0] - B.series[0];
      // Coletiva antes de tubo, plástica e espaguete da série — TODAS as
      // coletivas que abrem com ela, puras E mistas. Só com as puras, a série
      // que não tem coletiva pura (Passos Firmes: o 2º só vai na 2º+6º) abria
      // o romaneio pelo espaguete, numerado antes da coletiva com as bases dela.
      const ca = A.tipo === 0 ? 0 : 1, cb = B.tipo === 0 ? 0 : 1;
      if (ca !== cb) return ca - cb;
      // Puro antes de misto: o misto fecha o bloco da série menor.
      if (A.series.length !== B.series.length) return A.series.length - B.series.length;
      // Mistos da mesma série andam juntos (1º+2º antes de 1º+3º).
      for (let k = 0; k < A.series.length; k++) {
        if (A.series[k] !== B.series[k]) return A.series[k] - B.series[k];
      }
      // Coletiva antes de tubo, plástica e espaguete da mesma série.
      if (A.tipo !== B.tipo) return A.tipo - B.tipo;
    }

    const c = comparar(A.chave, B.chave);
    if (c !== 0) return c;
    if (A.u !== B.u) return B.u - A.u;
    return comparar(A.conteudo, B.conteudo);
  });

  renumerarVolumes(volumes);
}

/**
 * Reescreve `1/N` … `N/N` na ordem em que os volumes estão.
 *
 * A auditoria exige que o número bata com a posição (`idx + 1`) e que o total
 * do cabeçalho bata com a contagem. Quem edita o romaneio na tela mexe nisso
 * sem querer: adicionar volume criava `"6"` cru, sem `/N`, e excluir deixava
 * buraco (`1/5, 2/5, 3/5, 5/5`). Nos dois casos o romaneio se reprovava
 * sozinho, por um defeito de numeração e não de carga.
 *
 * Chamar SEMPRE depois de adicionar, excluir ou reordenar volume.
 */
export function renumerarVolumes(volumes: Volume[]): Volume[] {
  const total = volumes.length;
  volumes.forEach((v, i) => { v.volumeNumber = `${i + 1}/${total}`; });
  return volumes;
}

/**
 * A faixa do volume: as séries que ele carrega. O item sem série (suporte) não
 * entra — senão a última coletiva do professor virava "2º Ano e 8º Ano" por
 * causa do ano que o cadastro do suporte é obrigado a ter. Só se o volume tiver
 * APENAS itens sem série a faixa usa o ano deles.
 */
export function buildYearHeading(volume: Volume): string {
  const comSerie = volume.items.filter(it => !ehSemSerie(it.product));
  const years = Array.from(new Set(
    (comSerie.length ? comSerie : volume.items).map(it => {
      if (it.targetYearKey) {
        return parseSchoolYear(it.targetYearKey).label;
      }
      return it.product?.year;
    }).filter(Boolean) as string[]
  ));
  if (years.length === 0) return volume.year || 'Geral';
  return formatYearHeader(years);
}

/** Volume de embalagem exclusiva (tubo, caixa plástica): uma caixa, um volume. */
function volumeExclusivo(item: PhysicalItem, categoria: 'Aluno' | 'Professor'): Volume {
  let boxType: string = item.packagingType;
  let boxDim = EXTERNAL_PACKAGES.COLLECTIVE.dimensions;
  if (boxType === 'Caixa Tubo' || boxType === 'Tubo') {
    boxType = EXTERNAL_PACKAGES.TUBE.countFilter;
    boxDim = EXTERNAL_PACKAGES.TUBE.dimensions;
  } else if (boxType === 'Caixa Plástica') {
    boxType = EXTERNAL_PACKAGES.PLASTIC_BOX.countFilter;
    boxDim = EXTERNAL_PACKAGES.PLASTIC_BOX.dimensions;
  }
  return {
    volumeNumber: 0,
    type: boxType,
    dimensions: boxDim,
    items: [{
      product: item.product,
      quantity: 1,
      totalWeight: item.unitWeightKg,
      destination: categoria,
      targetYearKey: item.targetYearKey,
      catalogYearKey: item.catalogYearKey,
      assignmentId: item.assignmentId
    }],
    totalWeight: item.unitWeightKg,
    year: parseSchoolYear(item.targetYearKey).label,
    category: categoria,
    targetYearKeys: [item.targetYearKey]
  };
}

/**
 * Medidas da embalagem do espaguete — decisão da casa, 16/12/2026.
 *
 * Os espaguetes viajam EM PÉ: a altura é a de um espaguete (160 cm, o padrão do
 * Brasil) mais 4 de folga e não muda. A base é uma GRADE quase quadrada, 6 cm
 * (o diâmetro) por espaguete mais 4 de folga em cada lado — cresce com a
 * quantidade: 20 espaguetes são 5 x 4 = 34 x 28 x 164 cm; 6 são 22 x 16 x 164.
 * Diâmetro e comprimento são suposições até a casa medir o espaguete real.
 */
export const ESPAGUETE_DIAMETRO_CM = 6;
export const ESPAGUETE_COMPRIMENTO_CM = 160;
export const ESPAGUETE_FOLGA_CM = 4;

export function dimensaoDaEmbalagemDeEspaguete(totalDeEspaguetes: number): string {
  const n = Math.max(1, Math.round(totalDeEspaguetes));
  const lado = Math.ceil(Math.sqrt(n));
  const outro = Math.ceil(n / lado);
  const cm = (k: number) => k * ESPAGUETE_DIAMETRO_CM + ESPAGUETE_FOLGA_CM;
  return `${cm(lado)} x ${cm(outro)} x ${ESPAGUETE_COMPRIMENTO_CM + ESPAGUETE_FOLGA_CM} cm`;
}

/** Quantos espaguetes há num volume de espaguete (soma dos itens, aluno + professor). */
export function totalDeEspaguetesDoVolume(v: Volume): number {
  return v.items.reduce((s, i) => s + (i.bundleSize ?? 1) * (i.quantity || 1), 0);
}

/**
 * Espaguete: UMA embalagem por projeto e série, com o material do aluno E o do
 * professor juntos (decisão da casa, 16/12/2026 — o espaguete é leve e
 * volumoso, e duas embalagens de uma série só encareciam o frete). É a exceção
 * à regra "professor não divide volume com aluno".
 *
 * O volume continua guardando os itens por DESTINO e por VARIANTE (com furo /
 * sem furo), cada um com o seu peso: é isso que a auditoria confere. Quem
 * escreve o papel (`.xlsx` e tela) junta tudo numa linha só, QNT 1.
 * Sem aluno, o volume é do professor, e vice-versa. `dividirPorDestino` separa
 * de novo quando as duas remessas saem em dias diferentes.
 */
function volumesDeEspaguete(itens: PhysicalItem[]): Volume[] {
  const sacos = new Map<string, PhysicalItem[]>();
  itens.forEach(item => {
    const chave = `${item.projectId}__${item.targetYearKey}`;
    if (!sacos.has(chave)) sacos.set(chave, []);
    sacos.get(chave)!.push(item);
  });

  const volumes: Volume[] = [];
  for (const lote of sacos.values()) {
    const ref = lote.find(u => u.destination === 'Aluno') ?? lote[0];
    // Peso da embalagem = soma dos pesos unitários do catálogo. Nada de constante.
    const pesoDoSaco = Number(lote.reduce((acc, u) => acc + (u.unitWeightKg || 0), 0).toFixed(3));
    const nomeLimpo = ref.product.name
      .replace(/\s*\(?(?:Pacote|Embalagem)\s*(?:c\/|com)?\s*\d+\)?$/i, '')
      .trim();

    const porDestinoEVariante = new Map<string, PhysicalItem[]>();
    for (const u of lote) {
      const k = `${u.destination}__${u.variante || ''}`;
      if (!porDestinoEVariante.has(k)) porDestinoEVariante.set(k, []);
      porDestinoEVariante.get(k)!.push(u);
    }
    // Aluno antes de professor, e dentro de cada um a ordem do catálogo.
    const grupos = [...porDestinoEVariante.values()]
      .sort((x, y) => (x[0].destination === y[0].destination ? 0 : x[0].destination === 'Aluno' ? -1 : 1));

    volumes.push({
      volumeNumber: 0,
      type: EXTERNAL_PACKAGES.SPAGHETTI.label,
      dimensions: dimensaoDaEmbalagemDeEspaguete(lote.length),
      items: grupos.map(unidades => ({
        product: { ...ref.product, name: nomeLimpo },
        quantity: 1,
        bundleSize: unidades.length,
        variante: unidades[0].variante || undefined,
        totalWeight: Number(unidades.reduce((a, u) => a + (u.unitWeightKg || 0), 0).toFixed(3)),
        destination: unidades[0].destination,
        targetYearKey: ref.targetYearKey,
        catalogYearKey: ref.catalogYearKey,
        assignmentId: unidades[0].assignmentId
      })),
      totalWeight: pesoDoSaco,
      year: parseSchoolYear(ref.targetYearKey).label,
      category: ref.destination,
      targetYearKeys: [ref.targetYearKey]
    });
  }
  return volumes;
}

/**
 * Empacota a carga. Determinístico: só depende do que foi pedido, nunca da ordem.
 *
 * - Aluno: coletivas em duas fases (ver `empacotarColetivasDeAluno`); cada tubo e
 *   cada caixa plástica num volume; o espaguete de um projeto num saco.
 * - Professor: coletivas num fluxo só, em série crescente, suporte no fim (ver
 *   `empacotarColetivasDeProfessor`); depois as embalagens exclusivas.
 * - Professor e aluno nunca dividem volume, salvo `professorJuntoComAluno`.
 */
export function packPhysicalItems(
  physicalItems: PhysicalItem[],
  opcoes: OpcoesEmpacotamento = {}
): Volume[] {
  const ehEspaguete = (i: PhysicalItem) => i.packagingType === 'Espaguete';
  const ehExclusivo = (i: PhysicalItem) => !ehEspaguete(i) && isSpecialPackaging(i.packagingType);
  // Maleta complementar: coletiva só dela, empacotada à parte (mesmas regras de teto e piso).
  const ehIsolado = (i: PhysicalItem) => !!i.product?.volumeIsolado;
  const ehComum = (i: PhysicalItem) => !ehEspaguete(i) && !isSpecialPackaging(i.packagingType) && !ehIsolado(i);

  const doAluno = physicalItems.filter(i => i.destination === 'Aluno');
  const doProfessor = physicalItems.filter(i => i.destination === 'Professor');

  const volumes: Volume[] = [];

  // 1. Aluno
  for (const grupo of empacotarColetivasDeAluno(doAluno.filter(ehComum))) {
    volumes.push(volumeDeColetiva(grupo, 'Aluno'));
  }
  for (const grupo of empacotarColetivasDeAluno(doAluno.filter(ehIsolado))) {
    volumes.push(volumeDeColetiva(grupo, 'Aluno'));
  }
  doAluno.filter(ehExclusivo).forEach(item => volumes.push(volumeExclusivo(item, 'Aluno')));

  // 2. Professor
  let comunsDoProfessor = doProfessor.filter(ehComum);

  // Exceção pedida no arquivo do pedido: o professor pode pegar carona numa
  // coletiva de aluno que já esteja aberta. Só encaixa em volume existente,
  // nunca abre volume novo — o resultado nunca é pior que o padrão.
  if (opcoes.professorJuntoComAluno && comunsDoProfessor.length > 0) {
    const emCarona = new Set<PhysicalItem>();
    for (const item of comunsDoProfessor) {
      const candidatos = volumes
        .filter(v => v.category === 'Aluno' && v.type === EXTERNAL_PACKAGES.COLLECTIVE.label)
        .filter(v => canAddItemToVolumeState(
          getVolumeState(v), { weight: item.unitWeightKg, product: item.product }
        ))
        .sort((a, b) => {
          // Mesma série primeiro: mantém o bloco do romaneio coerente.
          const aMesma = a.targetYearKeys?.includes(item.targetYearKey) ? 0 : 1;
          const bMesma = b.targetYearKeys?.includes(item.targetYearKey) ? 0 : 1;
          if (aMesma !== bMesma) return aMesma - bMesma;
          // Depois o mais vazio, para não concentrar carga num volume só.
          return getVolumeState(a).ocupacaoPontos - getVolumeState(b).ocupacaoPontos;
        });
      if (candidatos.length > 0) {
        addItemToVolume(candidatos[0], item);
        // A marca diz "este volume mistura de propósito"; sem ela a mistura
        // seria indistinguível de um erro do motor.
        candidatos[0].professorJunto = true;
        emCarona.add(item);
      }
    }
    comunsDoProfessor = comunsDoProfessor.filter(i => !emCarona.has(i));
  }

  for (const grupo of empacotarColetivasDeProfessor(comunsDoProfessor)) {
    volumes.push(volumeDeColetiva(grupo, 'Professor'));
  }
  for (const grupo of empacotarColetivasDeProfessor(doProfessor.filter(ehIsolado))) {
    volumes.push(volumeDeColetiva(grupo, 'Professor'));
  }
  doProfessor.filter(ehExclusivo).forEach(item => volumes.push(volumeExclusivo(item, 'Professor')));

  // 3. Espaguete, dos dois destinos
  volumes.push(...volumesDeEspaguete(physicalItems.filter(ehEspaguete)));

  volumes.forEach(v => {
    sortVolumeItems(v.items);
    v.year = buildYearHeading(v);
  });

  ordenarENumerar(volumes);
  return volumes;
}

export function buildManifestFromVolumes(
  volumes: Volume[],
  assignments: ProjectAssignment[],
  expectedPhysicalItems: PhysicalItem[],
  schoolName: string,
  date: string,
  linha?: string,
  opcoes: OpcoesEmpacotamento = {}
): Manifest {
  volumes.forEach(v => {
    sortVolumeItems(v.items);
    v.year = buildYearHeading(v);
  });

  ordenarENumerar(volumes);

  volumes.forEach((v) => {
    v.totalWeight = Number(v.items.reduce((acc, item) => {
      const itemW = item.totalWeight !== undefined ? item.totalWeight : Number((item.quantity * pesoUnitario(item)).toFixed(3));
      return acc + itemW;
    }, 0).toFixed(3));
  });

  const totalWeight = Number(volumes.reduce((acc, v) => acc + v.totalWeight, 0).toFixed(3));
  const coletivaVolumes = volumes.filter(v => v.type === EXTERNAL_PACKAGES.COLLECTIVE.label).length;
  const coletivaWeight = Number(volumes.filter(v => v.type === EXTERNAL_PACKAGES.COLLECTIVE.label).reduce((acc, v) => acc + v.totalWeight, 0).toFixed(3));
  const otherVolumes = volumes.filter(v => v.type !== EXTERNAL_PACKAGES.COLLECTIVE.label).length;
  const otherWeight = Number(volumes.filter(v => v.type !== EXTERNAL_PACKAGES.COLLECTIVE.label).reduce((acc, v) => acc + v.totalWeight, 0).toFixed(3));

  const types: Record<string, { count: number; weight: number }> = {};
  volumes.forEach(v => {
    let typeName = v.type;
    if (typeName === 'Tubo') typeName = 'Caixa Tubo';
    if (!types[typeName]) {
      types[typeName] = { count: 0, weight: 0 };
    }
    types[typeName].count += 1;
    types[typeName].weight = Number((types[typeName].weight + v.totalWeight).toFixed(3));
  });

  const manifest: Manifest = {
    schoolName,
    date,
    linha,
    volumes,
    summary: {
      totalVolumes: volumes.length,
      totalWeight,
      coletivaVolumes,
      coletivaWeight,
      otherVolumes,
      otherWeight,
      types
    },
    originalAssignments: assignments,
    catalogoUsado: opcoes.catalogo,
    expectedPhysicalItems
  };

  manifest.audit = auditManifest(manifest, expectedPhysicalItems, assignments, opcoes);
  return manifest;
}

export function generateManifestFromAssignments(
  assignments: ProjectAssignment[],
  schoolName: string,
  date: string,
  linha?: string,
  opcoes: OpcoesEmpacotamento = {}
): Manifest {
  const expectedPhysicalItems = expandAssignmentsToPhysicalItems(assignments, opcoes.catalogo ?? catalogProducts);

  const volumes = packPhysicalItems(expectedPhysicalItems, opcoes);
  return buildManifestFromVolumes(volumes, assignments, expectedPhysicalItems, schoolName, date, linha, opcoes);
}

export function generateManifest(
  orderItems: OrderItem[],
  schoolName: string,
  date: string,
  linha?: string,
  opcoes: OpcoesEmpacotamento = {}
): Manifest {
  const problemasDoPedido: string[] = [];
  const assignments = convertOrderItemsToAssignments(orderItems, problemasDoPedido);
  const manifest = generateManifestFromAssignments(assignments, schoolName, date, linha, opcoes);

  // Pedido inconsistente reprova a carga: o motor empacotou alguma coisa, mas
  // não necessariamente o que a escola pediu.
  manifest.problemasDoPedido = problemasDoPedido;
  if (problemasDoPedido.length > 0 && manifest.audit) {
    manifest.audit.errors.push(...problemasDoPedido);
    manifest.audit.status = 'REPROVADO';
  }
  return manifest;
}

export function auditManifest(
  manifest: Manifest,
  expectedPhysicalItems?: PhysicalItem[],
  originalAssignments?: ProjectAssignment[],
  opcoes: OpcoesEmpacotamento = {}
) {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Projeto pedido que o catálogo não atende: sem isto ele some sem erro (ver `pedidosSemCatalogo`).
  const catalogoDaCarga = opcoes.catalogo ?? manifest.catalogoUsado ?? catalogProducts;
  const semCatalogo = pedidosSemCatalogo(originalAssignments || manifest.originalAssignments || [], catalogoDaCarga);
  errors.push(...semCatalogo.erros);
  warnings.push(...semCatalogo.avisos);

  const volumeAudits: Array<{
    volumeNumber: string;
    type: string;
    caixas10cm: number;
    caixas5cm: number;
    sacos: number;
    points: number;
    weight: number;
    projects: string;
    status: 'APROVADO' | 'REPROVADO';
    reasons: string[];
  }> = [];

  const projectAudits: Array<{
    projectName: string;
    year: string;
    baseRequested: number;
    baseShipped: number;
    compRequested: number;
    compShipped: number;
    profRequested: number;
    profShipped: number;
    status: 'APROVADO' | 'REPROVADO';
    reasons: string[];
  }> = [];

  let totalCalculatedWeight = 0;

  manifest.volumes.forEach((vol, idx) => {
    const volReasons: string[] = [];
    let caixas10cm = 0;
    let caixas5cm = 0;
    let sacos = 0;
    let unidadesMaletas = 0;
    let specialCount = 0;
    let volWeight = 0;
    const projectSet = new Set<string>();

    vol.items.forEach(item => {
      const q = item.quantity;
      const pkg = item.product?.packagingType || '';
      const pName = item.product?.name || '';
      const w = item.totalWeight || Number((q * pesoUnitario(item)).toFixed(3));
      volWeight += w;

      const cleanName = cleanProjectName(pName);
      projectSet.add(cleanName);

      if (isSpecialPackaging(pkg as string) || (pkg as string) === 'Espaguete' || (pkg as string) === 'Caixa Tubo' || (pkg as string) === 'Tubo' || (pkg as string) === 'Caixa Plástica' || vol.type === EXTERNAL_PACKAGES.SPAGHETTI.label || vol.type === EXTERNAL_PACKAGES.TUBE.countFilter || vol.type === EXTERNAL_PACKAGES.PLASTIC_BOX.countFilter) {
        specialCount += q;
      } else if (maletasPorColetiva(item.product)) {
        unidadesMaletas += q * (TETO_UNIDADES / maletasPorColetiva(item.product));
      } else if (pkg === 'Inspiramaker 10cm') {
        caixas10cm += q;
      } else if (pkg === 'Inspiramaker 5cm') {
        caixas5cm += q;
      } else if (pkg === 'Saco') {
        sacos += q;
      } else {
        caixas10cm += q;
      }
    });

    volWeight = Number(volWeight.toFixed(3));
    totalCalculatedWeight += volWeight;

    const points = (caixas10cm * 5) + (caixas5cm * 3) + (sacos * 5) + unidadesMaletas * (CAPACIDADE_PONTOS / TETO_UNIDADES);
    const total5cmUnits = Number(((caixas10cm * 2) + caixas5cm + (sacos * 2) + unidadesMaletas).toFixed(4));

    if (vol.type === EXTERNAL_PACKAGES.COLLECTIVE.label) {
      if (total5cmUnits > TETO_UNIDADES + FOLGA_U || points > CAPACIDADE_PONTOS + FOLGA_U) {
        volReasons.push(`Ocupação volumétrica ultrapassa o limite da caixa coletiva (máx. 12 un. equivalentes / ${CAPACIDADE_PONTOS} pts; atual: ${total5cmUnits} un. / ${points} pts).`);
      }
      if (caixas10cm > MAX_CAIXAS_10CM) {
        volReasons.push(`Caixas de 10cm excedem o limite de ${MAX_CAIXAS_10CM} (${caixas10cm} caixas).`);
      }
      if (caixas5cm > MAX_CAIXAS_5CM) {
        volReasons.push(`Caixas de 5cm excedem o limite de ${MAX_CAIXAS_5CM} (${caixas5cm} caixas).`);
      }
      if (volWeight > PESO_MAXIMO_KG) {
        volReasons.push(`Peso ultrapassa ${PESO_MAXIMO_KG.toFixed(3)} kg (${volWeight.toFixed(3)} kg).`);
      }
      if (sacos > 0) {
        const totalRigids = caixas10cm + caixas5cm;
        if (totalRigids < 3) {
          // Chegar aqui quase sempre significa que o PEDIDO não comporta a
          // regra, não que o empacotamento falhou: o motor já tenta abrir
          // espaço remanejando as caixas do projeto. Com menos de 3 rígidas na
          // carga inteira não existe arranjo válido — é pergunta para a escola.
          volReasons.push(
            `Embalagem complementar sem proteção: precisa de 3 caixas rígidas no mesmo volume e há ${totalRigids}. ` +
            `Não há arranjo possível com as quantidades pedidas — confirme com a escola se falta base neste projeto.`
          );
        }
      }
      if (specialCount > 0) {
        volReasons.push(`Embalagem avulsa inserida dentro de Caixa Coletiva.`);
      }
    } else {
      /*
        SEM teto de peso aqui, de propósito.

        Os 18 kg valem **só para a caixa coletiva** — confirmado com a casa. Um
        saco de espaguete é volumoso e leve, e a regra existe para a caixa não
        romper no empilhamento, não para o saco. O Lyceu pediu 38 bases de Nossa
        Água: 76 espaguetes, 19,304 kg num saco só. A casa já despachou um com
        50 e confirmou que 76 pode.

        A auditoria reprovava essa carga por uma regra que não era dela.
      */

      /*
        Volume de embalagem exclusiva só tinha o PESO conferido — nada mais.

        "Tubo, caixa plástica e espaguete nunca dividem volume com outra coisa"
        é regra rígida, e até aqui existia só na construção do empacotador. Quem
        mexesse no empacotador, ou editasse o romaneio na tela, quebrava a regra
        sem a auditoria abrir a boca. O mesmo buraco que existia para item extra:
        a garantia não pode depender de quem escreveu o motor.
      */
      const embalagensNoVolume = new Set(
        vol.items.map(it => it.product?.packagingType || '(sem embalagem)')
      );
      if (embalagensNoVolume.size > 1) {
        volReasons.push(
          `Volume de ${vol.type} misturando embalagens (${Array.from(embalagensNoVolume).join(', ')}). ` +
          `Tubo, caixa plástica e espaguete viajam sozinhos.`
        );
      }

      /*
        Cada tubo é um volume: dois tubos são dois volumes.

        Atenção ao nome: o volume de tubo é criado com
        `EXTERNAL_PACKAGES.TUBE.countFilter`, que vale **'Tubo'** — e não com
        `.label`, que vale 'Caixa Tubo'. São os dois únicos campos do
        EXTERNAL_PACKAGES que diferem entre si, e por isso este arquivo compara
        contra as duas grafias em vários pontos. Escrevi esta checagem com
        `.label` primeiro e ela não disparava nunca; só apareceu porque o teste
        cobrava o erro. Comparar pelas duas grafias é o que sobrevive.
      */
      const ehVolumeDeTubo = vol.type === EXTERNAL_PACKAGES.TUBE.countFilter
        || vol.type === EXTERNAL_PACKAGES.TUBE.label;
      if (ehVolumeDeTubo) {
        const tubos = vol.items.reduce((s, it) => s + it.quantity, 0);
        if (tubos !== 1) {
          volReasons.push(`Volume de Caixa Tubo com ${tubos} unidade(s): cada tubo é um volume.`);
        }
      }
    }

    // Regra rígida: material do professor não divide volume com material de
    // aluno. Até aqui isso só era garantido pela construção do empacotador —
    // aluno e professor em passadas separadas — e nunca conferido. Ou seja,
    // quem mexesse no empacotador quebrava a regra em silêncio, que é
    // exatamente a armadilha que o CLAUDE.md descreve. Agora é conferido.
    const destinosNoVolume = new Set(vol.items.map(it => it.destination || vol.category));
    // Única exceção de fábrica: a embalagem do espaguete leva aluno E professor (casa, 16/12/2026).
    const ehEmbalagemDeEspaguete = /espaguete|^embalagem$/i.test(String(vol.type || '').trim());
    if (destinosNoVolume.has('Aluno') && destinosNoVolume.has('Professor') && !ehEmbalagemDeEspaguete) {
      const texto = `Volume ${vol.volumeNumber} (${vol.year}): material do professor dividindo volume com material de aluno.`;
      if (vol.professorJunto) {
        warnings.push(`${texto} Uma caixa de cada, mesma série — juntas para não despachar dois volumes quase vazios.`);
      } else if (opcoes.professorJuntoComAluno) {
        warnings.push(`${texto} Exceção autorizada no pedido (professorJuntoComAluno), para economizar volume.`);
      } else {
        volReasons.push('Material do professor dividindo volume com material de aluno.');
      }
    }

    const match = String(vol.volumeNumber).match(/^(\d+)\/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      const total = parseInt(match[2], 10);
      if (num !== idx + 1) {
        volReasons.push(`Numeração desordenada: esperado ${idx + 1}/${manifest.volumes.length}, recebido ${vol.volumeNumber}.`);
      }
      if (total !== manifest.volumes.length) {
        volReasons.push(`Total de volumes no cabeçalho (${total}) diverge do total de volumes (${manifest.volumes.length}).`);
      }
    } else {
      volReasons.push(`Numeração em formato inválido: ${vol.volumeNumber}.`);
    }

    const volStatus = volReasons.length === 0 ? 'APROVADO' : 'REPROVADO';
    if (volStatus === 'REPROVADO') {
      errors.push(`Volume ${vol.volumeNumber}: ${volReasons.join(' ')}`);
    }

    volumeAudits.push({
      volumeNumber: String(vol.volumeNumber),
      type: vol.type,
      caixas10cm,
      caixas5cm,
      sacos,
      points,
      weight: volWeight,
      projects: Array.from(projectSet).join(', '),
      status: volStatus,
      reasons: volReasons
    });
  });

  totalCalculatedWeight = Number(totalCalculatedWeight.toFixed(3));
  if (manifest.summary && Math.abs(manifest.summary.totalWeight - totalCalculatedWeight) > 0.005) {
    errors.push(`Peso total no resumo (${manifest.summary.totalWeight} kg) diverge da soma das linhas (${totalCalculatedWeight} kg).`);
  }

  // Audit against physical expectations
  const itemsToCompare = expectedPhysicalItems || manifest.expectedPhysicalItems;
  if (itemsToCompare && itemsToCompare.length > 0) {
    /*
      A auditoria conta BASES, não caixas — dos dois lados.

      Uma caixa do Cola quente leva 5 kits. Contando caixas, 91 bases pedidas
      virariam 18 esperadas contra 18 expedidas: bateria, e bateria mesmo se o
      motor tivesse montado caixas de 4. Contando bases, a conta só fecha se o
      conteúdo estiver certo. Vale a mesma régua do espaguete, que já era assim.
    */
    const expectedKeyCounts: Record<string, number> = {};
    itemsToCompare.forEach(item => {
      const cleanProj = cleanProjectName(item.projectId);
      const key = `${cleanProj}__${item.targetYearKey}__${item.destination}__${item.type}__${item.sequence}`;
      expectedKeyCounts[key] = (expectedKeyCounts[key] || 0) + (item.bundleSize || 1);
    });

    const shippedKeyCounts: Record<string, number> = {};
    manifest.volumes.forEach(vol => {
      vol.items.forEach(item => {
        const cleanProj = cleanProjectName(item.product.name);
        const targetKey = item.targetYearKey || (item.product.year ? parseSchoolYear(item.product.year).key : parseSchoolYear(vol.year).key);
        const dest = item.destination || vol.category;
        const tipo = item.product.type || 'Base';
        const seq = extractSequence(item.product);
        const pkg = item.product.packagingType;

        const key = `${cleanProj}__${targetKey}__${dest}__${tipo}__${seq}`;

        let qty = item.quantity;
        const bSize = item.bundleSize || (pkg === 'Espaguete' ? (function() {
          // Romaneio antigo, gravado antes do campo existir: o tamanho do saco
          // estava só no nome ("... (Pacote c/ 76)").
          const m = item.product.name.match(/\(?(?:Pacote|Embalagem)\s*(?:c\/|com)?\s*(\d+)\)?/i);
          return m ? parseInt(m[1], 10) : 1;
        })() : 1);
        if (bSize > 1) qty = item.quantity * bSize;

        shippedKeyCounts[key] = (shippedKeyCounts[key] || 0) + qty;
      });
    });

    /*
      A comparação é nos DOIS SENTIDOS.

      Até aqui a auditoria percorria só as chaves esperadas, então uma caixa que
      aparecia no romaneio sem estar no pedido era invisível: a chave dela não
      existia do lado esperado e ninguém ia olhar. Reproduzido — um produto
      inventado de 0,1 kg dentro de um volume, e a auditoria devolvia APROVADO
      com zero erros. Inflar a quantidade de um item que existe sempre foi
      pego, porque aí a chave é a mesma; o furo era só para produto novo.

      Isso importa porque a tela de edição deixa adicionar item à mão. A
      garantia que a operação precisa é esta: dá para editar o romaneio, mas
      não dá para fazer ele ficar diferente do pedido sem a auditoria falar.
    */
    const todasAsChaves = Array.from(new Set([
      ...Object.keys(expectedKeyCounts),
      ...Object.keys(shippedKeyCounts)
    ])).sort();

    // Tabela por projeto: pedido x expedido, em kits. O expedido sai da razão
    // expedido/esperado das chaves do projeto (a pior, ou a maior se só sobrou):
    // caixa faltando derruba a linha — não se esconde atrás da caixa que veio inteira.
    {
      const razoes: Record<string, number[]> = {};
      todasAsChaves.forEach(key => {
        const [proj, yKey, dest, tipo] = key.split('__');
        const balde = dest === 'Professor' ? 'prof' : tipo === 'Complementar' ? 'comp' : 'base';
        const k = `${proj}__${yKey}__${balde}`;
        const e = expectedKeyCounts[key] || 0, s = shippedKeyCounts[key] || 0;
        (razoes[k] = razoes[k] || []).push(e === 0 ? Infinity : s / e);
      });
      const razaoDe = (k: string): number | null => {
        const r = razoes[k];
        if (!r || r.length === 0) return null;
        const menor = Math.min(...r), maior = Math.max(...r);
        return menor < 1 ? menor : maior > 1 ? maior : 1;
      };
      (originalAssignments || manifest.originalAssignments || []).forEach(a => {
        const proj = cleanProjectName(a.projectId);
        const linha = (balde: 'base' | 'comp' | 'prof', pedido: number) => {
          const r = razaoDe(`${proj}__${a.targetYearKey}__${balde}`);
          return { pedido, expedido: pedido > 0 && r !== null ? Math.round(pedido * (Number.isFinite(r) ? r : 0)) : 0 };
        };
        const b = linha('base', a.baseQuantity || 0), c = linha('comp', a.complementQuantity || 0), t = linha('prof', a.teacherQuantity || 0);
        if (!b.pedido && !c.pedido && !t.pedido) return;
        let ano = a.targetYearKey;
        try { ano = parseSchoolYear(a.targetYearKey).label; } catch { /* mantém a chave */ }
        const reasons: string[] = [];
        if (b.pedido !== b.expedido) reasons.push(`Base: pedido ${b.pedido}, expedido ${b.expedido}`);
        if (c.pedido !== c.expedido) reasons.push(`Complementar: pedido ${c.pedido}, expedido ${c.expedido}`);
        if (t.pedido !== t.expedido) reasons.push(`Professor: pedido ${t.pedido}, expedido ${t.expedido}`);
        projectAudits.push({
          projectName: proj, year: ano,
          baseRequested: b.pedido, baseShipped: b.expedido,
          compRequested: c.pedido, compShipped: c.expedido,
          profRequested: t.pedido, profShipped: t.expedido,
          status: reasons.length ? 'REPROVADO' : 'APROVADO', reasons
        });
      });
      projectAudits.sort((x, y) => `${x.year}|${x.projectName}`.localeCompare(`${y.year}|${y.projectName}`));
    }

    todasAsChaves.forEach(key => {
      const esperado = expectedKeyCounts[key] || 0;
      const expedido = shippedKeyCounts[key] || 0;
      if (esperado === expedido) return;

      const [proj, yKey, dest, tipo, seq] = key.split('__');
      const onde = `${proj} (${yKey} ${dest} ${tipo} ${seq})`;

      if (esperado === 0) {
        errors.push(`NÃO AUTORIZADO: ${onde} está no romaneio com ${expedido} unidade(s) e não foi pedido.`);
      } else if (expedido > esperado) {
        errors.push(`EXCEDENTE: ${onde} — pedido ${esperado}, expedido ${expedido}.`);
      } else {
        errors.push(`FALTANDO: ${onde} — pedido ${esperado}, expedido ${expedido}.`);
      }
    });
  }

  /*
    Produto com embalagem ainda não confirmada avisa, em toda carga que o leva.

    O `packagingType` dele é palpite conservador, e palpite que não se anuncia
    vira fato. Quem despacha precisa saber que aquele volume foi fechado com uma
    medida por confirmar — é aviso, não erro: o pedido é válido e a carga sai.
  */
  const semEmbalagemConfirmada = new Set<string>();
  manifest.volumes.forEach(vol => {
    vol.items.forEach(it => {
      if (it.product?.embalagemAConfirmar) {
        semEmbalagemConfirmada.add(nomeDoProjetoParaOperador(it.product));
      }
    });
  });
  if (semEmbalagemConfirmada.size > 0) {
    warnings.push(
      `EMBALAGEM A CONFIRMAR: ${Array.from(semEmbalagemConfirmada).sort().join(', ')}. ` +
      `O volume foi calculado com a medida de uma caixa de 10 cm, que é palpite — ` +
      `confirme com a expedição antes de fechar a carga.`
    );
  }

  // Mesma regra para o peso: produto cadastrado com peso simbólico porque o real não veio.
  const semPesoConfirmado = new Set<string>();
  manifest.volumes.forEach(vol => {
    vol.items.forEach(it => {
      if (it.product?.pesoAConfirmar) semPesoConfirmado.add(nomeDoProjetoParaOperador(it.product));
    });
  });
  if (semPesoConfirmado.size > 0) {
    warnings.push(
      `PESO A CONFIRMAR: ${Array.from(semPesoConfirmado).sort().join(', ')}. ` +
      `O peso cadastrado é provisório (simbólico, ou emprestado de outro produto da mesma embalagem) — o peso da carga não é o real até o cadastro ser corrigido.`
    );
  }

  // Espaguete/tubo/plástica não têm teto no motor (a coletiva tem 18 kg). Embalagem
  // única de espaguete pode passar disso com muitos kits: avisa para a expedição olhar.
  manifest.volumes.forEach(vol => {
    if (tipoCanonico(vol.type) === 'SPAGHETTI' && vol.totalWeight > PESO_MAXIMO_KG) {
      warnings.push(`Volume ${vol.volumeNumber}: embalagem de espaguete com ${vol.totalWeight.toFixed(3)} kg (acima de ${PESO_MAXIMO_KG} kg) — confirme com a expedição se uma pessoa a carrega.`);
    }
  });

  const headingVal = validateVolumeHeadings(manifest);
  if (!headingVal.valid) {
    errors.push(...headingVal.errors);
  }

  // ---------------------------------------------------------
  // OPTIMIZATION & SCHOOL CYCLE AUDIT CHECKS
  // ---------------------------------------------------------
  let pureYearVolumesCount = 0;
  let mixedYearVolumesCount = 0;
  let subutilizedVolumesCount = 0;
  let cycleViolationsCount = 0;
  const optimizationNotes: string[] = [];

  manifest.volumes.forEach((vol) => {
    const yearKeysInVol = new Set<string>();
    const cyclesInVol = new Set<string>();

    vol.items.forEach((item) => {
      if (ehSemSerie(item.product)) return;   // o suporte não tem série
      const yKey = item.targetYearKey || (item.product?.year ? parseSchoolYear(item.product.year).key : parseSchoolYear(vol.year).key);
      if (yKey) {
        yearKeysInVol.add(yKey);
        try {
          const sy = parseSchoolYear(yKey);
          if (sy?.cycle) cyclesInVol.add(sy.cycle);
        } catch { /* empty */ }
      }
    });

    // Check Cycle Lock Violation
    const isTeacherBox = vol.category === 'Professor';

    if (!isTeacherBox && cyclesInVol.size > 1) {
      cycleViolationsCount++;
      const cyclesArr = Array.from(cyclesInVol).map(c => {
        if (c === 'EI') return 'Educação Infantil';
        if (c === 'FI') return 'EF1 (1º ao 5º Ano)';
        if (c === 'FII') return 'EF2 (6º ao 9º Ano)';
        if (c === 'EM') return 'Ensino Médio';
        return c;
      });
      warnings.push(`Volume ${vol.volumeNumber} (${vol.year}): Caixa mista unificando anos de ciclos diferentes (${cyclesArr.join(' e ')}). Recomendado separar ciclos sempre que viável.`);
    }

    // Check Year Mixing Optimization
    if (yearKeysInVol.size > 1) {
      mixedYearVolumesCount++;
      if (!isTeacherBox) {
        const yearLabels = Array.from(yearKeysInVol).map(k => {
          try { return parseSchoolYear(k).label; } catch { return k; }
        });
        optimizationNotes.push(`Volume ${vol.volumeNumber} (${vol.type}): Caixa mista otimizada unificando ${yearLabels.join(' e ')}.`);
      }
    } else if (yearKeysInVol.size === 1) {
      pureYearVolumesCount++;
    }

    // Check Subutilized Volume (< 3 items in collective box)
    if (vol.type === EXTERNAL_PACKAGES.COLLECTIVE.label && vol.category === 'Aluno') {
      const totalBoxesCount = vol.items.reduce((sum, it) => sum + it.quantity, 0);
      if (totalBoxesCount < 3) {
        subutilizedVolumesCount++;
        warnings.push(`Volume ${vol.volumeNumber} (${vol.year}): Caixa coletiva com apenas ${totalBoxesCount} item(ns) (subutilizada). Verifique se pode ser consolidada com outro ano do mesmo ciclo.`);
      }
    }
  });

  /*
    Isto é QUALIDADE DO AGRUPAMENTO, não conformidade — e por isso não pode
    dizer "REPROVADO", que é a palavra do veredito da carga. Misturar ciclos é
    permitido (e às vezes economiza volume): sai como aviso, nunca como erro.
    Antes disto dava para ver "Auditoria: APROVADO" e, logo abaixo,
    "REPROVADO (Violação de Ciclo)" — duas palavras iguais para coisas
    diferentes, na mesma tela.
  */
  const optimizationScore = cycleViolationsCount > 0
    ? `ATENÇÃO (${cycleViolationsCount} volume(s) misturando ciclos)`
    : subutilizedVolumesCount > 0
      ? `ATENÇÃO (${subutilizedVolumesCount} volume(s) com < 3 itens)`
      : 'AGRUPAMENTO EFICIENTE';

  const optimizationMetrics = {
    totalVolumes: manifest.volumes.length,
    pureYearVolumesCount,
    mixedYearVolumesCount,
    subutilizedVolumesCount,
    cycleViolationsCount,
    optimizationScore,
    notes: optimizationNotes.length > 0
      ? optimizationNotes
      : ['Otimização ideal: separação estrita por ano e ciclo escolar sem volumes subutilizados.']
  };

  const overallStatus: 'APROVADO' | 'REPROVADO' = errors.length === 0 ? 'APROVADO' : 'REPROVADO';

  return {
    status: overallStatus,
    volumeAudits,
    projectAudits,
    errors,
    warnings,
    optimizationMetrics
  };
}

export function sortYears(years: string[]): string[] {
  return [...years].sort((a, b) => compareSchoolYears(a, b));
}

export function validateVolumeHeadings(manifestOrVolumes: Manifest | Volume[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const volumes = Array.isArray(manifestOrVolumes) ? manifestOrVolumes : (manifestOrVolumes?.volumes || []);
  volumes.forEach((vol) => {
    const heading = vol.year || '';
    if (!heading || heading.toLowerCase().includes('misto') || heading.toLowerCase().includes('diverso') || heading.toLowerCase().includes('outro')) {
      errors.push(`Volume ${vol.volumeNumber} possui cabeçalho genérico ou inválido: "${heading}"`);
    }
  });
  return { valid: errors.length === 0, errors };
}

/**
 * Parte a carga em DUAS REMESSAS: material de aluno e material de professor.
 *
 * Na linha 1 os dois não viajam juntos — o professor sai antes. São dois
 * envios, logo dois romaneios: cada um com a sua numeração `1/N`, o seu peso e
 * a sua cotação de frete. Numerar de 1 a N o conjunto e depois cortar ao meio
 * entregaria à transportadora um romaneio que começa no volume 43.
 *
 * Não reempacota nada. Os volumes são os mesmos, na mesma composição — só são
 * separados, renumerados e reauditados, cada metade contra a SUA metade do
 * pedido. Por isso as quantidades continuam conferidas item a item: um kit de
 * professor que sumisse aparece como `FALTANDO` no romaneio do professor.
 *
 * Volume que MISTURE aluno e professor não pode ser dividido — uma caixa não
 * viaja em dois envios. Isso só acontece com `professorJuntoComAluno` ligado no
 * pedido. Nesse caso o volume fica de fora das duas remessas e entra em
 * `problemas`: as duas auditorias reprovam por falta, que é o barulho certo.
 */
export function dividirPorDestino(
  manifest: Manifest,
  opcoes: OpcoesEmpacotamento = {}
): { aluno: Manifest; professor: Manifest; problemas: string[] } {
  const problemas: string[] = [];

  const destinosDoVolume = (v: Volume): Set<string> =>
    new Set(v.items.map(i => i.destination || v.category));

  const deAluno: Volume[] = [];
  const deProfessor: Volume[] = [];

  const volumesParaDividir: Volume[] = manifest.volumes.flatMap(v => {
    if (v.type !== EXTERNAL_PACKAGES.SPAGHETTI.label || destinosDoVolume(v).size < 2) return [v];
    // Duas remessas = duas embalagens: cada uma com os seus espaguetes e a sua medida.
    return (['Aluno', 'Professor'] as const).map(dest => {
      const itens = v.items.filter(i => (i.destination || v.category) === dest).map(i => ({ ...i }));
      const copia: Volume = {
        ...v,
        items: itens,
        category: dest,
        totalWeight: Number(itens.reduce((s, i) => s + (i.totalWeight || 0), 0).toFixed(3))
      };
      copia.dimensions = dimensaoDaEmbalagemDeEspaguete(totalDeEspaguetesDoVolume(copia));
      return copia;
    });
  });

  for (const v of volumesParaDividir) {
    const destinos = destinosDoVolume(v);
    if (destinos.size > 1) {
      problemas.push(
        `Volume ${v.volumeNumber} mistura material de aluno e de professor e não pode ser ` +
        `dividido em duas remessas. Gere o romaneio sem "professorJuntoComAluno".`
      );
      continue;
    }
    ([...destinos][0] === 'Professor' ? deProfessor : deAluno).push(v);
  }

  const esperados = manifest.expectedPhysicalItems || [];
  const assignments = manifest.originalAssignments || [];
  // Cada metade se confere contra a SUA parte do pedido: o kit de professor não
  // pode aparecer como "pedido e não expedido" no romaneio do aluno.
  const doPedido = (remessa: 'Aluno' | 'Professor') => assignments.map(a => remessa === 'Professor'
    ? { ...a, baseQuantity: 0, complementQuantity: 0 }
    : { ...a, teacherQuantity: 0 });

  const montar = (volumes: Volume[], remessa: 'Aluno' | 'Professor'): Manifest => {
    const m = buildManifestFromVolumes(
      volumes.map(v => ({ ...v, items: v.items.map(i => ({ ...i })) })),
      doPedido(remessa),
      esperados.filter(i => i.destination === remessa),
      manifest.schoolName,
      manifest.date,
      manifest.linha,
      opcoes
    );
    m.remessa = remessa;
    // O erro do PEDIDO (quantidade inconsistente, série ilegível) nasce no
    // generateManifest; a auditoria refeita da metade não o conhece. Volta aqui.
    const doPedidoErros = manifest.problemasDoPedido ?? [];
    if (doPedidoErros.length > 0 && m.audit) {
      m.audit.errors.push(...doPedidoErros);
      m.audit.status = 'REPROVADO';
    }
    m.problemasDoPedido = doPedidoErros;
    return m;
  };

  return { aluno: montar(deAluno, 'Aluno'), professor: montar(deProfessor, 'Professor'), problemas };
}

/**
 * Quais linhas saem em DUAS remessas.
 *
 * Hoje só a 1: o material do professor viaja antes do material do aluno. Se a
 * casa passar a despachar a 2 assim, é este conjunto que muda — e muda para o
 * app e para o CLI juntos, porque os dois perguntam aqui.
 *
 * Não é preferência de quem gera: é como a carga sai da doca. Por isso o app
 * decide pela linha e não por caixinha de seleção — caixinha alguém esquece de
 * marcar, e o erro só aparece quando o caminhão já saiu com tudo junto.
 */
export const LINHAS_EM_DUAS_REMESSAS = new Set(['1']);

export function saiEmDuasRemessas(linha: string | undefined): boolean {
  return LINHAS_EM_DUAS_REMESSAS.has(((linha || '').match(/\d+/) || [''])[0]);
}
