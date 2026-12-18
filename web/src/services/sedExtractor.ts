import type {
  AlunoListaPilotoDrive,
  AlunoRelatorioSed,
  ComparacaoTurmaPiloto,
  MudancaDetectadaPiloto,
  RegistroExtraPiloto,
  RegistroRmAnoAnterior,
  TurmaListaPilotoDrive,
  TurmaRelatorioSed
} from '../types/sbf';

export function removerAcentos(texto: string): string {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizarNomeAluno(nome: string): string {
  return removerAcentos(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizarSituacaoEscolar(sit: string): string {
  const limpo = removerAcentos(sit).toUpperCase().replace(/[^A-Z]/g, '');
  if (!limpo || limpo === 'ATIVO' || limpo === 'MATRICULADO' || limpo === 'FREQUENTE') {
    return 'ATIVO';
  }
  if (limpo === 'TR' || limpo === 'TRAN' || limpo === 'TRANSF' || limpo === 'TRANSFERIDO') {
    return 'TRAN';
  }
  if (limpo === 'BXTR' || limpo === 'BAIXATRANSF' || limpo === 'BAIXATRANSFERENCIA') {
    return 'BXTR';
  }
  if (limpo === 'NCOM' || limpo === 'NCON' || limpo === 'NAOCOMPARECIMENTO') {
    return 'NCOM';
  }
  if (limpo === 'REMA' || limpo === 'REM' || limpo === 'REMANEJADO' || limpo === 'REMANEJAMENTO') {
    return 'REMA';
  }
  if (limpo === 'CEDE' || limpo === 'CESSAO' || limpo === 'DESISTENCIA') {
    return 'CEDE';
  }
  if (limpo === 'ABAN' || limpo === 'ABANDONO') {
    return 'ABAN';
  }
  return limpo;
}

export function obterRotuloSituacao(sigla: string): string {
  const s = normalizarSituacaoEscolar(sigla);
  switch (s) {
    case 'ATIVO':
      return 'ATIVO (Matriculado)';
    case 'BXTR':
      return 'BXTR (Baixa por Transferência)';
    case 'TRAN':
      return 'TRAN (Transferido)';
    case 'NCOM':
      return 'NCOM (Não Comparecimento)';
    case 'REMA':
      return 'REMA (Remanejado)';
    case 'CEDE':
      return 'CEDE (Cessão por Desistência)';
    case 'ABAN':
      return 'ABAN (Abandono)';
    default:
      return s;
  }
}

export function extrairDiaMesCurto(dataStr: string): string {
  const limpo = String(dataStr || '').trim();
  if (!limpo) return '';
  const m = limpo.match(/(\d{1,2})\/(\d{1,2})/);
  if (!m) return limpo;
  const dia = ('0' + m[1]).slice(-2);
  const mes = ('0' + m[2]).slice(-2);
  return `${dia}/${mes}`;
}

export function extrairRaBaseLimpo(raStr: string): string {
  const limpo = String(raStr || '').toUpperCase().trim();
  if (!limpo) return '';
  const partes = limpo.split('-');
  return partes[0].replace(/\D+/g, '').replace(/^0+/, '');
}

export function obterNomeTurmaDaPlanilha(nomeArquivoOuPlanilha: string): string {
  const bruto = String(nomeArquivoOuPlanilha || '').trim();
  if (!bruto) return '';
  const limpo = bruto
    .replace(/\.(xlsx|xls|pdf)$/i, '')
    .replace(/\s*[-–]\s*LISTA\s*PILOTO.*$/i, '')
    .replace(/^LISTA\s*PILOTO\s*[-–]?\s*/i, '')
    .trim();
  return limpo || bruto.replace(/\.(xlsx|xls|pdf)$/i, '').trim();
}

export function extrairCodigoCanonicoTurma(texto: string): string {
  const t = removerAcentos(texto)
    .toUpperCase()
    .replace(/[º°ª]/g, ' ');

  // 1. AEE (Atendimento Educacional Especializado)
  const mAee = t.match(/\bAEE\s*[-–]?\s*([A-Z])\b/);
  if (mAee) {
    return `AEE_${mAee[1]}`;
  }

  // 2. Educação Infantil / Pré-Escola / Etapa / Maternal / Berçário
  if (/\b(PRE|ETAPA|INFANTIL|FASE|MATERNAL|BERCARIO|JARDIM)\b/.test(t)) {
    let etapaNum = '';
    if (/\b(2|II|SEGUNDA)\b/.test(t)) etapaNum = '2';
    else if (/\b(1|I|PRIMEIRA)\b/.test(t)) etapaNum = '1';
    else if (/\b(3|III|TERCEIRA)\b/.test(t)) etapaNum = '3';

    const tSemTermos = t.replace(
      /\b(MANHA|TARDE|INTEGRAL|ANUAL|LISTA|PILOTO|ESCOLA|INFANTIL|EDUCACAO|ETAPA|PRE|FASE|MATERNAL|BERCARIO|JARDIM|SALA|CLASSE)\b/g,
      ' '
    );
    const mLetraPre = tSemTermos.match(/\b([A-H])\b/);
    const letraPre = mLetraPre ? mLetraPre[1] : '';
    return `PRE_${etapaNum}${letraPre}`;
  }

  // 3. Ensino Fundamental (1º ao 9º Ano)
  const mFund = t.match(/\b([1-9])\s*(?:ANO\s*)?[-–]?\s*([A-H])\b/);
  if (mFund) {
    return `FUND_${mFund[1]}${mFund[2]}`;
  }

  return t.replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function formatarNomeCurtoTurma(turmaSed: string, turmaCodigo: string): string {
  if (turmaCodigo.startsWith('FUND_')) {
    const rest = turmaCodigo.replace('FUND_', '');
    return `${rest[0]}° ANO ${rest.slice(1)}`;
  }
  if (turmaCodigo.startsWith('AEE_')) {
    const rest = turmaCodigo.replace('AEE_', '');
    return `AEE ${rest}`;
  }
  if (turmaCodigo.startsWith('PRE_')) {
    const rest = turmaCodigo.replace('PRE_', '');
    if (rest.length === 2) {
      return `${rest[0]}ª ETAPA PRÉ ${rest[1]}`;
    }
    return `PRÉ-ESCOLA ${rest}`;
  }
  return String(turmaSed || turmaCodigo)
    .replace(/\s+(MANHA|MANHÃ|TARDE|INTEGRAL)?\s*ANUAL$/i, '')
    .trim();
}

async function carregarPdfJs() {
  const pdfjsLib: any = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
  return pdfjsLib;
}

const UFS_BR = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

const SITUACOES_SED_CONHECIDAS = new Set([
  'ATIVO', 'MATRICULADO', 'FREQUENTE',
  'TRAN', 'TR', 'TRANSF', 'TRANSFERIDO',
  'BXTR', 'BAIXATRANSF', 'BAIXATRANSFERENCIA',
  'NCOM', 'NCON', 'NAOCOMPARECIMENTO',
  'REMA', 'REM', 'REMANEJADO', 'REMANEJAMENTO',
  'CEDE', 'CESSAO', 'DESISTENCIA',
  'ABAN', 'ABANDONO', 'NC', 'DESI', 'OBIT', 'OBITO', 'CONC', 'PROM', 'RETI'
]);

interface PdfTextItem {
  x: number;
  y: number;
  width: number;
  right: number;
  fontSize: number;
  str: string;
  leadingSpace: boolean;
  trailingSpace: boolean;
}

interface PdfTextLine {
  y: number;
  items: PdfTextItem[];
}

interface LimitesColunasSed {
  xNrMin: number;
  xNrMaxRight: number;
  xNomeMin: number;
  xRaMin: number;
  xDigMin: number;
  xUfMin: number;
  xNascMin: number;
  xSitMin: number;
  xMovMin: number;
  xDefMin: number;
  headerY: number | null;
}

const LIMITES_SED_PADRAO: LimitesColunasSed = {
  xNrMin: 35,
  xNrMaxRight: 58,
  xNomeMin: 56,
  xRaMin: 205,
  xDigMin: 275,
  xUfMin: 300,
  xNascMin: 330,
  xSitMin: 395,
  xMovMin: 445,
  xDefMin: 515,
  headerY: 735
};

/**
 * Concatena itens de texto do PDF na mesma linha respeitando o espaçamento geométrico real.
 * Evita tanto colar palavras distintas quanto quebrar palavras acentuadas divididas pelo pdf.js
 * (ex.: "JO" + "Ã" + "O" permanece "JOÃO" em vez de "JO Ã O").
 */
export function unirItensTextoPdf(items: PdfTextItem[]): string {
  if (!items || !items.length) return '';
  const sorted = [...items].sort((a, b) => a.x - b.x);
  let out = sorted[0].str;

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const gap = curr.x - prev.right;
    const avgFont = (prev.fontSize + curr.fontSize) / 2 || 9;
    const precisaEspaco =
      prev.trailingSpace ||
      curr.leadingSpace ||
      gap > Math.max(1.2, avgFont * 0.16);
    out += (precisaEspaco ? ' ' : '') + curr.str;
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Agrupa itens de texto do PDF em linhas visuais com tolerância de Y e preserva largura/fonte.
 */
export function agruparItensPorLinhaPdf(rawItems: any[], toleranciaY = 2.8): PdfTextLine[] {
  const todos: PdfTextItem[] = [];
  for (const item of rawItems || []) {
    const rawStr = String(item?.str || '');
    const str = rawStr.trim();
    if (!str) continue;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    const fontSize =
      Math.hypot(Number(item.transform?.[0] || 0), Number(item.transform?.[1] || 0)) ||
      Math.abs(Number(item.transform?.[3] || 0)) ||
      9;
    const widthRaw = Number(item.width || 0);
    const width = widthRaw > 0 ? widthRaw : Math.max(2, str.length * fontSize * 0.52);

    todos.push({
      x,
      y,
      width,
      right: x + width,
      fontSize,
      str,
      leadingSpace: /^\s/.test(rawStr),
      trailingSpace: /\s$/.test(rawStr)
    });
  }

  todos.sort((a, b) => b.y - a.y || a.x - b.x);

  const grupos: PdfTextLine[] = [];
  for (const it of todos) {
    let grupoAlvo: PdfTextLine | null = null;
    let melhorDist = Infinity;
    for (let i = grupos.length - 1; i >= Math.max(0, grupos.length - 5); i--) {
      const dist = Math.abs(grupos[i].y - it.y);
      if (dist <= toleranciaY && dist < melhorDist) {
        melhorDist = dist;
        grupoAlvo = grupos[i];
      }
    }
    if (grupoAlvo) {
      grupoAlvo.items.push(it);
    } else {
      grupos.push({ y: it.y, items: [it] });
    }
  }

  for (const g of grupos) {
    g.items.sort((a, b) => a.x - b.x);
  }
  return grupos;
}

function ehTokenRaPdf(str: string): boolean {
  const limpo = String(str || '').trim();
  return /^0*\d{7,14}(?:\s*-\s*[0-9X])?$/i.test(limpo) || /^0*\d{3}\.\d{3}\.\d{1,6}(?:-[0-9X])?$/i.test(limpo);
}

function ehTokenDataPdf(str: string): boolean {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(String(str || '').trim());
}

function ehTokenSituacaoPdf(str: string): boolean {
  const norm = removerAcentos(str).toUpperCase().replace(/[^A-Z]/g, '');
  return Boolean(norm && SITUACOES_SED_CONHECIDAS.has(norm));
}

function ehTokenSeriePdf(str: string): boolean {
  const t = removerAcentos(str).toUpperCase().trim();
  return /^(?:\d{1,2}[º°ª]?|I{1,3}|P[1-3]|M[1-3]|B[1-3]|EJA|AEE|PR[EÉ])$/.test(t);
}

function ehTokenNrPdf(str: string): boolean {
  return /^\d{1,2}$/.test(String(str || '').trim());
}

/**
 * Detecta o cabeçalho da tabela SED (se existir na página) e calibra os limites reais das colunas
 * diretamente pelos dados dos alunos da página — evitando cortes quando os títulos ("Nome", "RA")
 * estão centralizados no PDF.
 */
export function detectarECalibrarColunasTabelaSed(
  linhas: PdfTextLine[],
  fallbackAnterior?: LimitesColunasSed
): LimitesColunasSed {
  const base = fallbackAnterior ? { ...fallbackAnterior, headerY: null } : { ...LIMITES_SED_PADRAO, headerY: null };

  let xNrHeader: number | null = null;
  let xNrHeaderRight: number | null = null;
  let xNomeHeader: number | null = null;
  let xRaHeader: number | null = null;
  let xDigHeader: number | null = null;
  let xUfHeader: number | null = null;
  let xNascHeader: number | null = null;
  let xSitHeader: number | null = null;
  let xMovHeader: number | null = null;
  let xDefHeader: number | null = null;
  let headerY: number | null = null;

  for (const linha of linhas) {
    const textoLinha = removerAcentos(unirItensTextoPdf(linha.items)).toUpperCase();
    const temNome = /\bNOME\b/.test(textoLinha);
    const temRaOuNasc = /\b(RA|R\.A\.|NASC|SITUACAO)\b/.test(textoLinha);
    if (!temNome || !temRaOuNasc) continue;

    headerY = linha.y;
    for (const it of linha.items) {
      const t = removerAcentos(it.str).toUpperCase().trim();
      if (!t) continue;
      if (xNrHeader === null && /^(N[º°O]?|NR\.?|NUM\.?)$/.test(t) && it.x >= 18 && it.x < 100) {
        xNrHeader = it.x;
        xNrHeaderRight = it.right;
      } else if (xNomeHeader === null && /\bNOME\b/.test(t)) {
        xNomeHeader = it.x;
      } else if (xRaHeader === null && /^(R\.?A\.?)$/.test(t)) {
        xRaHeader = it.x;
      } else if (xDigHeader === null && /^(DIG\.?|DIGITO|DIG\.?\s*RA)$/.test(t)) {
        xDigHeader = it.x;
      } else if (xUfHeader === null && /^(UF|UF\s*RA)$/.test(t)) {
        xUfHeader = it.x;
      } else if (xNascHeader === null && /(NASC|DT\.?\s*NASC|DATA\s*NASC)/.test(t)) {
        xNascHeader = it.x;
      } else if (xSitHeader === null && /SITUAC/.test(t)) {
        xSitHeader = it.x;
      } else if (xMovHeader === null && /(MOVIM|DT\.?\s*MOV|DATA\s*MOV)/.test(t)) {
        xMovHeader = it.x;
      } else if (xDefHeader === null && /DEFIC/.test(t)) {
        xDefHeader = it.x;
      }
    }
    break;
  }

  // Calibração a partir das linhas reais de dados (imune a cabeçalhos centralizados!)
  const nrXs: number[] = [];
  const nrRights: number[] = [];
  const nomeLeftXs: number[] = [];
  const raXs: number[] = [];
  const raRights: number[] = [];
  const nascXs: number[] = [];
  const sitXs: number[] = [];
  const movXs: number[] = [];

  for (const linha of linhas) {
    if (headerY !== null && linha.y >= headerY - 2) continue;
    const texto = unirItensTextoPdf(linha.items);
    if (ehLinhaRodapeOuCabecalhoSed(texto)) continue;

    const raItem = linha.items.find((it) => it.x >= 110 && ehTokenRaPdf(it.str));
    const datasItems = linha.items.filter((it) => it.x >= 180 && ehTokenDataPdf(it.str));
    const sitItem = linha.items.find((it) => it.x >= 240 && ehTokenSituacaoPdf(it.str));

    if (!raItem && datasItems.length === 0) continue;

    if (raItem) {
      raXs.push(raItem.x);
      raRights.push(raItem.right);
    }
    if (datasItems.length >= 1) {
      nascXs.push(datasItems[0].x);
    }
    if (datasItems.length >= 2) {
      movXs.push(datasItems[1].x);
    }
    if (sitItem) {
      sitXs.push(sitItem.x);
    }

    const limiteEsq = Math.min(raItem ? raItem.x : 220, 120);
    const tokensEsq = linha.items.filter((it) => it.x < limiteEsq);
    const numsEsq = tokensEsq.filter((it) => ehTokenNrPdf(it.str) || ehTokenSeriePdf(it.str));
    let nrCand: PdfTextItem | undefined;
    if (numsEsq.length >= 2 && ehTokenNrPdf(numsEsq[1].str)) {
      nrCand = numsEsq[1];
    } else if (numsEsq.length === 1 && ehTokenNrPdf(numsEsq[0].str)) {
      nrCand = numsEsq[0];
    }
    if (nrCand) {
      nrXs.push(nrCand.x);
      nrRights.push(nrCand.right);
      const primeiroNome = linha.items.find(
        (it) =>
          it !== nrCand &&
          it.x > nrCand!.x + 2 &&
          (!raItem || it.x < raItem.x - 2) &&
          /[A-Za-zÀ-ÿ]/.test(it.str)
      );
      if (primeiroNome) {
        nomeLeftXs.push(primeiroNome.x);
      }
    }
  }

  const minOrNull = (arr: number[]) => (arr.length ? Math.min(...arr) : null);
  const maxOrNull = (arr: number[]) => (arr.length ? Math.max(...arr) : null);

  const nrMinData = minOrNull(nrXs);
  const nrMaxRightData = maxOrNull(nrRights);
  const nomeMinData = minOrNull(nomeLeftXs);
  const raMinData = minOrNull(raXs);
  const raMaxRightData = maxOrNull(raRights);
  const nascMinData = minOrNull(nascXs);
  const sitMinData = minOrNull(sitXs);
  const movMinData = minOrNull(movXs);

  const xNrMin =
    nrMinData !== null
      ? Math.max(15, nrMinData - 6)
      : xNrHeader !== null
      ? Math.max(15, xNrHeader - 8)
      : base.xNrMin;

  const xNrMaxRight =
    nrMaxRightData !== null
      ? nrMaxRightData
      : xNrHeaderRight !== null
      ? xNrHeaderRight + 4
      : base.xNrMaxRight;

  // Nunca usar cegamente xNomeHeader (pois o título "Nome" costuma ficar centralizado na coluna!)
  const xNomeMin =
    nomeMinData !== null
      ? Math.max(xNrMaxRight + 1, nomeMinData - 4)
      : xNomeHeader !== null && xNomeHeader < xNrMaxRight + 22
      ? Math.max(xNrMaxRight + 1, xNomeHeader - 4)
      : Math.max(xNrMaxRight + 1.5, base.xNomeMin);

  const xRaMin =
    raMinData !== null
      ? Math.max(xNomeMin + 30, raMinData - 4)
      : xRaHeader !== null
      ? Math.max(120, xRaHeader - 10)
      : base.xRaMin;

  const xDigMin =
    xDigHeader !== null
      ? xDigHeader - 6
      : raMaxRightData !== null
      ? raMaxRightData + 2
      : xRaMin + 62;

  const xUfMin =
    xUfHeader !== null ? xUfHeader - 6 : xDigMin + 20;

  const xNascMin =
    nascMinData !== null
      ? nascMinData - 5
      : xNascHeader !== null
      ? xNascHeader - 6
      : xUfMin + 24;

  const xSitMin =
    sitMinData !== null
      ? sitMinData - 5
      : xSitHeader !== null
      ? xSitHeader - 6
      : xNascMin + 58;

  const xMovMin =
    movMinData !== null
      ? movMinData - 5
      : xMovHeader !== null
      ? xMovHeader - 6
      : xSitMin + 45;

  const xDefMin =
    xDefHeader !== null
      ? xDefHeader - 8
      : xMovMin + 58;

  return {
    xNrMin,
    xNrMaxRight,
    xNomeMin,
    xRaMin,
    xDigMin,
    xUfMin,
    xNascMin,
    xSitMin,
    xMovMin,
    xDefMin,
    headerY
  };
}

/**
 * Separa de forma garantida qualquer RA (com ou sem dígito e UF) que tenha ficado acoplado ao texto do Nome.
 */
function separarRaAcopladoDoNome(
  nomeBruto: string,
  raAtual: string,
  digAtual: string,
  ufAtual: string
): { nome: string; raRaw: string; raLimpo: string; digRa: string; ufRa: string; raFormatado: string } {
  let nome = String(nomeBruto || '').replace(/\s+/g, ' ').trim();
  let raRaw = String(raAtual || '').trim();
  let digRa = String(digAtual || '').trim().toUpperCase();
  let ufRa = String(ufAtual || '').trim().toUpperCase();

  // 1. Se raRaw contiver dígito ou UF colados (ex: "000124986400-8 SP" ou "000124986400 8")
  if (raRaw) {
    const mRaFull = raRaw.match(/(0*[\d.]{7,18})(?:\s*[-]\s*([0-9X])|\s+([0-9X]))?(?:\s+([A-Z]{2}))?/i);
    if (mRaFull) {
      raRaw = mRaFull[1];
      if (!digRa && (mRaFull[2] || mRaFull[3])) {
        digRa = (mRaFull[2] || mRaFull[3]).toUpperCase();
      }
      if (!ufRa && mRaFull[4] && UFS_BR.has(mRaFull[4].toUpperCase())) {
        ufRa = mRaFull[4].toUpperCase();
      }
    }
  }

  // 2. Se digRa contiver UF colada (ex: "8 SP" ou "8SP")
  if (digRa.length > 1) {
    const mDigUf = digRa.match(/^([0-9X])\s*([A-Z]{2})$/i);
    if (mDigUf && UFS_BR.has(mDigUf[2].toUpperCase())) {
      digRa = mDigUf[1].toUpperCase();
      if (!ufRa) ufRa = mDigUf[2].toUpperCase();
    } else if (/^\d{7,14}$/.test(digRa.replace(/\D+/g, '')) && !raRaw) {
      raRaw = digRa;
      digRa = '';
    }
  }

  // 3. Procurar RA dentro do texto do nome (ex: "JOAO DA SILVA 000124986400 8 SP" ou "JOAO 124986400-8")
  const regexRaNoNome =
    /(?:^|\s)(0*\d{3}\.?\d{3}\.?\d{1,6}|0*\d{7,14})(?:\s*-\s*([0-9X])|\s+([0-9X])(?=\s|$))?(?:\s+([A-Z]{2})(?=\s|$))?(?:\s+|$)/i;
  const matchNomeRa = nome.match(regexRaNoNome);
  if (matchNomeRa && matchNomeRa.index !== undefined) {
    const candRa = matchNomeRa[1];
    const candDig = (matchNomeRa[2] || matchNomeRa[3] || '').toUpperCase();
    const candUf = (matchNomeRa[4] || '').toUpperCase();

    if (!raRaw) raRaw = candRa;
    if (!digRa && candDig) digRa = candDig;
    if (!ufRa && candUf && UFS_BR.has(candUf)) ufRa = candUf;

    // Remove o trecho do RA (e tudo que eventualmente sobrou à direita dele no mesmo bloco)
    const antes = nome.slice(0, matchNomeRa.index).trim();
    const depois = nome.slice(matchNomeRa.index + matchNomeRa[0].length).trim();
    const depoisNorm = removerAcentos(depois).toUpperCase().replace(/[^A-Z]/g, '');
    // Só mantém "depois" se for continuação real de nome (sem datas, dígitos, UF ou código de situação)
    const depoisLimpo =
      depois &&
      !/\d{2}\/\d{2}\/\d{2,4}/.test(depois) &&
      !/^\d+$/.test(depois) &&
      !UFS_BR.has(depois.toUpperCase()) &&
      !SITUACOES_SED_CONHECIDAS.has(depoisNorm)
        ? depois
        : '';
    nome = [antes, depoisLimpo].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  const raLimpo = raRaw.replace(/\D+/g, '').replace(/^0+/, '');
  const digFinal = digRa.replace(/[^0-9X]/gi, '').slice(0, 1).toUpperCase();
  const raFormatado = raLimpo ? (digFinal ? `${raLimpo}-${digFinal}` : raLimpo) : '';

  return {
    nome,
    raRaw: raRaw.replace(/[^\d]/g, '') || raRaw,
    raLimpo,
    digRa: digFinal,
    ufRa: UFS_BR.has(ufRa) ? ufRa : '',
    raFormatado
  };
}

function ehLinhaRodapeOuCabecalhoSed(texto: string): boolean {
  const t = removerAcentos(texto).toUpperCase().trim();
  if (!t) return true;
  if (/^(PAGINA|PAGE)\s+\d+/i.test(t)) return true;
  if (
    /^(GOVERNO\s+DO\s+ESTADO|SECRETARIA\s+DA\s+EDUCACAO|SISTEMA\s+ESCOLAR|IMPRESSO\s+EM|EMITIDO\s+EM|RELATORIO\s+DE|ALUNOS\s+POR\s+CLASSE)/i.test(
      t
    )
  ) {
    return true;
  }
  if (/^(ANO\s+LETIVO:|ESCOLA:|DIRETORIA:|MUNICIPIO:|TURMA:|TIPO\s+ENSINO:|NR\.\s*CLASSE:|HABILITACAO:|SALA:)/i.test(t)) {
    return true;
  }
  if (/^(ATIVOS:|TRANSFERIDOS:|ABANDONOS:|CADASTRADOS:|NCOM\.:|OUTROS:|TOTAL\s+DE)/i.test(t)) return true;
  if (/^SERIE\s+N[R°ºO]?\s+NOME/i.test(t)) return true;
  if (/^NOME(\s+DO\s+ALUNO)?\s+R\.?A\.?/i.test(t)) return true;
  return false;
}

interface LinhaAncoraSed {
  kind: 'ANCHOR';
  y: number;
  aluno: AlunoRelatorioSed;
}

interface LinhaContinuacaoSed {
  kind: 'CONTINUATION';
  y: number;
  nomeExtra: string;
  defExtra: string;
  raExtra: { raRaw: string; raLimpo: string; digRa: string; ufRa: string };
  dataExtra: string;
  sitExtra: string;
}

type LinhaClassificadaSed = LinhaAncoraSed | LinhaContinuacaoSed;

/**
 * Analisa uma página já agrupada em linhas visuais e retorna os alunos extraídos com 100% de fidelidade.
 * Exportada para permitir testes automatizados determinísticos de casos extremos de layout.
 */
export function extrairAlunosDeLinhasPaginaSed(
  linhas: PdfTextLine[],
  col: LimitesColunasSed
): AlunoRelatorioSed[] {
  const classificadas: LinhaClassificadaSed[] = [];

  for (const linha of linhas) {
    if (col.headerY !== null && linha.y >= col.headerY - 2) continue;
    const items = linha.items;
    const fullLineStr = unirItensTextoPdf(items);
    if (ehLinhaRodapeOuCabecalhoSed(fullLineStr)) continue;

    // 1) Localizar marcadores de conteúdo na linha (RA, datas, situação)
    const raItem = items.find((i) => i.x >= Math.max(col.xNomeMin + 20, col.xRaMin - 24) && ehTokenRaPdf(i.str));
    const datasItems = items.filter((i) => i.x >= col.xRaMin && ehTokenDataPdf(i.str));
    const sitItem = items.find((i) => i.x >= col.xNascMin && ehTokenSituacaoPdf(i.str));

    // 2) Identificar Série e Nº no lado esquerdo
    const limiteEsqBusca = Math.min(col.xRaMin - 10, col.xNomeMin + 14);
    const candidatosEsq = items.filter((i) => i.x < limiteEsqBusca);

    let serieItem: PdfTextItem | undefined;
    let nrItem: PdfTextItem | undefined;
    let serieStr = '';
    let nrStr = '';

    // Candidatos estritamente na zona de Série e Nº
    const candNr = candidatosEsq.filter(
      (i) => i.x >= col.xNrMin - 6 && i.x <= col.xNrMaxRight + 10 && ehTokenNrPdf(i.str)
    );
    const candSerie = candidatosEsq.filter(
      (i) => i.x < col.xNrMin + 8 && ehTokenSeriePdf(i.str)
    );

    if (candSerie.length > 0 && candNr.length > 0) {
      serieItem = candSerie[0];
      nrItem = candNr.find((c) => c !== serieItem && c.x >= serieItem!.x) || candNr[candNr.length - 1];
      if (nrItem === serieItem) {
        serieItem = undefined;
      }
    } else if (candNr.length >= 2) {
      serieItem = candNr[0];
      nrItem = candNr[1];
    } else if (candNr.length === 1 && (raItem || datasItems.length > 0 || sitItem)) {
      // Suporta Educação Infantil / AEE / EJA onde a coluna Série pode ser vazia ou não numérica
      nrItem = candNr[0];
      const possívelSerie = candidatosEsq.find((i) => i !== nrItem && i.x < nrItem!.x);
      if (possívelSerie) serieItem = possívelSerie;
    }

    if (nrItem) {
      nrStr = nrItem.str.trim();
      serieStr = serieItem ? serieItem.str.trim() : '';
    } else {
      // Fallback: Série + Nº + Nome fundidos no mesmo bloco de texto no início da linha
      const firstLeft = items[0];
      if (firstLeft && firstLeft.x < col.xNomeMin + 12) {
        const mPrefix = fullLineStr.match(/^(\d{1,2}[º°ª]?)\s+(\d{1,2})\s+([A-ZÀ-ÿ])/);
        if (mPrefix && (raItem || datasItems.length > 0 || sitItem || /\b0*\d{7,14}\b/.test(fullLineStr))) {
          serieStr = mPrefix[1];
          nrStr = mPrefix[2];
        }
      }
    }

    const ehLinhaAncora = Boolean(nrStr && (serieStr || raItem || datasItems.length > 0 || sitItem));

    if (ehLinhaAncora) {
      // Limite esquerdo REAL do Nome nesta linha: qualquer item à direita de nrItem.x (imune a width inflado por espaços!)
      const xInicioNomeLinha = nrItem ? nrItem.x + 0.5 : 0;
      // Limite direito REAL do Nome nesta linha: imediatamente antes do RA (ou da coluna de RA/Nascimento)
      const xFimNomeLinha = raItem
        ? raItem.x - 1
        : datasItems.length > 0
        ? Math.min(col.xRaMin - 1, datasItems[0].x - 1)
        : col.xRaMin - 1;

      const itemsDados = items.filter((i) => i !== serieItem && i !== nrItem);
      const nomeItems = itemsDados.filter((i) => i.x >= xInicioNomeLinha && i.x < xFimNomeLinha);

      // Se a linha usou fallback textual (Série + Nº fundidos no primeiro item), remover o prefixo numérico do nome
      let nomeBrutoCol = unirItensTextoPdf(nomeItems);
      if (!nrItem) {
        nomeBrutoCol = nomeBrutoCol.replace(/^\d{1,2}[º°ª]?\s+\d{1,2}\s+/, '').trim();
      }

      let raRaw = raItem
        ? raItem.str.trim()
        : unirItensTextoPdf(itemsDados.filter((i) => i.x >= col.xRaMin - 2 && i.x < col.xDigMin));

      const xInicioDig = raItem ? Math.max(raItem.right - 0.5, col.xDigMin - 4) : col.xDigMin;
      let digRa = unirItensTextoPdf(
        itemsDados.filter((i) => i !== raItem && i.x >= xInicioDig && i.x < col.xUfMin)
      ).toUpperCase();

      let ufRa = unirItensTextoPdf(
        itemsDados.filter((i) => i !== raItem && i.x >= col.xUfMin && i.x < col.xNascMin)
      ).toUpperCase();

      // Proteção semântica: se o dígito verificador (0-9 ou X) cair ligeiramente na borda da coluna UF
      if (!digRa && ufRa) {
        const mDigNaUf = ufRa.match(/^([0-9X])\s+([A-Z]{2})$/i);
        if (mDigNaUf && UFS_BR.has(mDigNaUf[2].toUpperCase())) {
          digRa = mDigNaUf[1].toUpperCase();
          ufRa = mDigNaUf[2].toUpperCase();
        } else if (/^[0-9X]$/i.test(ufRa.trim())) {
          digRa = ufRa.trim().toUpperCase();
          ufRa = '';
        }
      }

      let dataNascimento = datasItems[0]
        ? datasItems[0].str.trim()
        : itemsDados
            .filter((i) => i.x >= col.xNascMin && i.x < col.xSitMin)
            .map((i) => i.str)
            .join('')
            .trim();

      let situacao = sitItem
        ? sitItem.str.trim().toUpperCase()
        : itemsDados
            .filter((i) => i.x >= col.xSitMin && i.x < col.xMovMin)
            .map((i) => i.str)
            .join('')
            .trim()
            .toUpperCase();

      let dataMovimentacao = datasItems[1]
        ? datasItems[1].str.trim()
        : itemsDados
            .filter((i) => i.x >= col.xMovMin && i.x < col.xDefMin)
            .map((i) => i.str)
            .join('')
            .trim();

      const xInicioDef = datasItems[1]
        ? Math.max(datasItems[1].right + 2, col.xDefMin - 6)
        : col.xDefMin - 4;
      const defItems = itemsDados.filter(
        (i) => i !== sitItem && !datasItems.includes(i) && i.x >= xInicioDef
      );

      // Camada à prova de falhas por conteúdo (garante RA separado do Nome)
      const separado = separarRaAcopladoDoNome(nomeBrutoCol, raRaw, digRa, ufRa);
      let nomeCompleto = separado.nome;
      raRaw = separado.raRaw;
      let raLimpo = separado.raLimpo;
      digRa = separado.digRa;
      ufRa = separado.ufRa;
      let raFormatado = separado.raFormatado;

      if (!raLimpo) {
        const semPrefixo = fullLineStr.replace(/^\d{1,2}[º°ª]?\s+\d{1,2}\s+/, '');
        const separadoLinha = separarRaAcopladoDoNome(semPrefixo, '', digRa, ufRa);
        if (separadoLinha.raLimpo) {
          raRaw = separadoLinha.raRaw;
          raLimpo = separadoLinha.raLimpo;
          if (!digRa) digRa = separadoLinha.digRa;
          if (!ufRa) ufRa = separadoLinha.ufRa;
          raFormatado = digRa ? `${raLimpo}-${digRa}` : raLimpo;
          nomeCompleto =
            separarRaAcopladoDoNome(nomeCompleto, raRaw, digRa, ufRa).nome || separadoLinha.nome;
        }
      }

      // Fallback de datas e situação pela linha completa
      const datasNaLinha = fullLineStr.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || [];
      if (!/\d{2}\/\d{2}\/\d{4}/.test(dataNascimento) && datasNaLinha.length >= 1) {
        dataNascimento = datasNaLinha[0];
      }
      if (!/\d{2}\/\d{2}\/\d{4}/.test(dataMovimentacao) && datasNaLinha.length >= 2) {
        dataMovimentacao = datasNaLinha[1];
      }
      if (!situacao || !ehTokenSituacaoPdf(situacao)) {
        const tokensUpper = removerAcentos(fullLineStr)
          .toUpperCase()
          .split(/\s+/)
          .map((t) => t.replace(/[^A-Z]/g, ''));
        const sitEncontrada = tokensUpper.find((t) => SITUACOES_SED_CONHECIDAS.has(t));
        if (sitEncontrada) situacao = sitEncontrada;
      }

      const situacaoNormalizada = normalizarSituacaoEscolar(situacao);

      classificadas.push({
        kind: 'ANCHOR',
        y: linha.y,
        aluno: {
          serie: serieStr,
          nr: Number(nrStr),
          nome: nomeCompleto,
          nomeNormalizado: normalizarNomeAluno(nomeCompleto),
          ra: raRaw,
          raLimpo,
          digRa,
          raFormatado,
          ufRa,
          dataNascimento,
          situacao,
          situacaoNormalizada,
          dataMovimentacao,
          dataMovimentacaoCurta:
            situacaoNormalizada === 'ATIVO' ? '' : extrairDiaMesCurto(dataMovimentacao),
          deficiencia: unirItensTextoPdf(defItems)
        }
      });
    } else {
      // Linha de continuação (2ª/3ª linha de nome longo, deficiência longa ou linha deslocada em Y)
      // Usa margem esquerda logo após a coluna Nº (NUNCA o título centralizado "Nome"!)
      const xContNomeMin = Math.max(col.xNrMin + 8, Math.min(col.xNrMaxRight, col.xNomeMin) - 8);
      // Em linhas de continuação não há RA/Data, então aceita texto de nome até antes de Nascimento/Deficiência
      const xContNomeMax = Math.min(
        col.xDefMin - 12,
        Math.max(col.xRaMin + 25, col.xNascMin - 12)
      );

      const nomeExtraItems = items.filter(
        (i) =>
          i.x >= xContNomeMin &&
          i.x < xContNomeMax &&
          !ehTokenDataPdf(i.str) &&
          !ehTokenSituacaoPdf(i.str)
      );
      const defExtraItems = items.filter((i) => i.x >= col.xDefMin - 10);

      const nomeExtraBruto = unirItensTextoPdf(nomeExtraItems);
      const defExtra = unirItensTextoPdf(defExtraItems);

      const checkCont = separarRaAcopladoDoNome(nomeExtraBruto, raItem ? raItem.str : '', '', '');
      const nomeLimpo =
        checkCont.nome &&
        !/\d{2}\/\d{2}\/\d{4}/.test(checkCont.nome) &&
        !/^\d+$/.test(checkCont.nome) &&
        !UFS_BR.has(checkCont.nome.toUpperCase()) &&
        !ehTokenSituacaoPdf(checkCont.nome)
          ? checkCont.nome
          : '';

      if (nomeLimpo || defExtra || checkCont.raLimpo || datasItems.length > 0 || sitItem) {
        classificadas.push({
          kind: 'CONTINUATION',
          y: linha.y,
          nomeExtra: nomeLimpo,
          defExtra,
          raExtra: {
            raRaw: checkCont.raRaw,
            raLimpo: checkCont.raLimpo,
            digRa: checkCont.digRa,
            ufRa: checkCont.ufRa
          },
          dataExtra: datasItems[0] ? datasItems[0].str.trim() : '',
          sitExtra: sitItem ? sitItem.str.trim().toUpperCase() : ''
        });
      }
    }
  }

  // 2ª passagem: vincular cada linha de continuação ao aluno correto (acima ou abaixo, suportando
  // linhas com alinhamento vertical centralizado/inferior no PDF da SED!)
  const alunosPagina: AlunoRelatorioSed[] = [];
  const anchorIndices: number[] = [];
  for (let i = 0; i < classificadas.length; i++) {
    if (classificadas[i].kind === 'ANCHOR') {
      anchorIndices.push(i);
    }
  }

  const anexarContinuacao = (
    alvo: AlunoRelatorioSed,
    cont: LinhaContinuacaoSed,
    posicao: 'PREPEND' | 'APPEND'
  ) => {
    if (cont.raExtra.raLimpo && !alvo.raLimpo) {
      alvo.ra = cont.raExtra.raRaw;
      alvo.raLimpo = cont.raExtra.raLimpo;
      if (!alvo.digRa) alvo.digRa = cont.raExtra.digRa;
      if (!alvo.ufRa) alvo.ufRa = cont.raExtra.ufRa;
      alvo.raFormatado = alvo.digRa ? `${alvo.raLimpo}-${alvo.digRa}` : alvo.raLimpo;
    }
    if (cont.dataExtra && !alvo.dataNascimento) {
      alvo.dataNascimento = cont.dataExtra;
    }
    if (cont.sitExtra && !alvo.situacao) {
      alvo.situacao = cont.sitExtra;
      alvo.situacaoNormalizada = normalizarSituacaoEscolar(cont.sitExtra);
    }
    if (cont.nomeExtra) {
      alvo.nome =
        posicao === 'PREPEND'
          ? `${cont.nomeExtra} ${alvo.nome}`.replace(/\s+/g, ' ').trim()
          : `${alvo.nome} ${cont.nomeExtra}`.replace(/\s+/g, ' ').trim();
      alvo.nomeNormalizado = normalizarNomeAluno(alvo.nome);
    }
    if (cont.defExtra) {
      alvo.deficiencia =
        posicao === 'PREPEND'
          ? `${cont.defExtra} ${alvo.deficiencia}`.replace(/\s+/g, ' ').trim()
          : `${alvo.deficiencia} ${cont.defExtra}`.replace(/\s+/g, ' ').trim();
    }
  };

  let ultimoYAnexadoAoAnterior = Infinity;

  for (let i = 0; i < classificadas.length; i++) {
    const entry = classificadas[i];
    if (entry.kind === 'ANCHOR') {
      alunosPagina.push(entry.aluno);
      ultimoYAnexadoAoAnterior = entry.y;
      continue;
    }

    // Encontrar a âncora anterior e a próxima âncora
    let prevAnchor: LinhaAncoraSed | null = null;
    for (let p = i - 1; p >= 0; p--) {
      if (classificadas[p].kind === 'ANCHOR') {
        prevAnchor = classificadas[p] as LinhaAncoraSed;
        break;
      }
    }
    let nextAnchor: LinhaAncoraSed | null = null;
    for (let n = i + 1; n < classificadas.length; n++) {
      if (classificadas[n].kind === 'ANCHOR') {
        nextAnchor = classificadas[n] as LinhaAncoraSed;
        break;
      }
    }

    const refPrevY = prevAnchor ? Math.min(prevAnchor.y, ultimoYAnexadoAoAnterior) : Infinity;
    const dyPrev = prevAnchor ? refPrevY - entry.y : Infinity;
    const dyNext = nextAnchor ? entry.y - nextAnchor.y : Infinity;

    if (!prevAnchor && nextAnchor) {
      if (dyNext <= 26) {
        anexarContinuacao(nextAnchor.aluno, entry, 'PREPEND');
      }
    } else if (prevAnchor && nextAnchor) {
      // Se a próxima âncora veio SEM nome na linha dela (centralização vertical), ou está
      // nitidamente mais próxima que a última linha do aluno anterior (ex: nome começou antes do Nº/RA),
      // vincula ao próximo aluno em vez de colar no anterior!
      const nextSemNome =
        !nextAnchor.aluno.nome && Boolean(entry.nomeExtra) && dyNext <= 22 && dyNext <= dyPrev + 1;
      const bemMaisPertoDoProximo =
        dyNext < dyPrev - 1.5 && dyNext <= 16 && dyPrev > 12 && Boolean(prevAnchor.aluno.nome);

      if (nextSemNome || bemMaisPertoDoProximo) {
        anexarContinuacao(nextAnchor.aluno, entry, 'PREPEND');
      } else if (dyPrev <= 30) {
        anexarContinuacao(prevAnchor.aluno, entry, 'APPEND');
        ultimoYAnexadoAoAnterior = entry.y;
      }
    } else if (prevAnchor && dyPrev <= 30) {
      anexarContinuacao(prevAnchor.aluno, entry, 'APPEND');
      ultimoYAnexadoAoAnterior = entry.y;
    }
  }

  return alunosPagina;
}

/**
 * Extrai todas as turmas e alunos do PDF "Alunos por Classe" gerado pela SED
 */
export async function extrairRelatorioSedDeArquivoPdf(file: File): Promise<{
  turmas: TurmaRelatorioSed[];
  dataGeracaoRelatorio: string;
  escolaNome: string;
  anoLetivo: string;
  totalAlunosSed: number;
}> {
  const pdfjsLib = await carregarPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  const mapaTurmas = new Map<string, TurmaRelatorioSed>();
  let dataGeracaoGlobal = '';
  let escolaGlobal = '';
  let anoLetivoGlobal = '';
  let ultimaChaveTurma = '';
  let ultimaColunaDetectada: LimitesColunasSed | undefined;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();

    const linhas = agruparItensPorLinhaPdf(tc.items || [], 2.8);
    const col = detectarECalibrarColunasTabelaSed(linhas, ultimaColunaDetectada);
    ultimaColunaDetectada = col;

    // Concatenar texto do cabeçalho da página (acima da linha de cabeçalho da tabela, ou topo da página)
    const headerLines: string[] = [];
    for (const linha of linhas) {
      if (col.headerY !== null && linha.y < col.headerY - 2) break;
      if (col.headerY === null && headerLines.length >= 12) break;
      headerLines.push(unirItensTextoPdf(linha.items));
    }
    const headerText = headerLines.join('\n');

    const mAno = headerText.match(/Ano\s+Letivo:\s*(\d{4})/i);
    const anoLetivo = mAno ? mAno[1] : anoLetivoGlobal || String(new Date().getFullYear());
    if (mAno && !anoLetivoGlobal) anoLetivoGlobal = mAno[1];

    const mData = headerText.match(/Data:\s*(\d{2}\/\d{2}\/\d{4}(?:,\s*\d{2}:\d{2}:\d{2})?)/i);
    const dataGeracao = mData ? mData[1].replace(/\s+/g, ' ') : dataGeracaoGlobal;
    if (dataGeracao && !dataGeracaoGlobal) dataGeracaoGlobal = dataGeracao;

    const mEscola = headerText.match(/Escola:\s*(.+?)(?:\s+NR\.\s*Classe:|\n|$)/i);
    const escola = mEscola ? mEscola[1].trim() : escolaGlobal;
    if (escola && !escolaGlobal) escolaGlobal = escola;

    const mNrClasse = headerText.match(/NR\.\s*Classe:\s*(\d+)/i);
    const mTurma = headerText.match(/Turma:\s*(.+?)(?:\n|Ativos:|$)/i);

    const nrClasse = mNrClasse ? mNrClasse[1].trim() : '';
    const turmaSed = mTurma ? mTurma[1].replace(/\s+/g, ' ').trim() : '';
    const turmaCodigo = turmaSed ? extrairCodigoCanonicoTurma(turmaSed) : '';

    const mTipoEnsino = headerText.match(/Tipo\s+Ensino:\s*(.+?)(?:\s+Habilita|\s+Sala:|\n|$)/i);
    const tipoEnsino = mTipoEnsino ? mTipoEnsino[1].trim() : '';

    const mSala = headerText.match(/Sala:\s*([0-9A-Za-z]+)/i);
    const sala = mSala ? mSala[1].trim() : '';

    const mAtivos = headerText.match(/Ativos:\s*(\d+)/i);
    const mTransf = headerText.match(/Transferidos:\s*(\d+)/i);
    const mAband = headerText.match(/Abandonos:\s*(\d+)/i);
    const mNcom = headerText.match(/NCOM\.:\s*(\d+)/i);
    const mOutros = headerText.match(/Outros:\s*(\d+)/i);
    const mCad = headerText.match(/Cadastrados:\s*(\d+)/i);

    const alunosPagina = extrairAlunosDeLinhasPaginaSed(linhas, col);
    if (!alunosPagina.length && !nrClasse && !turmaSed) continue;

    // Se a página for continuação da turma anterior sem repetir cabeçalho, agrupa na turma anterior
    const chaveTurma = nrClasse || turmaCodigo || ultimaChaveTurma || `PAG_${p}`;
    ultimaChaveTurma = chaveTurma;

    const existente = mapaTurmas.get(chaveTurma);
    if (existente) {
      existente.alunos.push(...alunosPagina);
    } else {
      mapaTurmas.set(chaveTurma, {
        nrClasse: nrClasse || `PAG_${p}`,
        turmaSed: turmaSed || `Turma Página ${p}`,
        turmaCodigo: turmaCodigo || extrairCodigoCanonicoTurma(`Turma Página ${p}`),
        tipoEnsino,
        sala,
        anoLetivo,
        dataGeracao,
        escola,
        resumoTopo: {
          ativos: mAtivos ? Number(mAtivos[1]) : 0,
          transferidos: mTransf ? Number(mTransf[1]) : 0,
          abandonos: mAband ? Number(mAband[1]) : 0,
          ncom: mNcom ? Number(mNcom[1]) : 0,
          outros: mOutros ? Number(mOutros[1]) : 0,
          cadastrados: mCad ? Number(mCad[1]) : alunosPagina.length
        },
        alunos: alunosPagina
      });
    }
  }

  const turmas = Array.from(mapaTurmas.values());
  const totalAlunosSed = turmas.reduce((acc, t) => acc + t.alunos.length, 0);

  return {
    turmas,
    dataGeracaoRelatorio: dataGeracaoGlobal,
    escolaNome: escolaGlobal,
    anoLetivo: anoLetivoGlobal,
    totalAlunosSed
  };
}

/**
 * Permite também carregar um PDF exportado de uma Lista Piloto localmente (suporta múltiplas páginas,
 * colunas dinâmicas calibradas por cabeçalho/dados e nomes quebrados em 2+ linhas sem cortes).
 */
export async function extrairListaPilotoDeArquivoPdfLocal(
  file: File
): Promise<TurmaListaPilotoDrive> {
  const pdfjsLib = await carregarPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let tituloTopo = '';
  let classe = '';
  let sala = '';
  let horarios = '';
  let anoLetivo = String(new Date().getFullYear());
  let professora = '';

  const alunos: AlunoListaPilotoDrive[] = [];

  let xNrMin = 42;
  let xNrMaxRight = 62;
  let xNomeMin = 63;
  let xSitMin = 230;
  let xMovMin = 278;
  let xNascMin = 312;
  let xRaMin = 365;
  let xImMin = 445;
  let xObsMin = 480;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const linhas = agruparItensPorLinhaPdf(tc.items || [], 2.8);

    let headerY: number | null = null;
    for (const linha of linhas) {
      const fullLine = unirItensTextoPdf(linha.items);
      const upper = removerAcentos(fullLine).toUpperCase();

      if (/\bNOME\b/.test(upper) && /\b(RA|R\.A\.|NASC|SIT|RM)\b/.test(upper)) {
        headerY = linha.y;
        let hNr: PdfTextItem | undefined;
        let hSit: PdfTextItem | undefined;
        let hMov: PdfTextItem | undefined;
        let hNasc: PdfTextItem | undefined;
        let hRa: PdfTextItem | undefined;
        let hIm: PdfTextItem | undefined;
        let hObs: PdfTextItem | undefined;

        for (const it of linha.items) {
          const t = removerAcentos(it.str).toUpperCase().trim();
          if (!hNr && /^(N[º°O]?|NR\.?|NUM\.?)$/.test(t) && it.x >= 25 && it.x < 95) hNr = it;
          else if (!hSit && /^SIT/.test(t)) hSit = it;
          else if (!hMov && /(MOV|DATA\s*MOV)/.test(t)) hMov = it;
          else if (!hNasc && /NASC/.test(t)) hNasc = it;
          else if (!hRa && /^R\.?A\.?$/.test(t)) hRa = it;
          else if (!hIm && /^(IM|IMAGEM)$/.test(t)) hIm = it;
          else if (!hObs && /^OBS/.test(t)) hObs = it;
        }
        if (hNr) {
          xNrMin = Math.max(20, hNr.x - 6);
          xNrMaxRight = hNr.right + 4;
          xNomeMin = hNr.right + 2;
        }
        if (hSit) xSitMin = hSit.x - 6;
        if (hMov) xMovMin = hMov.x - 6;
        if (hNasc) xNascMin = hNasc.x - 6;
        if (hRa) xRaMin = hRa.x - 8;
        if (hIm) xImMin = hIm.x - 6;
        if (hObs) xObsMin = hObs.x - 6;
        break;
      }

      if (p === 1) {
        if (!tituloTopo && linha.y > 750) tituloTopo = fullLine;
        const mCl = fullLine.match(/CLASSE:\s*(.+?)(?:\s+HOR[AÁ]RIOS:|$)/i);
        if (mCl) classe = mCl[1].trim();
        const mSl = fullLine.match(/SALA\s+([0-9A-Za-z]+)/i);
        if (mSl) sala = mSl[1].trim();
        const mHr = fullLine.match(/HOR[AÁ]RIOS:\s*(.+?)(?:\s+ANO\s+LETIVO:|$)/i);
        if (mHr) horarios = mHr[1].trim();
        const mAno = fullLine.match(/ANO\s+LETIVO:\s*(\d{4})/i);
        if (mAno) anoLetivo = mAno[1].trim();
        const mPr = fullLine.match(/PROFESSORA?:\s*(.+)$/i);
        if (mPr) professora = mPr[1].trim();
      }
    }

    // Calibração rápida pelos dados da página (evita cortes se o cabeçalho estiver deslocado)
    const nascXs: number[] = [];
    const sitXs: number[] = [];
    const nrRights: number[] = [];
    for (const linha of linhas) {
      if (headerY !== null && linha.y >= headerY - 2) continue;
      const nascIt = linha.items.find((i) => i.x >= 220 && ehTokenDataPdf(i.str));
      if (nascIt) nascXs.push(nascIt.x);
      const sitIt = linha.items.find((i) => i.x >= 180 && i.x < 330 && ehTokenSituacaoPdf(i.str));
      if (sitIt) sitXs.push(sitIt.x);
      const nrIt = linha.items.find((i) => i.x >= xNrMin - 4 && i.x <= xNrMaxRight + 6 && /^\d{1,2}$/.test(i.str));
      if (nrIt && nascIt) nrRights.push(nrIt.right);
    }
    if (nrRights.length) {
      xNrMaxRight = Math.max(...nrRights);
      xNomeMin = xNrMaxRight + 1.5;
    }
    if (sitXs.length) xSitMin = Math.min(xSitMin, Math.min(...sitXs) - 4);
    if (nascXs.length) xNascMin = Math.min(...nascXs) - 5;

    interface LocalRowEntry {
      kind: 'STUDENT' | 'CONT';
      y: number;
      aluno?: AlunoListaPilotoDrive;
      nomeExtra?: string;
      imExtra?: string;
      obsExtra?: string;
    }
    const entries: LocalRowEntry[] = [];

    for (const linha of linhas) {
      if (headerY !== null && linha.y >= headerY - 2) continue;
      if (headerY === null && p === 1 && linha.y > 720) continue;

      const items = linha.items;
      const fullLine = unirItensTextoPdf(items);
      if (ehLinhaRodapeOuCabecalhoSed(fullLine)) continue;

      const nrItem = items.find(
        (i) => i.x >= xNrMin - 4 && i.x <= xNrMaxRight + 6 && /^\d{1,2}$/.test(i.str)
      );
      const rmItem = items.find((i) => i.x < xNrMin && i !== nrItem && /^\d+$/.test(i.str));
      const xInicioNome = nrItem ? nrItem.x + 0.5 : xNomeMin - 6;

      const nomeItems = items.filter((i) => i !== nrItem && i !== rmItem && i.x >= xInicioNome && i.x < xSitMin);
      const sitItems = items.filter((i) => i.x >= xSitMin && i.x < xMovMin);
      const movItems = items.filter((i) => i.x >= xMovMin && i.x < xNascMin);
      const nascItems = items.filter((i) => i.x >= xNascMin && i.x < xRaMin);
      const raItems = items.filter((i) => i.x >= xRaMin && i.x < xImMin);
      const imItems = items.filter((i) => i.x >= xImMin && i.x < xObsMin);
      const obsItems = items.filter((i) => i.x >= xObsMin);

      if (nrItem) {
        const nomeBruto = unirItensTextoPdf(nomeItems);
        const sitVal = unirItensTextoPdf(sitItems);
        const movVal = unirItensTextoPdf(movItems);
        const raColVal = unirItensTextoPdf(raItems);
        const separadoLocal = separarRaAcopladoDoNome(nomeBruto, raColVal, '', '');
        const nomeFinal = separadoLocal.nome || nomeBruto;
        const raVal = raColVal || separadoLocal.raFormatado;
        const nr = Number(nrItem.str);

        entries.push({
          kind: 'STUDENT',
          y: linha.y,
          aluno: {
            linhaPlanilha: nr + 4,
            rm: rmItem ? rmItem.str : '',
            nr,
            nome: nomeFinal,
            nomeNormalizado: normalizarNomeAluno(nomeFinal),
            situacao: sitVal,
            situacaoNormalizada: normalizarSituacaoEscolar(sitVal),
            dataMovimentacao: movVal,
            dataMovimentacaoCurta: extrairDiaMesCurto(movVal),
            dataNascimento: unirItensTextoPdf(nascItems),
            ra: raVal,
            raLimpo: extrairRaBaseLimpo(raVal),
            direitoImagem: unirItensTextoPdf(imItems),
            observacoes: unirItensTextoPdf(obsItems)
          }
        });
      } else {
        const nomeExtra = unirItensTextoPdf(
          items.filter((i) => i.x >= xNomeMin - 10 && i.x < xSitMin && !ehTokenDataPdf(i.str))
        );
        const imExtra = unirItensTextoPdf(imItems);
        const obsExtra = unirItensTextoPdf(obsItems);
        if (nomeExtra || imExtra || obsExtra) {
          entries.push({ kind: 'CONT', y: linha.y, nomeExtra, imExtra, obsExtra });
        }
      }
    }

    // 2ª passagem: vincular continuações de nome/IM/OBS ao aluno correto (acima ou abaixo)
    const anexarLocal = (
      alvo: AlunoListaPilotoDrive,
      cont: LocalRowEntry,
      pos: 'PREPEND' | 'APPEND'
    ) => {
      if (cont.nomeExtra) {
        alvo.nome =
          pos === 'PREPEND'
            ? `${cont.nomeExtra} ${alvo.nome}`.replace(/\s+/g, ' ').trim()
            : `${alvo.nome} ${cont.nomeExtra}`.replace(/\s+/g, ' ').trim();
        alvo.nomeNormalizado = normalizarNomeAluno(alvo.nome);
      }
      if (cont.imExtra && !alvo.direitoImagem) {
        alvo.direitoImagem = cont.imExtra;
      }
      if (cont.obsExtra) {
        alvo.observacoes = `${alvo.observacoes} ${cont.obsExtra}`.replace(/\s+/g, ' ').trim();
      }
    };

    let ultimoYLocal = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.kind === 'STUDENT' && e.aluno) {
        alunos.push(e.aluno);
        ultimoYLocal = e.y;
        continue;
      }
      let prevS: LocalRowEntry | null = null;
      for (let k = i - 1; k >= 0; k--) {
        if (entries[k].kind === 'STUDENT') {
          prevS = entries[k];
          break;
        }
      }
      let nextS: LocalRowEntry | null = null;
      for (let k = i + 1; k < entries.length; k++) {
        if (entries[k].kind === 'STUDENT') {
          nextS = entries[k];
          break;
        }
      }
      const refPrevY = prevS ? Math.min(prevS.y, ultimoYLocal) : Infinity;
      const dyPrev = prevS ? refPrevY - e.y : Infinity;
      const dyNext = nextS ? e.y - nextS.y : Infinity;

      if (!prevS && nextS?.aluno && dyNext <= 26) {
        anexarLocal(nextS.aluno, e, 'PREPEND');
      } else if (prevS?.aluno && nextS?.aluno) {
        const nextSemNome =
          !nextS.aluno.nome && Boolean(e.nomeExtra) && dyNext <= 22 && dyNext <= dyPrev + 1;
        const bemMaisPerto = dyNext < dyPrev - 1.5 && dyNext <= 16 && dyPrev > 12 && Boolean(prevS.aluno.nome);
        if (nextSemNome || bemMaisPerto) {
          anexarLocal(nextS.aluno, e, 'PREPEND');
        } else if (dyPrev <= 30) {
          anexarLocal(prevS.aluno, e, 'APPEND');
          ultimoYLocal = e.y;
        }
      } else if (prevS?.aluno && dyPrev <= 30) {
        anexarLocal(prevS.aluno, e, 'APPEND');
        ultimoYLocal = e.y;
      }
    }
  }

  const alunosValidos = alunos.filter((a) => Boolean(a.nome));

  const turmaExibicao = obterNomeTurmaDaPlanilha(file.name) || classe || tituloTopo;
  const turmaCodigo = extrairCodigoCanonicoTurma(file.name || `${classe} ${tituloTopo}`);

  return {
    idUnico: `local-pdf::${file.name}`,
    planilhaId: '',
    planilhaNome: file.name,
    planilhaUrl: '',
    mimeType: 'application/pdf',
    editavelNoSheets: false,
    nomeAba: 'PDF Local',
    turmaCodigo,
    turmaExibicao,
    sala,
    professora,
    horarios,
    anoLetivo,
    linhaCabecalho: 4,
    ultimaLinhaComAluno: alunosValidos.length + 4,
    proximaLinhaDisponivel: alunosValidos.length + 5,
    totalAlunos: alunosValidos.length,
    totalAtivos: alunosValidos.filter((a) => a.situacaoNormalizada === 'ATIVO').length,
    totalMovimentados: alunosValidos.filter((a) => a.situacaoNormalizada !== 'ATIVO').length,
    alunos: alunosValidos
  };
}

export interface IndiceRmAnoAnterior {
  porRa: Map<string, RegistroRmAnoAnterior>;
  porNome: Map<string, RegistroRmAnoAnterior>;
  totalComRm: number;
}

/**
 * Indexa todos os alunos com RM preenchido das Listas Piloto do ano anterior,
 * priorizando o cruzamento exato pelo RA (sem zeros à esquerda e sem dígito).
 */
export function construirIndiceRmAnoAnterior(
  turmasAnoAnterior: TurmaListaPilotoDrive[]
): IndiceRmAnoAnterior {
  const porRa = new Map<string, RegistroRmAnoAnterior>();
  const porNome = new Map<string, RegistroRmAnoAnterior>();
  const nomesDuplicados = new Set<string>();
  let totalComRm = 0;

  for (const turma of turmasAnoAnterior || []) {
    const turmaAnterior = obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao);
    for (const al of turma.alunos || []) {
      const rm = String(al.rm || '').trim();
      if (!rm) continue;

      const raLimpo = al.raLimpo || extrairRaBaseLimpo(al.ra || '');
      const nomeNorm = al.nomeNormalizado || normalizarNomeAluno(al.nome || '');
      const reg: RegistroRmAnoAnterior = {
        rm,
        raLimpo,
        raOriginal: al.ra || '',
        nome: al.nome || '',
        nomeNormalizado: nomeNorm,
        dataNascimento: al.dataNascimento || '',
        turmaAnterior
      };

      totalComRm++;
      if (raLimpo) {
        const atual = porRa.get(raLimpo);
        // Prioriza manter um registro de aluno ATIVO caso o mesmo RA apareça remanejado em 2 turmas
        if (!atual || al.situacaoNormalizada === 'ATIVO') {
          porRa.set(raLimpo, reg);
        }
      }
      if (nomeNorm) {
        if (porNome.has(nomeNorm) && porNome.get(nomeNorm)?.rm !== rm) {
          nomesDuplicados.add(nomeNorm);
        } else {
          porNome.set(nomeNorm, reg);
        }
      }
    }
  }

  for (const dup of nomesDuplicados) {
    porNome.delete(dup);
  }

  return { porRa, porNome, totalComRm };
}

export function buscarRmNoAnoAnterior(
  indice: IndiceRmAnoAnterior | null | undefined,
  raLimpo: string,
  nomeNormalizado?: string,
  dataNascimento?: string
): RegistroRmAnoAnterior | null {
  if (!indice || indice.totalComRm === 0) return null;

  // 1. Cruzamento principal: RA (exato, independente de zeros à esquerda ou dígito)
  const raBase = extrairRaBaseLimpo(raLimpo || '');
  if (raBase && indice.porRa.has(raBase)) {
    return indice.porRa.get(raBase) || null;
  }

  // 2. Fallback seguro por Nome completo normalizado (somente se RA não localizou)
  const nomeNorm = nomeNormalizado ? normalizarNomeAluno(nomeNormalizado) : '';
  if (nomeNorm && indice.porNome.has(nomeNorm)) {
    const cand = indice.porNome.get(nomeNorm)!;
    if (
      !dataNascimento ||
      !cand.dataNascimento ||
      dataNascimento.trim() === cand.dataNascimento.trim()
    ) {
      return cand;
    }
  }

  return null;
}

/**
 * Permite cruzar e preencher RMs do ano anterior diretamente nas Listas Piloto atuais
 * pelo RA, mesmo antes de subir um PDF da SED.
 */
export function gerarComparacaoApenasRmAnoAnterior(
  turmasPilotoRaw: TurmaListaPilotoDrive[],
  indiceRmAnoAnterior: IndiceRmAnoAnterior
): ComparacaoTurmaPiloto[] {
  const turmasPiloto: TurmaListaPilotoDrive[] = (turmasPilotoRaw || []).map((p) => {
    const nomePelaPlanilha = obterNomeTurmaDaPlanilha(p.planilhaNome || p.turmaExibicao);
    const codigoPelaPlanilha = extrairCodigoCanonicoTurma(p.planilhaNome || nomePelaPlanilha);
    return {
      ...p,
      turmaExibicao: nomePelaPlanilha || p.planilhaNome || p.turmaExibicao,
      turmaCodigo:
        codigoPelaPlanilha && /^(FUND_|PRE_|AEE_)/.test(codigoPelaPlanilha)
          ? codigoPelaPlanilha
          : p.turmaCodigo
    };
  });

  const resultados: ComparacaoTurmaPiloto[] = [];

  for (const turma of turmasPiloto) {
    const mudancas: MudancaDetectadaPiloto[] = [];
    for (const al of turma.alunos || []) {
      if (String(al.rm || '').trim()) continue;
      const matchRm = buscarRmNoAnoAnterior(
        indiceRmAnoAnterior,
        al.raLimpo || al.ra,
        al.nomeNormalizado || al.nome,
        al.dataNascimento
      );
      if (!matchRm) continue;

      mudancas.push({
        id: `${turma.idUnico}::nr-${al.nr}::rm-anterior`,
        tipo: 'COMPLEMENTO_RM',
        selecionada: true,
        linhaPlanilha: al.linhaPlanilha,
        nr: al.nr,
        nome: al.nome,
        rmAtual: '',
        situacaoAtual: al.situacao || 'ATIVO',
        dataMovAtual: al.dataMovimentacao,
        raAtual: al.ra,
        imAtual: al.direitoImagem,
        obsAtual: al.observacoes,
        situacaoSed: al.situacaoNormalizada || 'ATIVO',
        dataMovSedCompleta: al.dataMovimentacao,
        dataMovSedCurta: al.dataMovimentacaoCurta,
        dataNascimentoSed: al.dataNascimento,
        raFormatadoSed: al.ra || matchRm.raOriginal,
        deficienciaSed: '',
        rmGravar: matchRm.rm,
        situacaoGravar: al.situacao,
        dataMovGravar: al.dataMovimentacao,
        dataNascimentoGravar: al.dataNascimento,
        raGravar: al.ra || matchRm.raOriginal,
        direitoImagemGravar: al.direitoImagem,
        observacoesGravar: al.observacoes,
        rmOrigemAnoAnterior: matchRm.turmaAnterior,
        descricaoMudanca: `RM ${matchRm.rm} recuperado do ano anterior (${matchRm.turmaAnterior}) pelo RA.`
      });
    }

    resultados.push({
      idComparacao: `rm-sync::${turma.idUnico}`,
      turmaCodigo: turma.turmaCodigo,
      nomeExibicao: turma.turmaExibicao || turma.planilhaNome,
      turmaSed: null,
      turmaPiloto: turma,
      statusSala: mudancas.length > 0 ? 'COM_ALTERACOES' : 'OK_SEM_ALTERACAO',
      novosAlunosCount: 0,
      novasMovimentacoesCount: 0,
      complementoRmCount: mudancas.length,
      divergenciasDadosCount: 0,
      duplicadosNaPilotoCount: 0,
      naoConstamNoSedCount: 0,
      foraDeOrdemOuComEspacos: false,
      motivoOrganizacao: '',
      extrasNaPiloto: [],
      mudancas
    });
  }

  return resultados;
}

/**
 * Compara todas as turmas do Relatório SED com as Listas Piloto carregadas do Google Drive
 */
export function compararRelatorioSedComListasPiloto(
  turmasSed: TurmaRelatorioSed[],
  turmasPilotoRaw: TurmaListaPilotoDrive[],
  dataChegadaPadrao?: string,
  indiceRmAnoAnterior?: IndiceRmAnoAnterior | null
): ComparacaoTurmaPiloto[] {
  // Garantir que o nome de exibição e o código canônico de cada Lista Piloto venham sempre do nome da planilha
  const turmasPiloto: TurmaListaPilotoDrive[] = (turmasPilotoRaw || []).map((p) => {
    const nomePelaPlanilha = obterNomeTurmaDaPlanilha(p.planilhaNome || p.turmaExibicao);
    const codigoPelaPlanilha = extrairCodigoCanonicoTurma(p.planilhaNome || nomePelaPlanilha);
    return {
      ...p,
      turmaExibicao: nomePelaPlanilha || p.planilhaNome || p.turmaExibicao,
      turmaCodigo:
        codigoPelaPlanilha && /^(FUND_|PRE_|AEE_)/.test(codigoPelaPlanilha)
          ? codigoPelaPlanilha
          : p.turmaCodigo
    };
  });

  const pilotosUsados = new Set<string>();
  const resultados: ComparacaoTurmaPiloto[] = [];

  // Data padrão de chegada sugerida para alunos novos (DD/MM)
  const hoje = new Date();
  const diaMesHoje = `${('0' + hoje.getDate()).slice(-2)}/${('0' + (hoje.getMonth() + 1)).slice(-2)}`;
  const diaMesRelatorio =
    dataChegadaPadrao ||
    (turmasSed[0]?.dataGeracao ? extrairDiaMesCurto(turmasSed[0].dataGeracao) : '') ||
    diaMesHoje;

  for (const tSed of turmasSed) {
    // 1. Tentar match exato por código canônico (ex: FUND_1A === FUND_1A)
    let matchPiloto = turmasPiloto.find(
      (p) => !pilotosUsados.has(p.idUnico) && p.turmaCodigo === tSed.turmaCodigo
    );

    // 2. Fallback para Educação Infantil quando o nome da planilha tem "PRE A" sem o número da etapa
    if (!matchPiloto && tSed.turmaCodigo.startsWith('PRE_')) {
      const letra = tSed.turmaCodigo.slice(-1);
      matchPiloto = turmasPiloto.find(
        (p) =>
          !pilotosUsados.has(p.idUnico) &&
          p.turmaCodigo.startsWith('PRE_') &&
          p.turmaCodigo.endsWith(letra)
      );
    }

    // 3. Fallback inteligente por sobreposição de RAs/Nomes dos alunos (>35% em comum)
    if (!matchPiloto && tSed.alunos.length > 0) {
      const rasSed = new Set(tSed.alunos.map((a) => a.raLimpo).filter(Boolean));
      const nomesSed = new Set(tSed.alunos.map((a) => a.nomeNormalizado).filter(Boolean));

      let melhorScore = 0;
      let melhorCandidato: TurmaListaPilotoDrive | undefined;

      for (const cand of turmasPiloto) {
        if (pilotosUsados.has(cand.idUnico) || cand.alunos.length === 0) continue;
        let matches = 0;
        for (const alP of cand.alunos) {
          if ((alP.raLimpo && rasSed.has(alP.raLimpo)) || nomesSed.has(alP.nomeNormalizado)) {
            matches++;
          }
        }
        const score = matches / Math.max(1, Math.min(tSed.alunos.length, cand.alunos.length));
        if (score > 0.35 && score > melhorScore) {
          melhorScore = score;
          melhorCandidato = cand;
        }
      }
      matchPiloto = melhorCandidato;
    }

    if (!matchPiloto) {
      resultados.push({
        idComparacao: `sed-only::${tSed.nrClasse || tSed.turmaCodigo}`,
        turmaCodigo: tSed.turmaCodigo,
        nomeExibicao: formatarNomeCurtoTurma(tSed.turmaSed, tSed.turmaCodigo),
        turmaSed: tSed,
        turmaPiloto: null,
        statusSala: 'SEM_PLANILHA_DRIVE',
        novosAlunosCount: 0,
        novasMovimentacoesCount: 0,
        complementoRmCount: 0,
        divergenciasDadosCount: 0,
        duplicadosNaPilotoCount: 0,
        naoConstamNoSedCount: 0,
        foraDeOrdemOuComEspacos: false,
        motivoOrganizacao: '',
        extrasNaPiloto: [],
        mudancas: []
      });
      continue;
    }

    pilotosUsados.add(matchPiloto.idUnico);
    const analise = analisarDiferencasTurmaPiloto(
      tSed,
      matchPiloto,
      diaMesRelatorio,
      indiceRmAnoAnterior
    );
    const mudancas = analise.mudancas;
    const extrasNaPiloto = analise.extrasNaPiloto;

    const novosAlunosCount = mudancas.filter((m) => m.tipo === 'NOVO_ALUNO').length;
    const novasMovimentacoesCount = mudancas.filter(
      (m) => m.tipo === 'NOVA_MOVIMENTACAO' || m.tipo === 'ALTERACAO_SITUACAO'
    ).length;
    const complementoRmCount = mudancas.filter((m) => m.tipo === 'COMPLEMENTO_RM').length;
    const divergenciasDadosCount = mudancas.filter((m) => m.tipo === 'DIVERGENCIA_DADOS').length;
    const duplicadosNaPilotoCount = extrasNaPiloto.filter(
      (e) => e.tipo === 'DUPLICADO_NA_PILOTO'
    ).length;
    const naoConstamNoSedCount = extrasNaPiloto.filter(
      (e) => e.tipo === 'NAO_CONSTA_NO_SED'
    ).length;

    const temAlteracaoPrincipal =
      novosAlunosCount > 0 ||
      novasMovimentacoesCount > 0 ||
      complementoRmCount > 0 ||
      divergenciasDadosCount > 0 ||
      mudancas.some((m) => m.selecionada) ||
      duplicadosNaPilotoCount > 0 ||
      naoConstamNoSedCount > 0 ||
      analise.foraDeOrdemOuComEspacos;

    resultados.push({
      idComparacao: `${tSed.turmaCodigo}::${matchPiloto.idUnico}`,
      turmaCodigo: tSed.turmaCodigo,
      nomeExibicao:
        matchPiloto.turmaExibicao || formatarNomeCurtoTurma(tSed.turmaSed, tSed.turmaCodigo),
      turmaSed: tSed,
      turmaPiloto: matchPiloto,
      statusSala: temAlteracaoPrincipal ? 'COM_ALTERACOES' : 'OK_SEM_ALTERACAO',
      novosAlunosCount,
      novasMovimentacoesCount,
      complementoRmCount,
      divergenciasDadosCount,
      duplicadosNaPilotoCount,
      naoConstamNoSedCount,
      foraDeOrdemOuComEspacos: analise.foraDeOrdemOuComEspacos,
      motivoOrganizacao: analise.motivoOrganizacao,
      extrasNaPiloto,
      mudancas
    });
  }

  // Adicionar listas piloto do Drive que não estavam no PDF da SED
  for (const pRestante of turmasPiloto) {
    if (pilotosUsados.has(pRestante.idUnico)) continue;
    resultados.push({
      idComparacao: `piloto-only::${pRestante.idUnico}`,
      turmaCodigo: pRestante.turmaCodigo,
      nomeExibicao: pRestante.turmaExibicao || pRestante.planilhaNome,
      turmaSed: null,
      turmaPiloto: pRestante,
      statusSala: 'SEM_TURMA_SED',
      novosAlunosCount: 0,
      novasMovimentacoesCount: 0,
      complementoRmCount: 0,
      divergenciasDadosCount: 0,
      duplicadosNaPilotoCount: 0,
      naoConstamNoSedCount: 0,
      foraDeOrdemOuComEspacos: false,
      motivoOrganizacao: '',
      extrasNaPiloto: [],
      mudancas: []
    });
  }

  return resultados;
}

const CONECTORES_NOME_IGNORAR = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'DI', 'DEL']);

function normalizarDataNascComparacao(dataStr?: string): string {
  const m = String(dataStr || '')
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return '';
  const dia = ('0' + m[1]).slice(-2);
  const mes = ('0' + m[2]).slice(-2);
  const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${dia}/${mes}/${ano}`;
}

function extrairDigitoRa(raStr?: string): string {
  const limpo = String(raStr || '')
    .toUpperCase()
    .replace(/\bSP\b/g, '')
    .trim();
  if (!limpo) return '';
  const m = limpo.match(/(?:[-–/]|\s+)([0-9X])$/);
  return m ? m[1] : '';
}

function rasSaoEquivalentes(
  raLimpoPiloto?: string,
  raPilotoRaw?: string,
  raLimpoSed?: string,
  digSed?: string
): boolean {
  if (!raLimpoPiloto || !raLimpoSed) return false;
  if (raLimpoPiloto === raLimpoSed) return true;
  const digPiloto = extrairDigitoRa(raPilotoRaw);
  const dSed = String(digSed || '').toUpperCase().trim();
  if (!digPiloto && dSed && raLimpoPiloto === `${raLimpoSed}${dSed}`) {
    return true;
  }
  return false;
}

function rasConflitam(
  raLimpoPiloto?: string,
  raPilotoRaw?: string,
  raLimpoSed?: string,
  digSed?: string
): boolean {
  if (!raLimpoPiloto || !raLimpoSed) return false;
  return !rasSaoEquivalentes(raLimpoPiloto, raPilotoRaw, raLimpoSed, digSed);
}

function datasNascimentoConflitam(nasc1?: string, nasc2?: string): boolean {
  const d1 = normalizarDataNascComparacao(nasc1);
  const d2 = normalizarDataNascComparacao(nasc2);
  return Boolean(d1 && d2 && d1 !== d2);
}

function normalizarNomeSemRaEmbutido(nomeBruto: string): string {
  const separado = separarRaAcopladoDoNome(nomeBruto || '', '', '', '');
  return normalizarNomeAluno(separado.nome || nomeBruto);
}

function extrairTokensSignificativosNome(nomeNorm: string): string[] {
  return nomeNorm
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !CONECTORES_NOME_IGNORAR.has(t));
}

function similaridadeTokenLevenshtein(a: string, b: string): number {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (!maxLen) return 1;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return 1 - dp[b.length] / maxLen;
}

/**
 * Compara dois nomes de forma segura contra homônimos de primeiro nome e gêmeos.
 * NUNCA aceita apenas primeiro nome igual e NUNCA confunde gêmeos (ex: ANA CLARA vs ANA JULIA).
 */
function nomesCompativeisVariacaoLeve(
  nomePilotoBruto: string,
  nomeSedBruto: string,
  mesmoNr: boolean,
  mesmaDataNasc: boolean
): boolean {
  const nPiloto = normalizarNomeSemRaEmbutido(nomePilotoBruto);
  const nSed = normalizarNomeAluno(nomeSedBruto);
  if (!nPiloto || !nSed) return false;
  if (nPiloto === nSed) return true;

  const tPiloto = extrairTokensSignificativosNome(nPiloto);
  const tSed = extrairTokensSignificativosNome(nSed);
  if (tPiloto.length < 2 || tSed.length < 2) return false;

  const simPrimeiro = similaridadeTokenLevenshtein(tPiloto[0], tSed[0]);
  const simUltimo = similaridadeTokenLevenshtein(
    tPiloto[tPiloto.length - 1],
    tSed[tSed.length - 1]
  );

  // Caso A: mesma quantidade de palavras -> primeiro + último >= 0.80 e cada palavra >= 0.80 (máx 2 diferenças)
  if (tPiloto.length === tSed.length) {
    if (simPrimeiro < 0.8 || simUltimo < 0.8) return false;
    let diferencas = 0;
    for (let i = 0; i < tPiloto.length; i++) {
      const sim = similaridadeTokenLevenshtein(tPiloto[i], tSed[i]);
      if (sim < 0.8) return false;
      if (tPiloto[i] !== tSed[i]) diferencas++;
    }
    return diferencas <= 2;
  }

  // Caso B: um nome é versão abreviada/cortada do outro (todos os tokens do menor aparecem no maior)
  const menor = tPiloto.length < tSed.length ? tPiloto : tSed;
  const maior = tPiloto.length < tSed.length ? tSed : tPiloto;
  const todosDoMenorNoMaior = menor.every((tokMenor) =>
    maior.some((tokMaior) => similaridadeTokenLevenshtein(tokMenor, tokMaior) >= 0.85)
  );
  if (todosDoMenorNoMaior && (mesmaDataNasc || (mesmoNr && menor.length >= 2))) {
    // Exigir pelo menos 2 tokens coincidentes e não permitir apenas 1º nome
    return menor.length >= 2;
  }

  return false;
}

function unirObservacoesSemDuplicar(obsPrincipal: string, obsExtra: string): string {
  const partes: string[] = [];
  const vistos = new Set<string>();
  for (const raw of [obsPrincipal, obsExtra]) {
    const blocos = String(raw || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const b of blocos) {
      const chave = removerAcentos(b).toUpperCase().replace(/\s+/g, ' ');
      if (!vistos.has(chave)) {
        vistos.add(chave);
        partes.push(b);
      }
    }
  }
  return partes.join(' | ');
}

export interface AnaliseDiferencasTurmaPiloto {
  mudancas: MudancaDetectadaPiloto[];
  extrasNaPiloto: RegistroExtraPiloto[];
  foraDeOrdemOuComEspacos: boolean;
  motivoOrganizacao: string;
}

export function analisarDiferencasTurmaPiloto(
  turmaSed: TurmaRelatorioSed,
  turmaPiloto: TurmaListaPilotoDrive,
  diaMesChegadaPadrao: string,
  indiceRmAnoAnterior?: IndiceRmAnoAnterior | null
): AnaliseDiferencasTurmaPiloto {
  const mudancas: MudancaDetectadaPiloto[] = [];
  const extrasNaPiloto: RegistroExtraPiloto[] = [];
  const linhasPilotoUsadas = new Set<number>();
  const pareamento = new Map<number, AlunoListaPilotoDrive>();

  const escolherMelhorCandidato = (
    candidatos: AlunoListaPilotoDrive[],
    alSed: AlunoRelatorioSed
  ): AlunoListaPilotoDrive | undefined => {
    if (!candidatos.length) return undefined;
    if (candidatos.length === 1) return candidatos[0];
    const nascSed = normalizarDataNascComparacao(alSed.dataNascimento);
    return candidatos
      .slice()
      .sort((a, b) => {
        const scoreA =
          (a.nr === alSed.nr ? 4 : 0) +
          (nascSed && normalizarDataNascComparacao(a.dataNascimento) === nascSed ? 2 : 0) +
          (normalizarNomeSemRaEmbutido(a.nome) === alSed.nomeNormalizado ? 1 : 0) +
          (a.rm ? 0.5 : 0);
        const scoreB =
          (b.nr === alSed.nr ? 4 : 0) +
          (nascSed && normalizarDataNascComparacao(b.dataNascimento) === nascSed ? 2 : 0) +
          (normalizarNomeSemRaEmbutido(b.nome) === alSed.nomeNormalizado ? 1 : 0) +
          (b.rm ? 0.5 : 0);
        return scoreB - scoreA || a.linhaPlanilha - b.linhaPlanilha;
      })[0];
  };

  // PASSO 1: Pareamento prioritário por RA equivalente (mesmo se o Nº mudou ou se o RA estava sem hífen)
  turmaSed.alunos.forEach((alSed, idxSed) => {
    if (!alSed.raLimpo) return;
    const digSed = alSed.digRa || extrairDigitoRa(alSed.raFormatado);
    const candidatos = turmaPiloto.alunos.filter(
      (p) =>
        !linhasPilotoUsadas.has(p.linhaPlanilha) &&
        rasSaoEquivalentes(p.raLimpo, p.ra, alSed.raLimpo, digSed)
    );
    const escolhido = escolherMelhorCandidato(candidatos, alSed);
    if (escolhido) {
      linhasPilotoUsadas.add(escolhido.linhaPlanilha);
      pareamento.set(idxSed, escolhido);
    }
  });

  // PASSO 2: Pareamento por Nome Completo exato (sem conflito de RA nem de Data de Nascimento)
  turmaSed.alunos.forEach((alSed, idxSed) => {
    if (pareamento.has(idxSed) || !alSed.nomeNormalizado) return;
    const digSed = alSed.digRa || extrairDigitoRa(alSed.raFormatado);
    const candidatos = turmaPiloto.alunos.filter((p) => {
      if (linhasPilotoUsadas.has(p.linhaPlanilha)) return false;
      if (rasConflitam(p.raLimpo, p.ra, alSed.raLimpo, digSed)) return false;
      if (datasNascimentoConflitam(p.dataNascimento, alSed.dataNascimento)) return false;
      return (
        p.nomeNormalizado === alSed.nomeNormalizado ||
        normalizarNomeSemRaEmbutido(p.nome) === alSed.nomeNormalizado
      );
    });
    const escolhido = escolherMelhorCandidato(candidatos, alSed);
    if (escolhido) {
      linhasPilotoUsadas.add(escolhido.linhaPlanilha);
      pareamento.set(idxSed, escolhido);
    }
  });

  // PASSO 3: Pareamento por variação leve de grafia ou nome cortado (sempre bloqueando gêmeos e homônimos)
  turmaSed.alunos.forEach((alSed, idxSed) => {
    if (pareamento.has(idxSed) || !alSed.nomeNormalizado) return;
    const digSed = alSed.digRa || extrairDigitoRa(alSed.raFormatado);
    const nascSed = normalizarDataNascComparacao(alSed.dataNascimento);
    const candidatos = turmaPiloto.alunos.filter((p) => {
      if (linhasPilotoUsadas.has(p.linhaPlanilha)) return false;
      if (rasConflitam(p.raLimpo, p.ra, alSed.raLimpo, digSed)) return false;
      if (datasNascimentoConflitam(p.dataNascimento, alSed.dataNascimento)) return false;
      const mesmaDataNasc = Boolean(
        nascSed && normalizarDataNascComparacao(p.dataNascimento) === nascSed
      );
      return nomesCompativeisVariacaoLeve(p.nome, alSed.nome, p.nr === alSed.nr, mesmaDataNasc);
    });
    const escolhido = escolherMelhorCandidato(candidatos, alSed);
    if (escolhido) {
      linhasPilotoUsadas.add(escolhido.linhaPlanilha);
      pareamento.set(idxSed, escolhido);
    }
  });

  // PASSO 4: Auditar linhas excedentes na Lista Piloto (duplicados reais + alunos não encontrados no SED)
  const dadosPreservadosPorLinhaPrincipal = new Map<
    number,
    {
      rm: string;
      direitoImagem: string;
      observacoes: string;
      dataNascimento: string;
      linhaOrigem: number;
    }
  >();

  for (const alSobrou of turmaPiloto.alunos) {
    if (linhasPilotoUsadas.has(alSobrou.linhaPlanilha)) continue;

    let parRelacionado: { alSed: AlunoRelatorioSed; alPrincipal: AlunoListaPilotoDrive } | null =
      null;

    for (let idxSed = 0; idxSed < turmaSed.alunos.length; idxSed++) {
      const alPrincipal = pareamento.get(idxSed);
      if (!alPrincipal) continue;
      const alSed = turmaSed.alunos[idxSed];
      const digSed = alSed.digRa || extrairDigitoRa(alSed.raFormatado);

      const mesmoRa =
        rasSaoEquivalentes(alSobrou.raLimpo, alSobrou.ra, alSed.raLimpo, digSed) ||
        (alSobrou.raLimpo && alPrincipal.raLimpo && alSobrou.raLimpo === alPrincipal.raLimpo);

      const mesmoNomeExato =
        !rasConflitam(alSobrou.raLimpo, alSobrou.ra, alSed.raLimpo, digSed) &&
        !datasNascimentoConflitam(alSobrou.dataNascimento, alSed.dataNascimento) &&
        (normalizarNomeSemRaEmbutido(alSobrou.nome) === alSed.nomeNormalizado ||
          normalizarNomeSemRaEmbutido(alSobrou.nome) ===
            normalizarNomeSemRaEmbutido(alPrincipal.nome));

      if (mesmoRa || mesmoNomeExato) {
        parRelacionado = { alSed, alPrincipal };
        break;
      }
    }

    if (parRelacionado) {
      const { alSed, alPrincipal } = parRelacionado;
      const atualMerge = dadosPreservadosPorLinhaPrincipal.get(alPrincipal.linhaPlanilha) || {
        rm: '',
        direitoImagem: '',
        observacoes: '',
        dataNascimento: '',
        linhaOrigem: alSobrou.linhaPlanilha
      };
      if (!atualMerge.rm && alSobrou.rm) atualMerge.rm = alSobrou.rm;
      if (!atualMerge.direitoImagem && alSobrou.direitoImagem) {
        atualMerge.direitoImagem = alSobrou.direitoImagem;
      }
      if (alSobrou.observacoes) {
        atualMerge.observacoes = unirObservacoesSemDuplicar(
          atualMerge.observacoes,
          alSobrou.observacoes
        );
      }
      if (!atualMerge.dataNascimento && alSobrou.dataNascimento) {
        atualMerge.dataNascimento = alSobrou.dataNascimento;
      }
      dadosPreservadosPorLinhaPrincipal.set(alPrincipal.linhaPlanilha, atualMerge);

      const detalhesPreservados: string[] = [];
      if (!alPrincipal.rm && alSobrou.rm) detalhesPreservados.push(`RM ${alSobrou.rm}`);
      if (!alPrincipal.direitoImagem && alSobrou.direitoImagem) {
        detalhesPreservados.push(`IM ${alSobrou.direitoImagem}`);
      }
      if (!alPrincipal.observacoes && alSobrou.observacoes) {
        detalhesPreservados.push('observações');
      }

      extrasNaPiloto.push({
        id: `${turmaPiloto.idUnico}::extra-dup-${alSobrou.linhaPlanilha}`,
        tipo: 'DUPLICADO_NA_PILOTO',
        selecionadaParaRemover: true,
        linhaPlanilha: alSobrou.linhaPlanilha,
        nr: alSobrou.nr,
        nome: alSobrou.nome,
        rm: alSobrou.rm,
        ra: alSobrou.ra,
        dataNascimento: alSobrou.dataNascimento,
        situacao: alSobrou.situacao || 'ATIVO',
        observacoes: alSobrou.observacoes,
        linhaPrincipalRelacionada: alPrincipal.linhaPlanilha,
        nrPrincipalRelacionado: alSed.nr || alPrincipal.nr,
        motivo: detalhesPreservados.length
          ? `Duplicado do N° ${alSed.nr || alPrincipal.nr} (linha ${alPrincipal.linhaPlanilha}) — será removido preservando ${detalhesPreservados.join(' e ')}.`
          : `Duplicado do N° ${alSed.nr || alPrincipal.nr} (linha ${alPrincipal.linhaPlanilha}) — será removido ao aplicar.`
      });
    } else {
      extrasNaPiloto.push({
        id: `${turmaPiloto.idUnico}::extra-orfao-${alSobrou.linhaPlanilha}`,
        tipo: 'NAO_CONSTA_NO_SED',
        selecionadaParaRemover: false,
        linhaPlanilha: alSobrou.linhaPlanilha,
        nr: alSobrou.nr,
        nome: alSobrou.nome,
        rm: alSobrou.rm,
        ra: alSobrou.ra,
        dataNascimento: alSobrou.dataNascimento,
        situacao: alSobrou.situacao || 'ATIVO',
        observacoes: alSobrou.observacoes,
        motivo:
          'Não consta nesta turma no relatório da SED (verifique se é aluno antigo ou remanejado antes de remover).'
      });
    }
  }

  for (let idxSed = 0; idxSed < turmaSed.alunos.length; idxSed++) {
    const alSed = turmaSed.alunos[idxSed];
    const alPiloto = pareamento.get(idxSed);

    // Caso 1: ALUNO NOVO (Não consta na Lista Piloto por RA nem por Nome Completo)
    if (!alPiloto) {
      const ehAtivoNoSed = alSed.situacaoNormalizada === 'ATIVO';
      const dataMovSugerida = ehAtivoNoSed ? diaMesChegadaPadrao : alSed.dataMovimentacaoCurta;
      const matchRmAnterior = buscarRmNoAnoAnterior(
        indiceRmAnoAnterior,
        alSed.raLimpo,
        alSed.nomeNormalizado,
        alSed.dataNascimento
      );

      const partesObs: string[] = [];
      if (ehAtivoNoSed && dataMovSugerida) {
        partesObs.push(`MS: ${dataMovSugerida}`);
      } else if (!ehAtivoNoSed && dataMovSugerida) {
        const prefixo = alSed.situacaoNormalizada === 'TRAN' ? 'TR' : alSed.situacaoNormalizada;
        partesObs.push(`${prefixo}: ${dataMovSugerida}`);
      }
      if (alSed.deficiencia) {
        partesObs.push(alSed.deficiencia);
      }

      mudancas.push({
        id: `${turmaPiloto.idUnico}::nr-${alSed.nr}::${alSed.raLimpo || idxSed}::novo`,
        tipo: 'NOVO_ALUNO',
        selecionada: true,
        nr: alSed.nr,
        nome: alSed.nome,
        rmAtual: '',
        situacaoAtual: '',
        dataMovAtual: '',
        raAtual: '',
        imAtual: '',
        obsAtual: '',
        situacaoSed: alSed.situacaoNormalizada,
        dataMovSedCompleta: alSed.dataMovimentacao,
        dataMovSedCurta: alSed.dataMovimentacaoCurta,
        dataNascimentoSed: alSed.dataNascimento,
        raFormatadoSed: alSed.raFormatado,
        deficienciaSed: alSed.deficiencia,
        rmGravar: matchRmAnterior ? matchRmAnterior.rm : '',
        situacaoGravar: ehAtivoNoSed ? '' : alSed.situacaoNormalizada,
        dataMovGravar: dataMovSugerida,
        dataNascimentoGravar: alSed.dataNascimento,
        raGravar: alSed.raFormatado,
        direitoImagemGravar: '',
        observacoesGravar: partesObs.join(' | '),
        rmOrigemAnoAnterior: matchRmAnterior ? matchRmAnterior.turmaAnterior : undefined,
        descricaoMudanca: matchRmAnterior
          ? `Aluno novo na turma (N° ${alSed.nr}). RM ${matchRmAnterior.rm} recuperado do ano anterior (${matchRmAnterior.turmaAnterior}) pelo RA.`
          : ehAtivoNoSed
          ? `Aluno novo matriculado na turma (N° ${alSed.nr}). Informe a data de chegada e o RM.`
          : `Aluno novo no relatório já com movimentação ${alSed.situacaoNormalizada} em ${alSed.dataMovimentacaoCurta}.`
      });
      continue;
    }

    const dadosMergeDup = dadosPreservadosPorLinhaPrincipal.get(alPiloto.linhaPlanilha);

    // Cruzamento de RM do ano anterior pelo RA quando o aluno continua sem RM (nem na linha nem em duplicada)
    const rmBaseSemAnterior = alPiloto.rm || dadosMergeDup?.rm || '';
    const matchRmExistente = !String(rmBaseSemAnterior).trim()
      ? buscarRmNoAnoAnterior(
          indiceRmAnoAnterior,
          alPiloto.raLimpo || alSed.raLimpo,
          alPiloto.nomeNormalizado || alSed.nomeNormalizado,
          alPiloto.dataNascimento || alSed.dataNascimento
        )
      : null;

    const nomePilotoNormFinal = alPiloto.nomeNormalizado || normalizarNomeAluno(alPiloto.nome);
    const nomeSedNormFinal = alSed.nomeNormalizado || normalizarNomeAluno(alSed.nome);
    const pilotoTemRaColadoNoNome =
      /\b0*\d{6,14}\b/.test(String(alPiloto.nome || '')) &&
      !/\b0*\d{6,14}\b/.test(String(alSed.nome || ''));
    const nomePilotoCortado =
      Boolean(nomePilotoNormFinal && nomeSedNormFinal) &&
      nomePilotoNormFinal !== nomeSedNormFinal &&
      (nomeSedNormFinal.startsWith(`${nomePilotoNormFinal} `) ||
        nomeSedNormFinal.endsWith(` ${nomePilotoNormFinal}`) ||
        (nomeSedNormFinal.length > nomePilotoNormFinal.length + 3 &&
          nomeSedNormFinal.includes(nomePilotoNormFinal)));
    const nomeSeguroGravar =
      pilotoTemRaColadoNoNome || nomePilotoCortado ? alSed.nome : alPiloto.nome || alSed.nome;

    const nrSeguroGravar = alSed.nr > 0 ? alSed.nr : alPiloto.nr;
    const pilotoNrDivergente = Boolean(alSed.nr > 0 && alPiloto.nr > 0 && alPiloto.nr !== alSed.nr);

    const rmSeguroGravar =
      rmBaseSemAnterior || (matchRmExistente ? matchRmExistente.rm : '');
    const imSeguroGravar = alPiloto.direitoImagem || dadosMergeDup?.direitoImagem || '';
    const obsMescladaSeguro = dadosMergeDup?.observacoes
      ? unirObservacoesSemDuplicar(alPiloto.observacoes || '', dadosMergeDup.observacoes)
      : alPiloto.observacoes || '';
    const rmPreservadoDeDuplicata = !alPiloto.rm && Boolean(dadosMergeDup?.rm);
    const imPreservadoDeDuplicata = !alPiloto.direitoImagem && Boolean(dadosMergeDup?.direitoImagem);
    const obsPreservadaDeDuplicata =
      Boolean(dadosMergeDup?.observacoes) &&
      obsMescladaSeguro !== String(alPiloto.observacoes || '').trim();

    const digSed = alSed.digRa || extrairDigitoRa(alSed.raFormatado);
    const digPiloto = extrairDigitoRa(alPiloto.ra);
    const pilotoRaAusente = !alPiloto.raLimpo && Boolean(alSed.raLimpo);
    const pilotoRaSemDigito = Boolean(
      alPiloto.raLimpo &&
        alSed.raLimpo &&
        alPiloto.raLimpo === alSed.raLimpo &&
        digSed &&
        !digPiloto
    );
    const pilotoDigitoRaDivergente = Boolean(
      alPiloto.raLimpo &&
        alSed.raLimpo &&
        alPiloto.raLimpo === alSed.raLimpo &&
        digSed &&
        digPiloto &&
        digPiloto !== digSed
    );
    const pilotoRaSemHifen = Boolean(
      alPiloto.raLimpo &&
        alSed.raLimpo &&
        digSed &&
        !digPiloto &&
        alPiloto.raLimpo === `${alSed.raLimpo}${digSed}`
    );
    const precisaAtualizarRa =
      pilotoRaAusente ||
      pilotoRaSemDigito ||
      pilotoDigitoRaDivergente ||
      pilotoRaSemHifen ||
      pilotoTemRaColadoNoNome;
    const raSeguroGravar =
      precisaAtualizarRa && alSed.raFormatado
        ? alSed.raFormatado
        : alPiloto.ra || alSed.raFormatado;

    const nascBase = alPiloto.dataNascimento || dadosMergeDup?.dataNascimento || '';
    const pilotoNascAusente =
      !normalizarDataNascComparacao(alPiloto.dataNascimento) &&
      Boolean(normalizarDataNascComparacao(alSed.dataNascimento || dadosMergeDup?.dataNascimento));
    const pilotoDataMovAusente =
      alPiloto.situacaoNormalizada !== 'ATIVO' &&
      !alPiloto.dataMovimentacaoCurta &&
      Boolean(alSed.dataMovimentacaoCurta);

    // Caso 2: NOVA MOVIMENTAÇÃO ou ALTERAÇÃO DE SITUAÇÃO
    if (alPiloto.situacaoNormalizada !== alSed.situacaoNormalizada) {
      const eraAtivo = alPiloto.situacaoNormalizada === 'ATIVO';
      const virouAtivo = alSed.situacaoNormalizada === 'ATIVO';
      const tipoMudanca = eraAtivo ? 'NOVA_MOVIMENTACAO' : 'ALTERACAO_SITUACAO';

      let obsSugerida = obsMescladaSeguro;
      if (alSed.situacaoNormalizada === 'TRAN' && alSed.dataMovimentacaoCurta) {
        const tagTr = `TR: ${alSed.dataMovimentacaoCurta}`;
        if (!obsSugerida.toUpperCase().includes('TR:')) {
          obsSugerida = obsSugerida ? `${obsSugerida} | ${tagTr}` : tagTr;
        }
      }
      if (alSed.deficiencia && !obsSugerida.toUpperCase().includes(alSed.deficiencia.toUpperCase())) {
        obsSugerida = obsSugerida ? `${obsSugerida} | ${alSed.deficiencia}` : alSed.deficiencia;
      }

      mudancas.push({
        id: `${turmaPiloto.idUnico}::lin-${alPiloto.linhaPlanilha}::mov`,
        tipo: tipoMudanca,
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: nrSeguroGravar,
        nome: nomeSeguroGravar,
        rmAtual: alPiloto.rm,
        situacaoAtual: alPiloto.situacao || 'ATIVO',
        dataMovAtual: alPiloto.dataMovimentacao,
        raAtual: alPiloto.ra,
        imAtual: alPiloto.direitoImagem,
        obsAtual: alPiloto.observacoes,
        situacaoSed: alSed.situacaoNormalizada,
        dataMovSedCompleta: alSed.dataMovimentacao,
        dataMovSedCurta: alSed.dataMovimentacaoCurta,
        dataNascimentoSed: alSed.dataNascimento,
        raFormatadoSed: alSed.raFormatado,
        deficienciaSed: alSed.deficiencia,
        rmGravar: rmSeguroGravar,
        situacaoGravar: virouAtivo ? '' : alSed.situacaoNormalizada,
        dataMovGravar: virouAtivo ? alPiloto.dataMovimentacao : alSed.dataMovimentacaoCurta,
        dataNascimentoGravar: nascBase || alSed.dataNascimento,
        raGravar: raSeguroGravar,
        direitoImagemGravar: imSeguroGravar,
        observacoesGravar: obsSugerida,
        rmOrigemAnoAnterior: matchRmExistente ? matchRmExistente.turmaAnterior : undefined,
        descricaoMudanca: eraAtivo
          ? `Nova movimentação no SED: passou de ATIVO para ${alSed.situacaoNormalizada} em ${alSed.dataMovimentacaoCurta}.`
          : `Situação alterada no SED: de ${alPiloto.situacaoNormalizada} para ${alSed.situacaoNormalizada} (${alSed.dataMovimentacaoCurta || 'Ativo'}).`
      });
      continue;
    }

    // Montar motivos cadastrais (RA, Nº, nome cortado, nascimento, data mov., dados de duplicata)
    const motivosDados: string[] = [];
    if (pilotoNrDivergente) {
      motivosDados.push(`N° de chamada divergente (${alPiloto.nr} → ${alSed.nr})`);
    }
    if (pilotoTemRaColadoNoNome) {
      motivosDados.push(`Nome continha RA acoplado (corrige nome e RA ${alSed.raFormatado})`);
    } else if (nomePilotoCortado) {
      motivosDados.push(`Nome incompleto ("${alPiloto.nome}" → "${alSed.nome}")`);
    }
    if (pilotoRaAusente) {
      motivosDados.push(`RA ausente (preencher ${alSed.raFormatado})`);
    } else if (pilotoRaSemDigito || pilotoRaSemHifen) {
      motivosDados.push(`RA sem dígito (${alPiloto.ra} → ${alSed.raFormatado})`);
    } else if (pilotoDigitoRaDivergente) {
      motivosDados.push(`Dígito do RA divergente (${alPiloto.ra} → ${alSed.raFormatado})`);
    }
    if (pilotoNascAusente) {
      motivosDados.push(`Nascimento ausente (${alSed.dataNascimento || dadosMergeDup?.dataNascimento})`);
    }
    if (pilotoDataMovAusente) {
      motivosDados.push(`Data de movimentação ausente (${alSed.dataMovimentacaoCurta})`);
    }
    if (rmPreservadoDeDuplicata && dadosMergeDup?.rm) {
      motivosDados.push(`Preservar RM ${dadosMergeDup.rm} da linha duplicada`);
    }
    if (imPreservadoDeDuplicata && dadosMergeDup?.direitoImagem) {
      motivosDados.push(`Preservar IM ${dadosMergeDup.direitoImagem} da linha duplicada`);
    }
    if (obsPreservadaDeDuplicata) {
      motivosDados.push('Preservar observações da linha duplicada');
    }

    // Caso 3: Aluno sem RM encontrado na Lista Piloto do ano anterior pelo RA (também aplica ajustes de RA/Nº/dados)
    if (matchRmExistente) {
      const descRm = `RM ${matchRmExistente.rm} recuperado do ano anterior (${matchRmExistente.turmaAnterior}) pelo RA.`;
      mudancas.push({
        id: `${turmaPiloto.idUnico}::lin-${alPiloto.linhaPlanilha}::rm-anterior`,
        tipo: 'COMPLEMENTO_RM',
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: nrSeguroGravar,
        nome: nomeSeguroGravar,
        rmAtual: '',
        situacaoAtual: alPiloto.situacao || 'ATIVO',
        dataMovAtual: alPiloto.dataMovimentacao,
        raAtual: alPiloto.ra,
        imAtual: alPiloto.direitoImagem,
        obsAtual: alPiloto.observacoes,
        situacaoSed: alSed.situacaoNormalizada,
        dataMovSedCompleta: alSed.dataMovimentacao,
        dataMovSedCurta: alSed.dataMovimentacaoCurta,
        dataNascimentoSed: alSed.dataNascimento,
        raFormatadoSed: alSed.raFormatado,
        deficienciaSed: alSed.deficiencia,
        rmGravar: matchRmExistente.rm,
        situacaoGravar: alPiloto.situacao,
        dataMovGravar: pilotoDataMovAusente
          ? alSed.dataMovimentacaoCurta
          : alPiloto.dataMovimentacao,
        dataNascimentoGravar: nascBase || alSed.dataNascimento,
        raGravar: raSeguroGravar,
        direitoImagemGravar: imSeguroGravar,
        observacoesGravar: obsMescladaSeguro,
        rmOrigemAnoAnterior: matchRmExistente.turmaAnterior,
        descricaoMudanca: motivosDados.length
          ? `${descRm} • ${motivosDados.join(' • ')}.`
          : descRm
      });
      continue;
    }

    // Caso 4: Atualização de dados cadastrais (RA, dígito, Nº divergente, nome cortado, nascimento, RM de duplicada)
    if (motivosDados.length > 0) {
      mudancas.push({
        id: `${turmaPiloto.idUnico}::lin-${alPiloto.linhaPlanilha}::dados`,
        tipo: 'DIVERGENCIA_DADOS',
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: nrSeguroGravar,
        nome: nomeSeguroGravar,
        rmAtual: alPiloto.rm,
        situacaoAtual: alPiloto.situacao || 'ATIVO',
        dataMovAtual: alPiloto.dataMovimentacao,
        raAtual: alPiloto.ra,
        imAtual: alPiloto.direitoImagem,
        obsAtual: alPiloto.observacoes,
        situacaoSed: alSed.situacaoNormalizada,
        dataMovSedCompleta: alSed.dataMovimentacao,
        dataMovSedCurta: alSed.dataMovimentacaoCurta,
        dataNascimentoSed: alSed.dataNascimento,
        raFormatadoSed: alSed.raFormatado,
        deficienciaSed: alSed.deficiencia,
        rmGravar: rmSeguroGravar,
        situacaoGravar: alPiloto.situacao,
        dataMovGravar: pilotoDataMovAusente
          ? alSed.dataMovimentacaoCurta
          : alPiloto.dataMovimentacao,
        dataNascimentoGravar: nascBase || alSed.dataNascimento,
        raGravar: raSeguroGravar,
        direitoImagemGravar: imSeguroGravar,
        observacoesGravar: obsMescladaSeguro,
        descricaoMudanca: `${motivosDados.join(' • ')}.`
      });
    }
  }

  // PASSO 5: Verificar linhas em branco intercaladas, N° fora de ordem ou duplicados
  const alunosPilotoOrdenadosPorLinha = turmaPiloto.alunos
    .slice()
    .sort((a, b) => a.linhaPlanilha - b.linhaPlanilha);
  const linhaInicioEsperada = (turmaPiloto.linhaCabecalho || 4) + 1;
  let qtdLinhasEmBrancoIntercaladas = 0;
  let temNrForaDeOrdem = false;

  if (alunosPilotoOrdenadosPorLinha.length > 0) {
    const primeiraLinha = alunosPilotoOrdenadosPorLinha[0].linhaPlanilha;
    const ultimaLinha =
      alunosPilotoOrdenadosPorLinha[alunosPilotoOrdenadosPorLinha.length - 1].linhaPlanilha;
    if (primeiraLinha > linhaInicioEsperada) {
      qtdLinhasEmBrancoIntercaladas += primeiraLinha - linhaInicioEsperada;
    }
    const buracosInternos =
      ultimaLinha - primeiraLinha + 1 - alunosPilotoOrdenadosPorLinha.length;
    if (buracosInternos > 0) {
      qtdLinhasEmBrancoIntercaladas += buracosInternos;
    }
    for (let i = 1; i < alunosPilotoOrdenadosPorLinha.length; i++) {
      if (alunosPilotoOrdenadosPorLinha[i].nr < alunosPilotoOrdenadosPorLinha[i - 1].nr) {
        temNrForaDeOrdem = true;
        break;
      }
    }
  }

  const duplicadosCount = extrasNaPiloto.filter((e) => e.tipo === 'DUPLICADO_NA_PILOTO').length;
  const motivosOrg: string[] = [];
  if (qtdLinhasEmBrancoIntercaladas > 0) {
    motivosOrg.push(`${qtdLinhasEmBrancoIntercaladas} linha(s) em branco intercalada(s)`);
  }
  if (temNrForaDeOrdem) {
    motivosOrg.push('N° de chamada fora de ordem');
  }
  if (duplicadosCount > 0) {
    motivosOrg.push(`${duplicadosCount} registro(s) duplicado(s)`);
  }

  const foraDeOrdemOuComEspacos =
    qtdLinhasEmBrancoIntercaladas > 0 || temNrForaDeOrdem || duplicadosCount > 0;

  return {
    mudancas,
    extrasNaPiloto,
    foraDeOrdemOuComEspacos,
    motivoOrganizacao: motivosOrg.join(' • ')
  };
}

export function compararAlunosDaTurma(
  turmaSed: TurmaRelatorioSed,
  turmaPiloto: TurmaListaPilotoDrive,
  diaMesChegadaPadrao: string,
  indiceRmAnoAnterior?: IndiceRmAnoAnterior | null
): MudancaDetectadaPiloto[] {
  return analisarDiferencasTurmaPiloto(
    turmaSed,
    turmaPiloto,
    diaMesChegadaPadrao,
    indiceRmAnoAnterior
  ).mudancas;
}
