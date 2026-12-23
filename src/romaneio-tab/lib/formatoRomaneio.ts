/*
 * GERADO por scripts/exportar-aba.mjs do Gerador de Romaneio — NÃO EDITE.
 * Fonte: src/lib/formatoRomaneio.ts
 * Mudança aqui some na próxima geração. Mude lá e gere de novo.
 */
/**
 * Como o romaneio ESCREVE as coisas. Uma regra, um lugar.
 *
 * Existia duplicado: a tela tinha a conta de grupos e o `.xlsx` do CLI não, e o
 * mesmo romaneio saía "1 x 5 Grupos" no papel e "1x 20 Alunos" na planilha.
 * Quem confere na doca lê os dois e vê contradição.
 */

import { EXTERNAL_PACKAGES, ExternalPackageType } from '../types';

/**
 * O tipo CANÔNICO de um volume, escrito como vier.
 *
 * `EXTERNAL_PACKAGES` tem dois nomes por embalagem (`label` e `countFilter`), e
 * cada ponto do sistema gravava um: o motor grava "Caixa Coletiva" e "Embalagem
 * Espaguete", mas "Tubo" e "Caixa Plástica"; o select da tela gravava
 * "Espaguete" e "Embalagem"; um script de remontagem gravou "Caixa Tubo". O
 * exportador indexava pelo texto e, com um nome que não conhecia, **pulava o
 * ícone do gabarito calado** — a "foto bugada" do espaguete e do tubo — e ainda
 * escrevia a coluna Caixa e o COUNTIF com o texto errado.
 *
 * Todo mundo que precisa saber "que embalagem é esta" passa por aqui.
 * Desconhecido devolve `null`: quem chama decide o barulho, nunca o silêncio.
 */
export function tipoCanonico(tipo: string | undefined | null): ExternalPackageType | null {
  const t = (tipo || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!t) return null;
  if (/coletiva/.test(t)) return 'COLLECTIVE';
  if (/tubo/.test(t) && !/espaguete/.test(t)) return 'TUBE';
  if (/espaguete|^embalagem$/.test(t)) return 'SPAGHETTI';
  if (/plastica/.test(t)) return 'PLASTIC_BOX';
  return null;
}

/** O que a coluna Caixa e o gabarito escrevem para cada embalagem. */
export const ROTULO_DA_EMBALAGEM: Record<ExternalPackageType, string> = {
  COLLECTIVE: EXTERNAL_PACKAGES.COLLECTIVE.countFilter,   // "Coletiva"
  TUBE: EXTERNAL_PACKAGES.TUBE.countFilter,               // "Tubo"
  PLASTIC_BOX: 'Caixa plástica',
  SPAGHETTI: 'Embalagem'                                  // o papel nunca diz "Espaguete" (casa, 16/12/2026)
};

/** Rótulo da embalagem; tipo desconhecido sai como veio, para ninguém deixar de ver. */
export const rotuloDaEmbalagem = (tipo: string): string => {
  const c = tipoCanonico(tipo);
  return c ? ROTULO_DA_EMBALAGEM[c] : tipo;
};

/**
 * Só o NÚMERO da linha, venha ele como vier.
 *
 * O CLI passa `"3"` e o app passa `"Linha 1"` — o mesmo campo, dois formatos.
 * O título do `.xlsx` montava "Linha " + o campo, e todo romaneio gerado pelo
 * app saía **"Linha Linha 1"**. Quem escreve o título não pode supor o formato
 * de quem preenche: extrai o dígito e pronto.
 */
export function numeroDaLinha(linha: string | undefined): string {
  // O PRIMEIRO número: "Linha 1/2027" é a linha 1, não a 12027.
  return ((linha || '').match(/\d+/) || ['3'])[0];
}

/**
 * O ANO DA LINHA — o "2027" de `Linha 1/2027` e de `(L1.27)`.
 *
 * Não é o ano em que o documento foi emitido. O material da linha 2027 é
 * despachado ao longo de 2026, e o romaneio saía dizendo `Linha 1/2026` porque
 * o ano vinha da data de emissão. Estava errado desde o começo: o planejamento
 * sempre se chamou "Linhas 2027".
 *
 * Decisão da casa em 18/09/2026: **constante**, não campo de tela nem conta
 * automática. Trocar aqui muda o app e o CLI juntos.
 *
 * O preço dessa escolha é alguém precisar lembrar de virar para 2028. Há um
 * teste (`o ano da linha não pode estar no passado`) que passa a falhar quando o
 * relógio ultrapassa este valor — é o aviso que a constante sozinha não dá.
 */
export const ANO_DA_LINHA = 2027;

/** Os dois últimos dígitos, que é como o romaneio escreve: `/27`, `(L1.27)`. */
export const anoDaLinhaCurto = (): string => String(ANO_DA_LINHA).slice(-2);

/**
 * O prefixo de série no nome do produto é a série de DESTINO, não a do catálogo.
 *
 * "Dinossauros" é o nome do projeto; "1º Ano - Dinossauros" é o mesmo projeto
 * indo para o 1º ano. Mandado para o 3º, tem de sair "3º Ano - Dinossauros".
 *
 * O `.xlsx` imprimia `product.name` cru, que carrega o ano do CATÁLOGO. No Arqui
 * isso produzia duas linhas idênticas no mesmo volume — "2º Ano - Introdutório -
 * Cola quente" onze vezes e mais uma —, sendo que as onze vão para o 2º ano e a
 * outra para o 4º. Quem confere na doca não tinha como separar.
 *
 * Só TROCA o prefixo: nome sem prefixo de ano sai intacto, e o rótulo vem de
 * `parseSchoolYear().label`, o mesmo que escreve a faixa do volume — para a
 * linha e a faixa nunca discordarem.
 */
// Aceita as duas grafias: a do catálogo ("EI - ", "5º Ano - ") e a que o próprio
// documento imprime ("Educação Infantil - ", "1º Ensino Médio - "). Sem a
// segunda, renomear um item já renomeado empilharia dois prefixos de série.
const PREFIXO_DE_ANO =
  /^(?:E\.?I\.?|Educa[çc][ãa]o Infantil|\d+\s*[º°ª]\s*(?:Ano|S[ée]rie|Ensino M[ée]dio|E\.?M\.?)|Ensino Infantil(?: I| II| III)?)\s*[-–]\s*/i;

/**
 * O nome do produto carrega SÓ o nome do projeto.
 *
 * "Introdutório" e "Complementar" saem dele: os dois já aparecem na coluna
 * Tipo, e repetir no nome é dizer a mesma coisa duas vezes na mesma linha —
 * `4º Ano - Locomotiva - Complementar` com Tipo "Complementar" ao lado.
 *
 * O `.xlsx` e a tela divergiam nisto: a tela já apagava "- Complementar" do
 * nome e a planilha não. Mesma carga, dois papéis diferentes.
 */
const soONomeDoProjeto = (s: string) => s
  .replace(/\bIntrodut[óo]rio\s*[-–]\s*/gi, '')
  .replace(/\s*[-–]\s*Complementar\s*$/i, '')
  .replace(/\s*\(Material do Professor\)\s*$/i, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

/**
 * A categoria da caixa, como sai na coluna Tipo.
 *
 * Introdutório ocupa o lugar de "Base" — nenhum introdutório tem complementar,
 * então não se perde nada. Vem do campo `introdutorio` do catálogo e não do
 * nome: só os nomes em português trazem a palavra, e pelo nome o mesmo projeto
 * sairia com categorias diferentes em português e em inglês.
 */
export function categoriaDaCaixa(
  produto: { type?: string; introdutorio?: boolean } | undefined
): string {
  if (!produto) return 'Base';
  if (produto.type === 'Complementar') return 'Complementar';
  if (produto.introdutorio) return 'Introdutório';
  return 'Base';
}

/**
 * A série no NOME do projeto sai curta.
 *
 * `parseSchoolYear().label` diz "Educação Infantil", que é o certo para a FAIXA
 * do volume — ali é título e cabe. Dentro do nome do produto ele empurrava a
 * coluna: "Educação Infantil - Intro - Nosso Primeiro Atelie". A casa pediu
 * "EI". A faixa continua por extenso; quem encurta é só o nome.
 */
const ROTULO_CURTO: Record<string, string> = {
  'Educação Infantil': 'EI'
};

/** "1º Ensino Médio" -> "1º EM", pelo mesmo motivo. */
const encurtarSerie = (rotulo: string): string =>
  ROTULO_CURTO[rotulo] ?? rotulo.replace(/^(\d+\s*[º°ª])\s*Ensino M[ée]dio$/i, '$1 EM');

export function nomeComSerieDeDestino(
  nomeDoCatalogo: string,
  rotuloDeDestino: string | undefined
): string {
  if (!nomeDoCatalogo) return nomeDoCatalogo;
  if (!rotuloDeDestino) return soONomeDoProjeto(nomeDoCatalogo);
  const semAno = nomeDoCatalogo.replace(PREFIXO_DE_ANO, '').trim();
  if (semAno === nomeDoCatalogo || !semAno) return soONomeDoProjeto(nomeDoCatalogo);
  return soONomeDoProjeto(`${encurtarSerie(rotuloDeDestino)} - ${semAno}`);
}

/**
 * O nome que o romaneio imprime para um PRODUTO (tela, CLI e .xlsx).
 *
 * Regra geral: `nomeComSerieDeDestino`. Exceção por CATÁLOGO, nunca por nome:
 * - `nomeNoRomaneio` — texto impresso como está, sem série nenhuma;
 * - `semSerieNoNome` (ou `semSerie`) — o nome do catálogo sem o prefixo de série.
 * É o caso do Suporte de cola quente, que sai só "Suporte de Cola Quente": ele
 * atende a mesa, não uma série, e o "2º Ano" do cadastro é só onde ele mora no
 * catálogo. O prefixo do documento, `(L1.27)`, continua — quem põe é o chamador.
 */
export function nomeDoProdutoNoRomaneio(
  produto: { name: string; nomeNoRomaneio?: string; semSerieNoNome?: boolean; semSerie?: boolean },
  rotuloDeDestino: string | undefined
): string {
  if (produto.nomeNoRomaneio) return produto.nomeNoRomaneio;
  if (produto.semSerieNoNome || produto.semSerie) return soONomeDoProjeto(produto.name.replace(PREFIXO_DE_ANO, '').trim());
  return nomeComSerieDeDestino(produto.name, rotuloDeDestino);
}

/**
 * A QNT conta UNIDADES (e não caixas) quando a relação é fixa por unidade.
 *
 * O Suporte de cola quente tem relação fixa "1 x Mesa": um suporte, uma mesa.
 * Se a QNT dissesse caixas (1 caixa de 4), o papel leria "1 ... 1 x Mesa" e
 * pareceria um suporte só. Relação fixa NÃO se multiplica, então a QNT tem de
 * dizer quantos são de verdade: 4, 2, 12. `qntEmUnidades` no catálogo força a
 * regra explicitamente; sem ele, vale a dedução pela `relacaoFixa`.
 */
export const qntEmUnidades = (
  produto: { relacaoFixa?: string; qntEmUnidades?: boolean } | undefined
): boolean => !!produto && (produto.qntEmUnidades ?? Boolean(produto.relacaoFixa));

/**
 * A coluna QNT. Sempre o número que bate com o que está na doca:
 *
 * - caixa comum: o número de caixas;
 * - caixa com vários kits (Cola quente, Circuitos Elétricos e gêmeos): o número
 *   de CAIXAS — quantos kits há dentro vai na RELAÇÃO (`1 x 5 Grupos`,
 *   `1 x 2 Professores`). Decisão da casa em 15/12/2026;
 * - `porUnidade` (relação fixa, hoje o Suporte de cola quente — ver
 *   `qntEmUnidades`): o número de UNIDADES, quantidade × bundleSize. A caixa
 *   de 4 suportes sai 4, a de 2 sai 2. Nunca 1;
 * - espaguete SEM variantes (só a tela usa este ramo): `1 (embalagem com N)`.
 *   No .xlsx o espaguete tem variantes e sai `textoDoPacote`, mesclado.
 */
export function formatarQuantidade(
  quantidade: number | string,
  bundleSize: number | undefined,
  embalagem?: string,
  porUnidade?: boolean
): number | string {
  if (!bundleSize || bundleSize <= 1) return quantidade;
  if (porUnidade) return Number(quantidade) * bundleSize;
  if (embalagem !== 'Espaguete') return quantidade;
  return `${quantidade} (embalagem com ${bundleSize})`;
}

/**
 * A QNT de UMA LINHA do romaneio, a partir do item — a mesma para a tela, o PDF
 * e o .xlsx.
 *
 * Existe porque cada saída chamava `formatarQuantidade` com os seus próprios
 * argumentos, e a tela esqueceu o `qntEmUnidades`: o .xlsx dizia 4 suportes e a
 * tela dizia 1 (uma caixa), contra a regra "suporte nunca sai com QNT 1".
 * `bundleSizeDoNome` é só para romaneio antigo, gravado antes do campo existir.
 */
export function quantidadeNoRomaneio(
  item: {
    quantity: number | string;
    bundleSize?: number;
    product: { packagingType?: string; relacaoFixa?: string; qntEmUnidades?: boolean };
  },
  bundleSizeDoNome?: number
): number | string {
  return formatarQuantidade(
    item.quantity, item.bundleSize || bundleSizeDoNome, item.product.packagingType, qntEmUnidades(item.product)
  );
}

/**
 * A QNT de um volume cujo conteúdo vai em VARIANTES.
 *
 * É **um** pacote, com tipos diferentes dentro. A célula é escrita uma vez só e
 * mesclada nas linhas das variantes — como já acontece com Volume, Caixa e
 * Dimensão —, então o papel diz "1 pacote" uma vez e cada linha detalha o que
 * há dentro.
 *
 * O texto que a casa queria, `1 (pacote com 38 com furo + 38 sem furo)`, tem 40
 * caracteres numa coluna de 22: só caberia alargando a QNT em 18 e encolhendo a
 * página inteira na impressão. Dividir a informação entre a QNT e o nome do
 * produto diz a mesma coisa e cabe.
 */
export const textoDoPacote = (totalDeUnidades: number): string =>
  `1 (pacote com ${totalDeUnidades})`;

/**
 * O nome do produto numa linha de variante: `5º Ano - Nossa Água — 38 com furo`.
 *
 * A quantidade mora aqui, e não na QNT, porque a QNT está dizendo o PACOTE.
 */
export const nomeComVariante = (nome: string, quantas: number, variante: string): string =>
  `${nome} — ${quantas} ${variante}`;

/**
 * A embalagem do espaguete no papel: UMA linha, QNT 1 (decisão da casa,
 * 16/12/2026). Aluno e professor viajam juntos; o volume guarda os itens por
 * destino e variante (a auditoria confere assim), e quem escreve o papel — o
 * .xlsx e a tela — chama esta função para a linha única.
 *
 * - `relacao`: duas linhas na célula, uma por destino, com o nº de espaguetes
 *   por base na frente — `2 x 4 Alunos` / `2 x Professor`;
 * - `check`: quantos espaguetes há de verdade, já que a QNT diz 1:
 *   `20 espaguetes (18 aluno + 2 prof.)`.
 */
type ItemDeEspaguete = {
  destination?: string; bundleSize?: number; quantity?: number | string; variante?: string; totalWeight?: number;
  product: { ratio?: string; professorChamadoDe?: string; relacaoFixa?: string; boxNumber?: string };
};
export function linhaUnicaDoEspaguete(
  itens: ItemDeEspaguete[], categoriaDoVolume?: string
): { destinos: string[]; destino: string; total: number; porDestino: Record<string, number>; peso: number; relacao: string; check: string } {
  const unidades = (i: ItemDeEspaguete) => (i.bundleSize ?? 1) * (Number(i.quantity) || 1);
  const porDestino: Record<string, number> = {};
  for (const i of itens) {
    const d = i.destination || categoriaDoVolume || 'Aluno';
    porDestino[d] = (porDestino[d] || 0) + unidades(i);
  }
  const destinos = ['Aluno', 'Professor'].filter(d => porDestino[d]);
  const total = destinos.reduce((s, d) => s + porDestino[d], 0);
  const variantes = new Set(itens.map(i => i.variante).filter(Boolean));
  const porBase = variantes.size > 1 ? variantes.size : 2;
  const comPorBase = (texto: string) => texto.replace(/^\d+\s*x\s*/i, `${porBase} x `);
  const relacao = destinos.map(d => {
    const ref = itens.find(i => (i.destination || categoriaDoVolume) === d) ?? itens[0];
    return comPorBase(formatarRelacao(ref.product.ratio, d, ref.product.professorChamadoDe, ref.product.relacaoFixa));
  }).join('\n');
  const partes = destinos.map(d => `${porDestino[d]} ${d === 'Aluno' ? 'aluno' : 'prof.'}`);
  const check = destinos.length > 1 ? `${total} espaguetes (${partes.join(' + ')})` : `${total} espaguetes`;
  const destino = destinos.length > 1 ? 'Aluno e Professor' : (destinos[0] || categoriaDoVolume || 'Aluno');
  const peso = Number(itens.reduce((s, i) => s + (i.totalWeight || 0), 0).toFixed(3));
  return { destinos, destino, total, porDestino, peso, relacao, check };
}

/**
 * Como o papel chama quem recebe o material do professor.
 *
 * Vem do catálogo (`professorChamadoDe`): no Maker Lab Class é "Mediador".
 * Para um conjunto de itens — uma seção, um volume, uma remessa — só vale o
 * nome especial se TODOS os itens do professor concordam; com mistura, o papel
 * volta a dizer "Professor", que é a palavra de quem despacha.
 */
export function rotuloDoProfessor(
  itens: Array<{ product?: { professorChamadoDe?: string }; destination?: string }>
): string {
  const doProfessor = itens.filter(i => i.destination === 'Professor' || i.destination === undefined);
  const nomes = new Set(doProfessor.map(i => i.product?.professorChamadoDe || 'Professor'));
  return nomes.size === 1 ? Array.from(nomes)[0] : 'Professor';
}

/**
 * A coluna RELAÇÃO.
 *
 * A unidade de trabalho é o GRUPO de 4 alunos. Por isso:
 *
 *   4 alunos   -> "1x 4 Alunos"      (uma base atende um grupo)
 *   20 alunos  -> "1 x 5 Grupos"
 *   28 alunos  -> "1 x 7 Grupos"
 *
 * **Acima de 4 alunos NUNCA sai em alunos.** Foi pedido explicitamente: "1x 20
 * Alunos" não pode aparecer de forma alguma. Só a relação de 4 — as bases e os
 * complementares que atendem um grupo — fica em alunos.
 *
 * Se um dia entrar no catálogo um valor que não seja múltiplo de 4 (10 alunos,
 * digamos), arredonda para cima: 3 grupos cobrem 10 alunos, e 2 não. Melhor
 * sobrar material do que faltar — e continua sem escrever "alunos".
 *
 * **A Sala Maker tem UMA grafia no papel: `1x Sala Maker`.** O catálogo trazia
 * duas para a mesma coisa — `1 por sala` na Ilha Mágica e no Enigma, `1x Sala
 * maker` no Nascer do sol e nos Três Porquinhos —, e o romaneio imprimia as duas
 * como vinham: `1x Sala` num projeto e `1x Sala maker` no outro, no mesmo papel.
 * Quem confere na doca lê os dois e não sabe se são a mesma relação.
 * A normalização mora AQUI, e não no catálogo, para que grafia nova que alguém
 * cadastre amanhã já saia certa sem ninguém lembrar de conferir.
 */
const SALA_MAKER = /^1\s*(?:x|por)?\s*sala(\s+maker)?$/i;

export function formatarRelacao(
  bruto: string | undefined, destino?: string, papel: string = 'Professor', fixa?: string,
  kitsNaCaixa?: number
): string {
  if (fixa) {
    // Relação FIXA (hoje "1 x Mesa", o suporte de cola quente): sai sempre igual,
    // seja quantos forem na caixa — quem diz quantos é a QNT, em unidades
    // (`qntEmUnidades`). O antigo "1 x 4 Mesas" foi recusado pela casa (dez/2026).
    // A grafia é normalizada para "1 x ...", com ou sem espaço no cadastro.
    return fixa.trim().replace(/^1\s*x\s*/i, '1 x ');
  }
  const varios = !!kitsNaCaixa && kitsNaCaixa > 1;
  // Caixa com N kits atende N vezes o que um kit atende: `1 x 2 Professores`.
  if (destino === 'Professor') return varios ? `1 x ${kitsNaCaixa} ${papel}es` : `1x ${papel}`;
  if (!bruto) return '';
  if (SALA_MAKER.test(bruto.trim())) return '1x Sala Maker';

  const limpo = bruto.trim()
    .replace(/^1\s*por\s+turma$/i, '1x Turma')
    .replace(/^1\s*por\s+escola$/i, '1x Escola')
    .replace(/^1\s*por\s+sala$/i, '1x Sala');

  // "1 por 6 Grupos" -> "1 x 6 Grupos". Sem isto virava "1x 1 por 6 Grupos".
  const porGrupos = limpo.match(/^1\s*(?:por|x)\s+(\d+)\s+grupos?$/i);
  if (porGrupos) return `1 x ${parseInt(porGrupos[1], 10) * (varios ? kitsNaCaixa! : 1)} Grupos`;

  const alunos = limpo.match(/^(\d+)\s*alunos?$/i);
  if (alunos) {
    const n = parseInt(alunos[1], 10) * (varios ? kitsNaCaixa! : 1);
    return n > 4 ? `1 x ${Math.ceil(n / 4)} Grupos` : `1x ${n} Alunos`;
  }

  if (/^1\s*x/i.test(limpo)) return limpo;
  return '1x ' + limpo.replace(/\balunos\b/i, 'Alunos').replace(/\bsala\b/i, 'Sala');
}

/**
 * O que a coluna DESTINO imprime. Segue o VOLUME, não o produto: "Professor"
 * vira "Mediador" só quando todo o material do professor daquele volume é de
 * mediador (`rotuloDoProfessor`). Misturado com material comum, fica
 * "Professor". A RELAÇÃO é outra coluna e diz "1x Mediador" sempre.
 */
export const papelDoDestino = (destino: string | undefined, rotuloDoVolume: string): string =>
  destino === 'Professor' ? rotuloDoVolume : (destino ?? '');

/**
 * As seções do romaneio (tela, PDF e .xlsx): trechos SEGUIDOS de volumes com o
 * mesmo título, NA ORDEM DA NUMERAÇÃO do motor. Aluno pelo rótulo da série do
 * volume; professor por "Material do professor" / "do mediador".
 *
 * A tela agrupava por série num dicionário e reordenava as seções e o professor
 * por conta própria (série do cabeçalho, depois "Embalagem" antes de "Coletiva"):
 * o Parthenon mostrava o Tubo do professor antes da Coletiva, e o espaguete do
 * aluno antes da coletiva mista da série — com o motor numerando certo. Agora a
 * ordem é uma só, a do motor, e quem quiser outra ordem muda o motor.
 *
 * `tituloDoAluno` existe para a tela, que respeita a série escrita à mão.
 */
export function blocosDoRomaneio<V extends { category?: string; year: string; items: Array<{ product?: { professorChamadoDe?: string }; destination?: string }> }>(
  volumes: V[],
  tituloDoAluno: (v: V) => string = v => v.year
): Array<[string, V[]]> {
  const blocos: Array<[string, V[]]> = [];
  for (const vol of volumes) {
    const titulo = vol.category === 'Professor'
      ? `Material do ${rotuloDoProfessor(vol.items).toLowerCase()}`
      : tituloDoAluno(vol);
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo[0] === titulo) ultimo[1].push(vol);
    else blocos.push([titulo, [vol]]);
  }
  return blocos;
}
