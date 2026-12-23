/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/exportXlsx.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Exportador do romaneio em .xlsx — layout aprovado (referência: PH Barra / Shunji).
 *
 * Roda em Node, sem browser: recebe o Manifest pronto e grava o arquivo.
 * Não decide alocação. Se o volume está errado, o problema é no packaging.ts.
 */

import ExcelJS from 'exceljs';
import { Manifest, Volume, EXTERNAL_PACKAGES, ExternalPackageType } from '../types';

import { linhaUnicaDoEspaguete, rotuloDoProfessor, papelDoDestino, formatarRelacao, numeroDaLinha, nomeDoProdutoNoRomaneio, anoDaLinhaCurto, categoriaDaCaixa, textoDoPacote, nomeComVariante, tipoCanonico, ROTULO_DA_EMBALAGEM, rotuloDaEmbalagem, quantidadeNoRomaneio, blocosDoRomaneio } from './formatoRomaneio';
import { parseSchoolYear } from './schoolYears';
import { ICONES_XLSX } from '../data/iconesXlsx';

const FONTE = 'Calibri';
const VERDE = 'FF00FF00';
const MED: Partial<ExcelJS.Border> = { style: 'medium', color: { argb: 'FF000000' } };

/** Conteúdo vive de B (2) a L (12). A e M são respiros laterais. */
const COL_INI = 2;
const COL_FIM = 12;

/**
 * Largura de cada coluna, medida contra o MAIOR conteúdo que ela recebe.
 *
 * A QNT (H) tinha 8 e passou a receber `1 (embalagem com 14)` — 20 caracteres —
 * quando nasceram o espaguete empacotado e a caixa com vários kits. O nome saía
 * cortado, e só nos introdutórios e no espaguete: nas outras linhas a QNT é um
 * número de um dígito e ninguém via o problema. A C tinha o mesmo aperto, menor:
 * `145 x 53 x 80 cm` (16) numa coluna de 14,57.
 *
 * Os números vêm de uma varredura dos 72 romaneios, coluna por coluna, do texto
 * EXIBIDO (resultado da fórmula, não a fórmula) e ignorando célula mesclada, que
 * se estende por várias colunas. Cada uma leva o maior conteúdo mais uma folga
 * de 2 a 3.
 *
 * O que cresceu na tabela saiu dos RESPIROS A e M, que eram 13 cada: a soma
 * total quase não mudou (203,71 -> 204), então a página continua cabendo na
 * largura sem encolher a fonte. Mexer numa coluna é refazer essa conta.
 */
const LARGURAS: Record<string, number> = {
  A: 8.0,     // respiro esquerdo
  B: 13.0,    // Volume            máx 11  ("Qnt. Volume", do Resumo de Carga)
  C: 18.0,    // Caixa             máx 16  ("145 x 53 x 80 cm", em Embalagens)
  D: 21.0,    // Dimensão          máx 19  (o próprio cabeçalho)
  E: 42.0,    // Produto           máx 39
  F: 12.0,    // Destino           máx  9  ("Professor")
  G: 14.0,    // Tipo              máx 12  ("Introdutório")
  H: 22.0,    // QNT               máx 20  ("1 (embalagem com 14)")
  I: 10.0,    // Peso Kg           máx  7
  J: 12.0,    // Sequência         máx  9  ("Caixa 1/1")
  K: 16.0,    // Relação           máx 13  ("1x Sala Maker")
  L: 8.0,     // Check             em branco, para marcar à mão
  M: 8.0      // respiro direito
};

const CABECALHO = [
  'Volume', 'Caixa', 'Dimensão (CxLxA) CM', 'Produto', 'Destino', 'Tipo',
  'QNT', 'Peso Kg', 'Sequência', 'Relação', 'Check'
];

/**
 * Tudo o que depende do TIPO do volume (rótulo, ícone, dimensão, COUNTIF) é
 * indexado pela chave CANÔNICA (`tipoCanonico`, em formatoRomaneio.ts), nunca
 * pelo texto gravado no volume. Indexar pelo texto fazia "Caixa Tubo",
 * "Espaguete" ou "Embalagem" saírem sem ícone, calados.
 */
const ORDEM_DO_GABARITO: ExternalPackageType[] = ['COLLECTIVE', 'TUBE', 'PLASTIC_BOX', 'SPAGHETTI'];

/**
 * Altura de desenho dos ícones do gabarito, em pixels.
 *
 * Todos saem nesta altura, com a LARGURA calculada pela proporção de cada
 * arquivo. Antes cada um usava o tamanho nativo do .png — os quatro tinham 118
 * de altura, mas o tubo tem 53 de largura contra 147 da coletiva, e no papel
 * ele ficava perdido no meio da célula. Subir a altura comum aumenta os quatro
 * juntos e o tubo deixa de parecer miniatura, sem distorcer nenhum.
 */
const ALTURA_ICONE = 150;

/** EMU por pixel. É a unidade em que o .xlsx guarda posição de imagem. */
const EMU_POR_PX = 9525;

/**
 * Proporção largura/altura de cada `assets/*.png`.
 *
 * Os quatro ícones foram REDESENHADOS em alta resolução. Os originais tinham
 * 147 × 118 e 53 × 118 — ampliar 53 px de largura não inventa detalhe, e no
 * papel a caixa do tubo saía borrada. As proporções antigas foram mantidas de
 * propósito, então nenhum deles mudou de lugar ou de largura no layout; mudou
 * só a nitidez, e o desenho do espaguete, que agora mostra o SACO em volta dos
 * macarrões (antes pareciam presos por fitas).
 *
 * Trocar um ícone: substitua o `.png` em `assets/`, **confira a proporção
 * aqui** e regenere `src/data/iconesXlsx.ts`. É esta proporção, e não o tamanho
 * do arquivo, que decide largura e posição no gabarito.
 */
const TIPOS: Record<ExternalPackageType, { icone: string; proporcao: number }> = {
  COLLECTIVE: { icone: 'coletiva.png', proporcao: 1000 / 800 },
  TUBE: { icone: 'tubo.png', proporcao: 600 / 1340 },
  PLASTIC_BOX: { icone: 'plastica.png', proporcao: 1000 / 800 },
  SPAGHETTI: { icone: 'espaguete.png', proporcao: 800 / 944 }
};

const DIMENSOES: Record<ExternalPackageType, string> = {
  COLLECTIVE: EXTERNAL_PACKAGES.COLLECTIVE.dimensions,
  TUBE: EXTERNAL_PACKAGES.TUBE.dimensions,
  PLASTIC_BOX: EXTERNAL_PACKAGES.PLASTIC_BOX.dimensions,
  SPAGHETTI: EXTERNAL_PACKAGES.SPAGHETTI.dimensions
};

/**
 * Largura REAL da coluna em pixels, pela fórmula do Excel (Calibri 11, dígito
 * de 7 px): `trunc(((256·w + trunc(128/7)) / 256) · 7)`. A conta antiga,
 * `w·7 + 5`, somava 5 px de enchimento que a largura gravada já inclui: cada
 * coluna parecia 5 px mais larga do que é, e o centro do ícone saía torto.
 */
function larguraPx(coluna: number): number {
  const letra = String.fromCharCode(64 + coluna);
  const w = LARGURAS[letra] ?? 8.43;
  return Math.trunc(((256 * w + Math.trunc(128 / 7)) / 256) * 7);
}

/** Linha (1-based) da faixa "Gabarito das caixas", que desce com o nº de embalagens. */
export const linhaDoGabarito = (nTipos: number): number => 4 * nTipos + 12;

/**
 * ONDE e de que TAMANHO cada ícone do gabarito é desenhado. Função pura, para
 * ser testada sem abrir planilha.
 *
 * Garantias (há teste conferindo o drawing1.xml do arquivo gerado):
 * - largura/altura = proporção do PNG do asset (escala igual nos dois eixos);
 * - linha-âncora = a de BAIXO do rótulo (0-based `linhaGabarito + 1`), com
 *   3 px de recuo e altura ≤ ALTURA_ICONE, dentro da linha de ALTURA_ICONE + 6 px;
 * - coluna-âncora dentro do grupo do rótulo, deslocamento menor que a coluna,
 *   centrado no grupo.
 * Ancoragem é `oneCellAnchor` com deslocamento em EMU — ver o comentário em
 * `montarWorkbook` sobre a fração de coluna.
 */
export function posicaoDoIcone(tipo: ExternalPackageType, indice: number, nTipos: number): {
  nativeCol: number; colOffPx: number; nativeRow: number; rowOffPx: number;
  largura: number; altura: number; colunaRotulo: number; colunasPorGrupo: number;
} {
  const colunasPorGrupo = nTipos <= 3 ? 3 : 2;
  const c1 = COL_INI + indice * colunasPorGrupo;
  const proporcao = TIPOS[tipo].proporcao;
  const larguraGrupo = Array.from({ length: colunasPorGrupo })
    .reduce<number>((soma, _v, k) => soma + larguraPx(c1 + k), 0);
  // Escala única nos dois eixos: a altura manda, e só encolhe se não couber.
  const escala = Math.min(1, (larguraGrupo - 10) / (ALTURA_ICONE * proporcao));
  const altura = Math.round(ALTURA_ICONE * escala);
  const largura = Math.round(altura * proporcao);

  let folga = Math.max(0, Math.round((larguraGrupo - largura) / 2));
  let col = c1;
  while (folga >= larguraPx(col) && col < c1 + colunasPorGrupo - 1) {
    folga -= larguraPx(col);
    col++;
  }
  return {
    nativeCol: col - 1, colOffPx: folga,
    nativeRow: linhaDoGabarito(nTipos) + 1, rowOffPx: 3,
    largura, altura, colunaRotulo: c1, colunasPorGrupo
  };
}


/**
 * Monta a planilha e devolve o Workbook, sem tocar em disco.
 *
 * É esta função que o app usa: o navegador não tem `fs`, e era por isso que
 * existia um segundo exportador de Excel dentro do `ManifestView` — outro
 * layout, outras larguras, retrato em vez de paisagem, células à esquerda. Dois
 * arquivos diferentes para o mesmo romaneio, e só um deles era o aprovado.
 *
 * Quem grava em disco é `exportarRomaneio`, abaixo, que só o CLI chama.
 */
/** Fim do intervalo das fórmulas do Resumo. Era 500 e o Mendel (232 volumes) já ocupa 400 linhas. */
const ULTIMA_LINHA_DAS_FORMULAS = 5000;

export async function montarWorkbook(manifest: Manifest): Promise<ExcelJS.Workbook> {
  // Ano da LINHA, não da data nem do relógio — ver `ANO_DA_LINHA`.
  const anoCurto = anoDaLinhaCurto();
  const prefixo = `(L${numeroDaLinha(manifest.linha)}.${anoCurto})`;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Romaneio');

  Object.entries(LARGURAS).forEach(([letra, largura]) => {
    ws.getColumn(letra).width = largura;
  });
  ws.getRow(1).height = 15; // respiro do topo

  const mesclar = (linha: number, c1 = COL_INI, c2 = COL_FIM) =>
    ws.mergeCells(linha, c1, linha, c2);

  const bordear = (linha: number, c1 = COL_INI, c2 = COL_FIM) => {
    for (let c = c1; c <= c2; c++) {
      ws.getCell(linha, c).border = { top: MED, bottom: MED, left: MED, right: MED };
    }
  };

  /** Grade da tabela: horizontal em tudo, vertical só nas bordas externas. */
  const grade = (coluna: number): Partial<ExcelJS.Borders> => ({
    top: MED,
    bottom: MED,
    ...(coluna === COL_INI ? { left: MED } : {}),
    ...(coluna === COL_FIM ? { right: MED } : {})
  });

  const centro: Partial<ExcelJS.Alignment> =
    { horizontal: 'center', vertical: 'middle', wrapText: true };

  const faixa = (linha: number, texto: string, tamanho = 14) => {
    mesclar(linha);
    const cel = ws.getCell(linha, COL_INI);
    cel.value = texto;
    cel.font = { name: FONTE, size: tamanho, bold: true };
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    cel.alignment = centro;
    bordear(linha);
    ws.getRow(linha).height = 19.5;
  };

  const par = (linha: number, rotulo: string, valor: any, formato?: string) => {
    const a = ws.getCell(linha, COL_INI);
    a.value = rotulo;
    a.font = { name: FONTE, size: 11, bold: true };
    a.alignment = centro;
    const b = ws.getCell(linha, COL_INI + 1);
    b.value = valor;
    b.font = { name: FONTE, size: 11 };
    b.alignment = centro;
    if (formato) b.numFmt = formato;
  };

  // ---- tipos de embalagem presentes, pela chave CANÔNICA, em ordem fixa ----
  // Tipo que ninguém conhece não some: vira aviso e sai com o texto como veio
  // (sem ícone), para quem confere ver. Nunca `return` calado.
  const canonicos = new Set<ExternalPackageType>();
  const desconhecidos: string[] = [];
  manifest.volumes.forEach(v => {
    const c = tipoCanonico(v.type);
    if (c) canonicos.add(c);
    else if (!desconhecidos.includes(v.type)) desconhecidos.push(v.type);
  });
  desconhecidos.forEach(t => console.warn(`  aviso: tipo de volume desconhecido "${t}" — sai sem ícone no gabarito`));
  const presentes: string[] = [...ORDEM_DO_GABARITO.filter(c => canonicos.has(c)), ...desconhecidos];
  const rotuloDe = (tipo: string) => (ROTULO_DA_EMBALAGEM as Record<string, string>)[tipo] ?? rotuloDaEmbalagem(tipo);
  const dimensaoDe = (tipo: string, reserva = '') => {
    const c = tipoCanonico(tipo) ?? (tipo in DIMENSOES ? tipo as ExternalPackageType : null);
    // A embalagem de espaguete cresce com a quantidade: o Resumo mostra as
    // medidas REAIS dos volumes (iguais, uma só; diferentes, todas).
    if (c === 'SPAGHETTI') {
      const medidas = [...new Set(manifest.volumes.filter(v => tipoCanonico(v.type) === 'SPAGHETTI')
        .map(v => v.dimensions).filter(Boolean))];
      if (medidas.length) return medidas.join(' / ');
    }
    return c ? DIMENSOES[c] : reserva;
  };

  // A tabela desce conforme o nº de embalagens; as fórmulas acompanham.
  const primeiraLinhaDados = 4 * presentes.length + 21;

  /*
    ---------------- cabeçalho ----------------

    A linha do título tem três caixas: TÍTULO | (marca da remessa) | LOGOTIPO.

    A do meio só existe quando a carga sai em duas remessas (linha 1: o professor
    viaja antes do aluno). Sem ela, os dois romaneios da mesma escola têm título e
    data iguais e só se distinguem lendo a tabela inteira.

    Ela tem coluna PRÓPRIA de propósito. A primeira versão escreveu a marca na
    mesma célula do logotipo, e imagem no .xlsx flutua ACIMA da célula: o
    logotipo cobria o texto. Aqui os dois ficam lado a lado.
  */
  const temMarca = Boolean(manifest.remessa);
  const fimTitulo = temMarca ? 9 : 10;

  mesclar(2, COL_INI, fimTitulo);
  const titulo = ws.getCell(2, COL_INI);
  titulo.value = `Romaneio de Expedição - Linha ${numeroDaLinha(manifest.linha)}/20${anoCurto}`;
  titulo.font = { name: FONTE, size: 20, bold: true };
  titulo.alignment = centro;
  bordear(2, COL_INI, fimTitulo);

  if (temMarca) {
    const marca = ws.getCell(2, 10);
    marca.value = manifest.remessa === 'Professor'
      ? `MATERIAL DO ${rotuloDoProfessor(manifest.volumes.flatMap(v => v.items)).toUpperCase()}`
      : 'MATERIAL DO ALUNO';
    marca.font = { name: FONTE, size: 11, bold: true };
    marca.alignment = centro;
    marca.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    bordear(2, 10, 10);
  }

  ws.mergeCells(2, 11, 2, 12);
  bordear(2, 11, 12);
  ws.getRow(2).height = 41.25;

  mesclar(3);
  const razao = ws.getCell(3, COL_INI);
  razao.value = 'MundoMaker Educação LTDA';
  razao.font = { name: FONTE, size: 10, bold: true };
  razao.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(3).height = 15.75;

  mesclar(4);
  const escola = ws.getCell(4, COL_INI);
  escola.value = manifest.schoolName;
  escola.font = { name: FONTE, size: 20, bold: true };
  escola.alignment = centro;
  bordear(4);
  ws.getRow(4).height = 27;

  mesclar(5);
  const data = ws.getCell(5, COL_INI);
  /*
    Fórmula, não texto — pedido da casa.

    No arquivo vai `TODAY()`, em inglês: é assim que o .xlsx guarda função, e o
    Excel em português mostra `HOJE()` sozinho. Escrever "HOJE()" aqui gravaria
    um nome que o Excel não reconhece e a célula abriria com erro.

    Consequência a conhecer: a célula passa a mostrar o dia em que o arquivo é
    ABERTO, não o dia em que o romaneio foi emitido. O `result` abaixo é o valor
    gravado, então quem abrir sem recalcular ainda vê a data da emissão.
  */
  const [dd, mm, aaaa] = (manifest.date || '').split('/');
  const dataEmissao = aaaa ? new Date(Number(aaaa), Number(mm) - 1, Number(dd)) : new Date();
  data.value = { formula: 'TODAY()', result: dataEmissao } as any;
  data.numFmt = 'dd/mm/yyyy';
  data.font = { name: FONTE, size: 11, bold: true };
  data.alignment = { horizontal: 'right', vertical: 'middle' };
  bordear(5);
  ws.getRow(5).height = 18.75;

  faixa(6, 'Resumo de Carga');
  // Fórmula COM o resultado gravado: quem abre sem recalcular (visualizador,
  // prévia de e-mail, script com ExcelJS) vê o número, não uma célula vazia.
  const pesoTotal = Math.round(manifest.volumes.flatMap(v => v.items)
    .reduce((s, i) => s + (i.totalWeight ?? 0), 0) * 1000) / 1000;
  par(7, 'Qnt. Volume', { formula: `MAX(B${primeiraLinhaDados}:B${ULTIMA_LINHA_DAS_FORMULAS})`,
    result: Math.max(0, ...manifest.volumes.map(numeroDoVolume)) }, '#,##0');
  par(8, 'Peso (KG)', { formula: `SUM(I${primeiraLinhaDados}:I${ULTIMA_LINHA_DAS_FORMULAS})`, result: pesoTotal }, '#,##0.000');

  faixa(10, 'Embalagens e Medidas C X L X A (CM)');
  let linha = 11;
  for (const tipo of presentes) {
    // O COUNTIF conta VOLUMES, não linhas: a coluna Caixa é mesclada por volume
    // e só a célula-mestre tem valor. Desfazer esse merge faz o resumo contar errado.
    const quantos = manifest.volumes.filter(v =>
      (tipoCanonico(v.type) ?? v.type) === tipo).length;
    par(linha, 'Tipo:', rotuloDe(tipo));
    par(linha + 1, 'Unidade:',
      { formula: `COUNTIF(C${primeiraLinhaDados}:C${ULTIMA_LINHA_DAS_FORMULAS},"*${rotuloDe(tipo)}*")`, result: quantos }, '#,##0');
    par(linha + 2, 'Tamanho:', dimensaoDe(tipo));
    linha += 4;
  }

  // ---------------- gabarito ----------------
  const linhaGabarito = linhaDoGabarito(presentes.length);
  faixa(linhaGabarito, 'Gabarito das caixas');
  ws.getRow(linhaGabarito + 1).height = 22;
  // A linha acompanha a altura do desenho (1 px = 0,75 pt) mais uma folga de
  // 6 px. Estava fixa em 84,75 pt = 113 px para imagens de 118: elas vazavam
  // para a linha de baixo, e é por isso que o gabarito parecia desalinhado.
  ws.getRow(linhaGabarito + 2).height = (ALTURA_ICONE + 6) * 0.75;
  ws.getRow(linhaGabarito + 3).height = 21;

  presentes.forEach((tipo, i) => {
    const colunasPorGrupo = presentes.length <= 3 ? 3 : 2;
    const c1 = COL_INI + i * colunasPorGrupo;
    ws.mergeCells(linhaGabarito + 1, c1, linhaGabarito + 1, c1 + colunasPorGrupo - 1);
    const rotulo = ws.getCell(linhaGabarito + 1, c1);
    rotulo.value = rotuloDe(tipo);
    rotulo.font = { name: FONTE, size: 14, bold: true };
    rotulo.alignment = centro;

    if (!(tipo in TIPOS)) return;   // desconhecido: já avisado acima
    const canon = tipo as ExternalPackageType;
    const base64 = ICONES_XLSX[TIPOS[canon].icone];
    if (!base64) {
      console.warn(`  aviso: ícone ausente para ${tipo} (${TIPOS[canon].icone})`);
      return;
    }

    /*
      Posição em EMU explícito, não em fração de coluna.

      `tl: { col: 1.889 }` parecia centrar, e não centrava: o ExcelJS converte a
      parte fracionária pelo próprio modelo de largura, e os 88 px pedidos
      viravam 13 px no arquivo. O desenho ficava 76 px à esquerda do centro do
      grupo. Com `nativeColOff` em EMU (1 px = 9525) o deslocamento é
      exatamente o calculado. NÃO troque por twoCellAnchor nem por fração.

      Imagem do gabarito NUNCA é injetada por pós-processamento: se faltar
      ícone, o defeito é o tipo do volume (`tipoCanonico`), não esta conta.
    */
    const p = posicaoDoIcone(canon, i, presentes.length);
    const id = wb.addImage({ base64, extension: 'png' });
    ws.addImage(id, {
      tl: {
        nativeCol: p.nativeCol,
        nativeColOff: p.colOffPx * EMU_POR_PX,
        nativeRow: p.nativeRow,
        nativeRowOff: p.rowOffPx * EMU_POR_PX
      } as any,
      ext: { width: p.largura, height: p.altura },
      editAs: 'oneCell'
    });
  });

  /*
    O logotipo tem de caber DENTRO da linha 2, senão sai cortado.

    Ele era desenhado no tamanho nativo do arquivo, 140 × 60 px, numa linha de
    41,25 pt = 55 px, começando 6 px abaixo do topo: terminava 11 px depois da
    borda de baixo e a marca saía decepada no papel. Imagem no .xlsx flutua, não
    é conteúdo de célula — ninguém a ajusta por você.

    Agora a altura sai da ALTURA DA LINHA e a largura vem da proporção do
    arquivo, então trocar o logotipo ou a altura da linha não volta a cortar.
  */
  if (ICONES_XLSX['logo.png']) {
    const id = wb.addImage({ base64: ICONES_XLSX['logo.png'], extension: 'png' });
    const PROPORCAO_LOGO = 140 / 60;
    const alturaLinha2 = Math.round(41.25 * 96 / 72);      // pt -> px
    const margem = 4;
    const altura = alturaLinha2 - margem * 2;
    const largura = Math.round(altura * PROPORCAO_LOGO);
    const larguraCaixa = larguraPx(11) + larguraPx(12);    // K + L, onde ele mora
    const recuo = Math.max(0, Math.round((larguraCaixa - largura) / 2));
    ws.addImage(id, {
      tl: { nativeCol: 10, nativeColOff: recuo * EMU_POR_PX, nativeRow: 1, nativeRowOff: margem * EMU_POR_PX } as any,
      ext: { width: largura, height: altura }
    });
  }

  faixa(4 * presentes.length + 17, 'Relação de Projetos e quantidades', 11);

  // ---------------- tabela ----------------
  let atual = primeiraLinhaDados;
  const blocos = blocosDoRomaneio(manifest.volumes);

  for (const [tituloBloco, volumes] of blocos) {
    mesclar(atual);
    const cel = ws.getCell(atual, COL_INI);
    cel.value = tituloBloco;
    cel.font = { name: FONTE, size: 14, bold: true };
    cel.alignment = centro;
    bordear(atual);
    ws.getRow(atual).height = 18.75;
    atual++;

    CABECALHO.forEach((texto, i) => {
      const c = ws.getCell(atual, COL_INI + i);
      c.value = texto;
      c.font = { name: FONTE, size: 11, bold: true };
      c.alignment = centro;
      c.border = grade(COL_INI + i);
    });
    ws.getRow(atual).height = 30;
    atual++;

    for (const vol of volumes) {
      const primeira = atual;

      /*
        Volume cujo conteúdo vai em VARIANTES é UM pacote com tipos diferentes
        dentro — o saco do espaguete, com furo e sem furo. A QNT vira
        "1 (pacote com 76)", escrita UMA vez e mesclada nas linhas, e a
        quantidade de cada tipo vai no nome do produto. Escrever
        "1 (pacote com 38 com furo + 38 sem furo)" numa célula só precisaria de
        40 caracteres numa coluna de 22.
      */
      const ehEmbalagemDeEspaguete = tipoCanonico(vol.type) === 'SPAGHETTI';
      const temVariante = !ehEmbalagemDeEspaguete && vol.items.some(i => i.variante);
      const totalNoPacote = temVariante
        ? vol.items.reduce((s, i) => s + (i.bundleSize ?? i.quantity), 0) : 0;

      const itensDoPapel = ehEmbalagemDeEspaguete ? vol.items.slice(0, 1) : vol.items;
      const unica = ehEmbalagemDeEspaguete ? linhaUnicaDoEspaguete(vol.items, vol.category) : null;
      for (const item of itensDoPapel) {
        const qnt = unica ? 1 : temVariante
          ? null   // escrita uma vez só, mesclada, logo abaixo
          : quantidadeNoRomaneio(item);
        let rotuloDestino: string | undefined;
        try { rotuloDestino = item.targetYearKey ? parseSchoolYear(item.targetYearKey).label : undefined; }
        catch { rotuloDestino = undefined; }
        const nomeBase = nomeDoProdutoNoRomaneio(item.product, rotuloDestino);
        const nome = item.variante && !unica
          ? nomeComVariante(nomeBase, item.bundleSize ?? item.quantity, item.variante)
          : nomeBase;
        const valores = [
          null, null, null,
          `${prefixo} ${nome}`,
          unica && unica.destinos.length > 1
            ? unica.destino
            : papelDoDestino(item.destination || vol.category, rotuloDoProfessor(vol.items)),
          categoriaDaCaixa(item.product),
          qnt,
          unica ? unica.peso : item.totalWeight,
          item.product.boxNumber ? `Caixa ${item.product.boxNumber}` : '',
          unica
            ? unica.relacao
            : formatarRelacao(item.product.ratio, item.destination || vol.category, item.product.professorChamadoDe, item.product.relacaoFixa,
                item.product.packagingType === 'Espaguete' ? undefined : item.bundleSize),
          unica ? unica.check : null
        ];
        valores.forEach((v, i) => {
          const c = ws.getCell(atual, COL_INI + i);
          if (v !== null) c.value = v as any;
          c.font = { name: FONTE, size: 11 };
          c.alignment = centro;
          c.border = grade(COL_INI + i);
        });
        ws.getCell(atual, COL_INI + 7).numFmt = '#,##0.000';
        if (unica) {
          // Relação em duas linhas e o Check com o nº real de espaguetes.
          ws.getCell(atual, COL_INI + 9).alignment = { ...centro, wrapText: true };
          ws.getCell(atual, COL_INI + 10).alignment = { ...centro, wrapText: true };
        }
        ws.getRow(atual).height = unica ? 30 : 15;
        atual++;
      }
      const ultima = atual - 1;
      const fixos: [number, any][] = [
        [0, numeroDoVolume(vol)],
        [1, rotuloDaEmbalagem(vol.type)],
        [2, ehEmbalagemDeEspaguete ? vol.dimensions : dimensaoDe(vol.type, vol.dimensions)],
        // A QNT entra aqui só quando o volume é UM pacote com variantes dentro:
        // assim ela é escrita uma vez e mesclada, como as três de cima.
        ...(temVariante ? [[6, textoDoPacote(totalNoPacote)] as [number, any]] : [])
      ];
      for (const [desloc, valor] of fixos) {
        const col = COL_INI + desloc;
        const c = ws.getCell(primeira, col);
        c.value = valor;
        c.font = { name: FONTE, size: 11 };
        c.alignment = centro;
        c.border = grade(col);
        if (desloc === 0) c.numFmt = '#,##0';
        if (ultima > primeira) {
          ws.mergeCells(primeira, col, ultima, col);
          for (let r = primeira; r <= ultima; r++) ws.getCell(r, col).border = grade(col);
        }
      }
    }
    atual += 2;
  }

  // ---------------- assinaturas ----------------
  atual++;
  faixa(atual, 'ASSINATURAS');
  atual += 2;

  const blocosAssinatura: [string, string[]][] = [
    ['CONFERENTE DO FRETE:', ['Nome:', 'RG:', 'Empresa:', 'Cargo:']],
    ['TESTEMUNHA: Conferente MundoMaker', ['Nome:', 'RG:', 'Empresa:']],
    ['CONFERENTE ESCOLA:', ['Nome:', 'RG:', 'Empresa:', 'Cargo:']]
  ];

  for (const [tituloBloco, campos] of blocosAssinatura) {
    ws.mergeCells(atual, COL_INI, atual, COL_INI + 3);
    const t = ws.getCell(atual, COL_INI);
    t.value = tituloBloco;
    t.font = { name: FONTE, size: 11, bold: true, color: { argb: 'FF008000' } };
    t.alignment = { horizontal: 'left', vertical: 'middle' };
    atual++;

    for (const campo of campos) {
      const rot = ws.getCell(atual, COL_INI);
      rot.value = campo;
      rot.font = { name: FONTE, size: 11, bold: true };
      rot.alignment = { horizontal: 'left', vertical: 'middle' };
      ws.mergeCells(atual, COL_INI + 1, atual, COL_INI + 7);
      for (let c = COL_INI + 1; c <= COL_INI + 7; c++) {
        ws.getCell(atual, c).border = { bottom: MED };
      }
      ws.getRow(atual).height = 18.75;
      atual++;
    }
    atual += 2;
    ws.mergeCells(atual, COL_INI + 1, atual, COL_INI + 7);
    const ass = ws.getCell(atual, COL_INI + 1);
    ass.value = 'Assinatura';
    ass.font = { name: FONTE, size: 9, bold: true };
    ass.alignment = { horizontal: 'center', vertical: 'top' };
    for (let c = COL_INI + 1; c <= COL_INI + 7; c++) {
      ws.getCell(atual, c).border = { top: MED };
    }
    atual += 3;
  }

  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    printArea: `B1:L${atual}`
  };

  return wb;
}

function numeroDoVolume(vol: Volume): number {
  const bruto = String(vol.volumeNumber);
  const n = parseInt(bruto.split('/')[0] || '0', 10);
  return Number.isFinite(n) ? n : 0;
}

