import {
  AlunoListaPilotoDrive,
  AlunoRelatorioSed,
  ComparacaoTurmaPiloto,
  MudancaDetectadaPiloto,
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
  str: string;
}

interface LimitesColunasSed {
  xNrMin: number;
  xNomeMin: number;
  xRaMin: number;
  xDigMin: number;
  xUfMin: number;
  xNascMin: number;
  xSitMin: number;
  xMovMin: number;
  xDefMin: number;
  headerY: number;
}

const LIMITES_SED_PADRAO: LimitesColunasSed = {
  xNrMin: 35,
  xNomeMin: 58,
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
 * Agrupa itens de texto do PDF em linhas visuais com tolerância de Y (evita quebra de RA em outra linha).
 */
function agruparItensPorLinhaPdf(rawItems: any[], toleranciaY = 2.5): Array<{ y: number; items: PdfTextItem[] }> {
  const todos: PdfTextItem[] = [];
  for (const item of rawItems || []) {
    const str = String(item?.str || '').trim();
    if (!str) continue;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    todos.push({ x, y, str });
  }

  todos.sort((a, b) => b.y - a.y || a.x - b.x);

  const grupos: Array<{ y: number; items: PdfTextItem[] }> = [];
  for (const it of todos) {
    let grupoAlvo: { y: number; items: PdfTextItem[] } | null = null;
    for (let i = grupos.length - 1; i >= Math.max(0, grupos.length - 4); i--) {
      if (Math.abs(grupos[i].y - it.y) <= toleranciaY) {
        grupoAlvo = grupos[i];
        break;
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

/**
 * Detecta dinamicamente as posições X das colunas a partir da linha de cabeçalho da tabela SED.
 */
function detectarColunasTabelaSed(
  linhas: Array<{ y: number; items: PdfTextItem[] }>
): LimitesColunasSed {
  for (const linha of linhas) {
    const textoLinha = removerAcentos(linha.items.map((i) => i.str).join(' ')).toUpperCase();
    const temNome = /\bNOME\b/.test(textoLinha);
    const temRaOuNasc = /\b(RA|NASC|SITUACAO)\b/.test(textoLinha);
    if (!temNome || !temRaOuNasc) continue;

    let xNr: number | null = null;
    let xNome: number | null = null;
    let xRa: number | null = null;
    let xDig: number | null = null;
    let xUf: number | null = null;
    let xNasc: number | null = null;
    let xSit: number | null = null;
    let xMov: number | null = null;
    let xDef: number | null = null;

    for (const it of linha.items) {
      const t = removerAcentos(it.str).toUpperCase().trim();
      if (!t) continue;
      if (xNr === null && /^(N[º°O]?|NR\.?|NUM\.?)$/.test(t) && it.x >= 20 && it.x < 90) {
        xNr = it.x;
      } else if (xNome === null && /\bNOME\b/.test(t)) {
        xNome = it.x;
      } else if (xRa === null && /^(R\.?A\.?)$/.test(t)) {
        xRa = it.x;
      } else if (xDig === null && /^(DIG\.?|DIGITO|DIG\.?\s*RA)$/.test(t)) {
        xDig = it.x;
      } else if (xUf === null && /^(UF|UF\s*RA)$/.test(t)) {
        xUf = it.x;
      } else if (xNasc === null && /(NASC|DT\.?\s*NASC|DATA\s*NASC)/.test(t)) {
        xNasc = it.x;
      } else if (xSit === null && /SITUAC/.test(t)) {
        xSit = it.x;
      } else if (xMov === null && /(MOVIM|DT\.?\s*MOV|DATA\s*MOV)/.test(t)) {
        xMov = it.x;
      } else if (xDef === null && /DEFIC/.test(t)) {
        xDef = it.x;
      }
    }

    return {
      xNrMin: xNr !== null ? Math.max(20, xNr - 8) : LIMITES_SED_PADRAO.xNrMin,
      xNomeMin: xNome !== null ? Math.max(40, xNome - 6) : LIMITES_SED_PADRAO.xNomeMin,
      xRaMin: xRa !== null ? Math.max(120, xRa - 8) : LIMITES_SED_PADRAO.xRaMin,
      xDigMin: xDig !== null ? xDig - 6 : xRa !== null ? xRa + 62 : LIMITES_SED_PADRAO.xDigMin,
      xUfMin: xUf !== null ? xUf - 6 : xDig !== null ? xDig + 22 : LIMITES_SED_PADRAO.xUfMin,
      xNascMin: xNasc !== null ? xNasc - 6 : xUf !== null ? xUf + 24 : LIMITES_SED_PADRAO.xNascMin,
      xSitMin: xSit !== null ? xSit - 6 : xNasc !== null ? xNasc + 60 : LIMITES_SED_PADRAO.xSitMin,
      xMovMin: xMov !== null ? xMov - 6 : xSit !== null ? xSit + 48 : LIMITES_SED_PADRAO.xMovMin,
      xDefMin: xDef !== null ? xDef - 6 : xMov !== null ? xMov + 65 : LIMITES_SED_PADRAO.xDefMin,
      headerY: linha.y
    };
  }
  return LIMITES_SED_PADRAO;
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
    // Só mantém "depois" se for continuação real de nome (sem datas nem dígitos)
    const depoisLimpo =
      depois && !/\d{2}\/\d{2}\/\d{2,4}/.test(depois) && !/^\d+$/.test(depois) && !UFS_BR.has(depois.toUpperCase())
        ? depois
        : '';
    nome = [antes, depoisLimpo].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }

  // Limpar eventuais resquícios soltos de dígito verificador ou UF no fim do nome quando já sabemos que vieram do bloco do RA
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
  if (/^(GOVERNO\s+DO\s+ESTADO|SECRETARIA\s+DA\s+EDUCACAO|SISTEMA\s+ESCOLAR|IMPRESSO\s+EM|EMITIDO\s+EM|RELATORIO\s+DE|ALUNOS\s+POR\s+CLASSE)/i.test(t)) {
    return true;
  }
  if (/^(ATIVOS:|TRANSFERIDOS:|ABANDONOS:|CADASTRADOS:|TOTAL\s+DE)/i.test(t)) return true;
  if (/^SERIE\s+N[R°ºO]?\s+NOME/i.test(t)) return true;
  return false;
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

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();

    const linhas = agruparItensPorLinhaPdf(tc.items || [], 2.5);
    const col = detectarColunasTabelaSed(linhas);

    // Concatenar texto do cabeçalho da página (acima da linha de cabeçalho da tabela)
    const headerLines: string[] = [];
    for (const linha of linhas) {
      if (linha.y < col.headerY - 2) break;
      headerLines.push(linha.items.map((i) => i.str).join(' '));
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
    const nrClasse = mNrClasse ? mNrClasse[1].trim() : `PAG_${p}`;

    const mTipoEnsino = headerText.match(/Tipo\s+Ensino:\s*(.+?)(?:\s+Habilita|\s+Sala:|\n|$)/i);
    const tipoEnsino = mTipoEnsino ? mTipoEnsino[1].trim() : '';

    const mSala = headerText.match(/Sala:\s*([0-9A-Za-z]+)/i);
    const sala = mSala ? mSala[1].trim() : '';

    const mTurma = headerText.match(/Turma:\s*(.+?)(?:\n|Ativos:|$)/i);
    const turmaSed = mTurma ? mTurma[1].replace(/\s+/g, ' ').trim() : `Turma Página ${p}`;
    const turmaCodigo = extrairCodigoCanonicoTurma(turmaSed);

    const mAtivos = headerText.match(/Ativos:\s*(\d+)/i);
    const mTransf = headerText.match(/Transferidos:\s*(\d+)/i);
    const mAband = headerText.match(/Abandonos:\s*(\d+)/i);
    const mNcom = headerText.match(/NCOM\.:\s*(\d+)/i);
    const mOutros = headerText.match(/Outros:\s*(\d+)/i);
    const mCad = headerText.match(/Cadastrados:\s*(\d+)/i);

    const alunosPagina: AlunoRelatorioSed[] = [];
    let current: AlunoRelatorioSed | null = null;

    for (const linha of linhas) {
      if (linha.y >= col.headerY - 2) continue;
      const items = linha.items;
      const fullLineStr = items.map((i) => i.str).join(' ').trim();
      if (ehLinhaRodapeOuCabecalhoSed(fullLineStr)) continue;

      // Identificar Série e Nº de chamada no início da linha (suporta também item único "1 12")
      let serieStr = '';
      let nrStr = '';
      let xFimNr = col.xNomeMin;

      const serieItem = items.find((i) => i.x < col.xNrMin + 4 && /^\d{1,2}$/.test(i.str));
      const nrItem = items.find(
        (i) => i.x >= col.xNrMin - 2 && i.x < col.xNomeMin + 6 && i !== serieItem && /^\d{1,2}$/.test(i.str)
      );

      if (serieItem && nrItem) {
        serieStr = serieItem.str;
        nrStr = nrItem.str;
        xFimNr = Math.max(col.xNomeMin, nrItem.x + 8);
      } else {
        // Fallback: linha inteira começa com "<serie> <nr> <texto>"
        const firstLeft = items[0];
        if (firstLeft && firstLeft.x < col.xNomeMin) {
          const mPrefix = fullLineStr.match(/^(\d{1,2})\s+(\d{1,2})\s+([A-ZÀ-ÿ])/);
          if (mPrefix) {
            serieStr = mPrefix[1];
            nrStr = mPrefix[2];
          }
        }
      }

      if (serieStr && nrStr) {
        if (current) alunosPagina.push(current);

        // 1) Extração primária pelas colunas detectadas dinamicamente
        const itemsDados = items.filter((i) => i !== serieItem && i !== nrItem && i.x >= xFimNr - 8);
        const nomeParts = itemsDados.filter((i) => i.x < col.xRaMin).map((i) => i.str);
        let raRaw = itemsDados
          .filter((i) => i.x >= col.xRaMin && i.x < col.xDigMin)
          .map((i) => i.str)
          .join(' ')
          .trim();
        let digRa = itemsDados
          .filter((i) => i.x >= col.xDigMin && i.x < col.xUfMin)
          .map((i) => i.str)
          .join(' ')
          .trim()
          .toUpperCase();
        let ufRa = itemsDados
          .filter((i) => i.x >= col.xUfMin && i.x < col.xNascMin)
          .map((i) => i.str)
          .join(' ')
          .trim()
          .toUpperCase();
        let dataNascimento = itemsDados
          .filter((i) => i.x >= col.xNascMin && i.x < col.xSitMin)
          .map((i) => i.str)
          .join('')
          .trim();
        let situacao = itemsDados
          .filter((i) => i.x >= col.xSitMin && i.x < col.xMovMin)
          .map((i) => i.str)
          .join('')
          .trim()
          .toUpperCase();
        let dataMovimentacao = itemsDados
          .filter((i) => i.x >= col.xMovMin && i.x < col.xDefMin)
          .map((i) => i.str)
          .join('')
          .trim();
        const defParts = itemsDados.filter((i) => i.x >= col.xDefMin).map((i) => i.str);

        // 2) Camada à prova de falhas por conteúdo (garante que RA nunca fique no Nome e nem vazio)
        const nomeBrutoCol = nomeParts.join(' ').replace(/\s+/g, ' ').trim();
        const separado = separarRaAcopladoDoNome(nomeBrutoCol, raRaw, digRa, ufRa);
        let nomeCompleto = separado.nome;
        raRaw = separado.raRaw;
        let raLimpo = separado.raLimpo;
        digRa = separado.digRa;
        ufRa = separado.ufRa;
        let raFormatado = separado.raFormatado;

        // Se ainda não achou RA, varre a linha completa buscando o padrão de RA do SED (7-14 dígitos)
        if (!raLimpo) {
          const semPrefixo = fullLineStr.replace(/^\d{1,2}\s+\d{1,2}\s+/, '');
          const separadoLinha = separarRaAcopladoDoNome(semPrefixo, '', digRa, ufRa);
          if (separadoLinha.raLimpo) {
            raRaw = separadoLinha.raRaw;
            raLimpo = separadoLinha.raLimpo;
            if (!digRa) digRa = separadoLinha.digRa;
            if (!ufRa) ufRa = separadoLinha.ufRa;
            raFormatado = digRa ? `${raLimpo}-${digRa}` : raLimpo;
            // Garante também que o nome fique limpo de qualquer dígito do RA
            nomeCompleto = separarRaAcopladoDoNome(nomeCompleto, raRaw, digRa, ufRa).nome || separadoLinha.nome;
          }
        }

        // Fallback de datas e situação a partir da linha completa se alguma coluna deslocou
        const datasNaLinha = fullLineStr.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || [];
        if (!/\d{2}\/\d{2}\/\d{4}/.test(dataNascimento) && datasNaLinha.length >= 1) {
          dataNascimento = datasNaLinha[0];
        }
        if (!/\d{2}\/\d{2}\/\d{4}/.test(dataMovimentacao) && datasNaLinha.length >= 2) {
          dataMovimentacao = datasNaLinha[1];
        }
        if (!situacao || !SITUACOES_SED_CONHECIDAS.has(removerAcentos(situacao).toUpperCase().replace(/[^A-Z]/g, ''))) {
          const tokensUpper = removerAcentos(fullLineStr)
            .toUpperCase()
            .split(/\s+/)
            .map((t) => t.replace(/[^A-Z]/g, ''));
          const sitEncontrada = tokensUpper.find((t) => SITUACOES_SED_CONHECIDAS.has(t));
          if (sitEncontrada) situacao = sitEncontrada;
        }

        const situacaoNormalizada = normalizarSituacaoEscolar(situacao);

        current = {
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
          deficiencia: defParts.join(' ').trim()
        };
      } else if (current) {
        // Linhas quebradas de continuação do Nome do Aluno ou Deficiência (sem nunca absorver RA/datas)
        const nomeExtraBruto = items
          .filter((i) => i.x >= col.xNomeMin - 6 && i.x < col.xRaMin)
          .map((i) => i.str)
          .join(' ')
          .trim();
        const defExtra = items
          .filter((i) => i.x >= col.xDefMin)
          .map((i) => i.str)
          .join(' ')
          .trim();

        if (nomeExtraBruto) {
          const checkCont = separarRaAcopladoDoNome(nomeExtraBruto, '', '', '');
          // Se por deslocamento de Y o RA caiu na linha de baixo, captura como RA em vez de juntar ao nome
          if (checkCont.raLimpo && !current.raLimpo) {
            current.ra = checkCont.raRaw;
            current.raLimpo = checkCont.raLimpo;
            if (!current.digRa) current.digRa = checkCont.digRa;
            if (!current.ufRa) current.ufRa = checkCont.ufRa;
            current.raFormatado = current.digRa
              ? `${current.raLimpo}-${current.digRa}`
              : current.raLimpo;
          }
          if (checkCont.nome && !/\d{2}\/\d{2}\/\d{4}/.test(checkCont.nome)) {
            current.nome = `${current.nome} ${checkCont.nome}`.replace(/\s+/g, ' ').trim();
            current.nomeNormalizado = normalizarNomeAluno(current.nome);
          }
        }
        if (defExtra) {
          current.deficiencia = `${current.deficiencia} ${defExtra}`
            .replace(/\s+/g, ' ')
            .trim();
        }
      }
    }
    if (current) alunosPagina.push(current);

    const chaveTurma = nrClasse || turmaCodigo;
    const existente = mapaTurmas.get(chaveTurma);
    if (existente) {
      existente.alunos.push(...alunosPagina);
    } else {
      mapaTurmas.set(chaveTurma, {
        nrClasse,
        turmaSed,
        turmaCodigo,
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
 * Permite também carregar um PDF exportado de uma Lista Piloto localmente (para testes rápidos sem Drive)
 */
export async function extrairListaPilotoDeArquivoPdfLocal(
  file: File
): Promise<TurmaListaPilotoDrive> {
  const pdfjsLib = await carregarPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await doc.getPage(1);
  const tc = await page.getTextContent();

  const rows: Record<number, { x: number; str: string }[]> = {};
  for (const item of tc.items || []) {
    const str = String(item.str || '').trim();
    if (!str) continue;
    const y = Math.round(item.transform[5]);
    const x = Math.round(item.transform[4]);
    if (!rows[y]) rows[y] = [];
    rows[y].push({ x, str });
  }

  const ys = Object.keys(rows)
    .map(Number)
    .sort((a, b) => b - a);

  let tituloTopo = '';
  let classe = '';
  let sala = '';
  let horarios = '';
  let anoLetivo = '2026';
  let professora = '';

  const alunos: AlunoListaPilotoDrive[] = [];
  let pendingNomeOverflow = '';

  for (const y of ys) {
    const items = rows[y].sort((a, b) => a.x - b.x);
    const fullLine = items.map((i) => i.str).join(' ');

    if (y > 720) {
      if (!tituloTopo && y > 755) tituloTopo = fullLine;
      const mCl = fullLine.match(/CLASSE:\s*(.+?)(?:\s+HORARIOS:|$)/i);
      if (mCl) classe = mCl[1].trim();
      const mSl = fullLine.match(/SALA\s+(\d+)/i);
      if (mSl) sala = mSl[1].trim();
      const mHr = fullLine.match(/HORARIOS:\s*(.+?)(?:\s+ANO LETIVO:|$)/i);
      if (mHr) horarios = mHr[1].trim();
      const mPr = fullLine.match(/PROFESSORA?:\s*(.+)$/i);
      if (mPr) professora = mPr[1].trim();
      continue;
    }

    const nrItem = items.find((i) => i.x >= 45 && i.x <= 62 && /^\d+$/.test(i.str));
    const rmItem = items.find((i) => i.x < 45 && /^\d+$/.test(i.str));
    const nomeItems = items.filter((i) => i.x >= 63 && i.x < 230).map((i) => i.str);
    const sitItems = items.filter((i) => i.x >= 230 && i.x < 278).map((i) => i.str);
    const movItems = items.filter((i) => i.x >= 278 && i.x < 312).map((i) => i.str);
    const nascItems = items.filter((i) => i.x >= 312 && i.x < 365).map((i) => i.str);
    const raItems = items.filter((i) => i.x >= 365 && i.x < 445).map((i) => i.str);
    const imItems = items.filter((i) => i.x >= 445 && i.x < 480).map((i) => i.str);
    const obsItems = items.filter((i) => i.x >= 480).map((i) => i.str);

    if (!nrItem && nomeItems.length > 0 && !nascItems.length) {
      pendingNomeOverflow = nomeItems.join(' ');
      continue;
    }

    if (!nrItem && imItems.length > 0 && alunos.length > 0 && !alunos[alunos.length - 1].direitoImagem) {
      alunos[alunos.length - 1].direitoImagem = imItems.join(' ');
      continue;
    }

    if (nrItem) {
      const nomeBruto = (nomeItems.join(' ') || pendingNomeOverflow).trim();
      pendingNomeOverflow = '';
      if (!nomeBruto) continue;

      const sitVal = sitItems.join(' ').trim();
      const movVal = movItems.join(' ').trim();
      const raColVal = raItems.join(' ').trim();
      const separadoLocal = separarRaAcopladoDoNome(nomeBruto, raColVal, '', '');
      const nomeFinal = separadoLocal.nome || nomeBruto;
      const raVal = raColVal || separadoLocal.raFormatado;
      const nr = Number(nrItem.str);

      alunos.push({
        linhaPlanilha: nr + 4,
        rm: rmItem ? rmItem.str : '',
        nr,
        nome: nomeFinal,
        nomeNormalizado: normalizarNomeAluno(nomeFinal),
        situacao: sitVal,
        situacaoNormalizada: normalizarSituacaoEscolar(sitVal),
        dataMovimentacao: movVal,
        dataMovimentacaoCurta: extrairDiaMesCurto(movVal),
        dataNascimento: nascItems.join(' ').trim(),
        ra: raVal,
        raLimpo: extrairRaBaseLimpo(raVal),
        direitoImagem: imItems.join(' ').trim(),
        observacoes: obsItems.join(' ').trim()
      });
    }
  }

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
    ultimaLinhaComAluno: alunos.length + 4,
    proximaLinhaDisponivel: alunos.length + 5,
    totalAlunos: alunos.length,
    totalAtivos: alunos.filter((a) => a.situacaoNormalizada === 'ATIVO').length,
    totalMovimentados: alunos.filter((a) => a.situacaoNormalizada !== 'ATIVO').length,
    alunos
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
        mudancas: []
      });
      continue;
    }

    pilotosUsados.add(matchPiloto.idUnico);
    const mudancas = compararAlunosDaTurma(tSed, matchPiloto, diaMesRelatorio, indiceRmAnoAnterior);

    const novosAlunosCount = mudancas.filter((m) => m.tipo === 'NOVO_ALUNO').length;
    const novasMovimentacoesCount = mudancas.filter(
      (m) => m.tipo === 'NOVA_MOVIMENTACAO' || m.tipo === 'ALTERACAO_SITUACAO'
    ).length;
    const complementoRmCount = mudancas.filter((m) => m.tipo === 'COMPLEMENTO_RM').length;
    const divergenciasDadosCount = mudancas.filter((m) => m.tipo === 'DIVERGENCIA_DADOS').length;

    const temAlteracaoPrincipal =
      novosAlunosCount > 0 ||
      novasMovimentacoesCount > 0 ||
      complementoRmCount > 0 ||
      divergenciasDadosCount > 0;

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
      mudancas: []
    });
  }

  return resultados;
}

function compararAlunosDaTurma(
  turmaSed: TurmaRelatorioSed,
  turmaPiloto: TurmaListaPilotoDrive,
  diaMesChegadaPadrao: string,
  indiceRmAnoAnterior?: IndiceRmAnoAnterior | null
): MudancaDetectadaPiloto[] {
  const mudancas: MudancaDetectadaPiloto[] = [];
  const linhasPilotoUsadas = new Set<number>();

  // Índice rápido por Nº de chamada na Lista Piloto
  const pilotoPorNr = new Map<number, AlunoListaPilotoDrive>();
  for (const alP of turmaPiloto.alunos) {
    if (alP.nr > 0 && !pilotoPorNr.has(alP.nr)) {
      pilotoPorNr.set(alP.nr, alP);
    }
  }

  for (const alSed of turmaSed.alunos) {
    let alPiloto: AlunoListaPilotoDrive | undefined = pilotoPorNr.get(alSed.nr);

    // Verificar se o aluno no mesmo Nº de chamada é realmente o mesmo aluno (por RA ou Nome similar)
    if (alPiloto) {
      const mesmoRa =
        Boolean(alPiloto.raLimpo && alSed.raLimpo) && alPiloto.raLimpo === alSed.raLimpo;
      const mesmoNome =
        alPiloto.nomeNormalizado === alSed.nomeNormalizado ||
        alPiloto.nomeNormalizado.split(' ')[0] === alSed.nomeNormalizado.split(' ')[0];

      if (!mesmoRa && !mesmoNome) {
        alPiloto = undefined;
      }
    }

    // Fallback: buscar por RA + Nº próximo ou Nome exato caso o Nº não estivesse batendo
    if (!alPiloto) {
      alPiloto = turmaPiloto.alunos.find(
        (p) =>
          !linhasPilotoUsadas.has(p.linhaPlanilha) &&
          p.nr === alSed.nr &&
          (p.raLimpo === alSed.raLimpo || p.nomeNormalizado === alSed.nomeNormalizado)
      );
    }

    // Caso 1: ALUNO NOVO (Não consta na Lista Piloto neste Nº de chamada)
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
        id: `${turmaPiloto.idUnico}::nr-${alSed.nr}::novo`,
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

    linhasPilotoUsadas.add(alPiloto.linhaPlanilha);

    // Cruzamento de RM do ano anterior pelo RA quando o aluno está sem RM na lista atual
    const matchRmExistente = !String(alPiloto.rm || '').trim()
      ? buscarRmNoAnoAnterior(
          indiceRmAnoAnterior,
          alPiloto.raLimpo || alSed.raLimpo,
          alPiloto.nomeNormalizado || alSed.nomeNormalizado,
          alPiloto.dataNascimento || alSed.dataNascimento
        )
      : null;

    // Caso 2: NOVA MOVIMENTAÇÃO ou ALTERAÇÃO DE SITUAÇÃO
    if (alPiloto.situacaoNormalizada !== alSed.situacaoNormalizada) {
      const eraAtivo = alPiloto.situacaoNormalizada === 'ATIVO';
      const virouAtivo = alSed.situacaoNormalizada === 'ATIVO';
      const tipoMudanca = eraAtivo ? 'NOVA_MOVIMENTACAO' : 'ALTERACAO_SITUACAO';

      // Montar sugestão de observação preservando observação existente (ex: TIO TIAGO, AUTISTA INFANTIL, MS: ...)
      let obsSugerida = alPiloto.observacoes || '';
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
        id: `${turmaPiloto.idUnico}::nr-${alSed.nr}::mov`,
        tipo: tipoMudanca,
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: alSed.nr,
        nome: alSed.nome,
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
        rmGravar: alPiloto.rm || (matchRmExistente ? matchRmExistente.rm : ''),
        situacaoGravar: virouAtivo ? '' : alSed.situacaoNormalizada,
        dataMovGravar: virouAtivo ? alPiloto.dataMovimentacao : alSed.dataMovimentacaoCurta,
        dataNascimentoGravar: alPiloto.dataNascimento || alSed.dataNascimento,
        raGravar: alPiloto.ra || alSed.raFormatado,
        direitoImagemGravar: alPiloto.direitoImagem,
        observacoesGravar: obsSugerida,
        rmOrigemAnoAnterior: matchRmExistente ? matchRmExistente.turmaAnterior : undefined,
        descricaoMudanca: eraAtivo
          ? `Nova movimentação no SED: passou de ATIVO para ${alSed.situacaoNormalizada} em ${alSed.dataMovimentacaoCurta}.`
          : `Situação alterada no SED: de ${alPiloto.situacaoNormalizada} para ${alSed.situacaoNormalizada} (${alSed.dataMovimentacaoCurta || 'Ativo'}).`
      });
      continue;
    }

    // Caso 3: Aluno já cadastrado na Lista Piloto sem RM, encontrado na Lista Piloto do ano anterior pelo RA
    if (matchRmExistente) {
      mudancas.push({
        id: `${turmaPiloto.idUnico}::nr-${alSed.nr}::rm-anterior`,
        tipo: 'COMPLEMENTO_RM',
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: alSed.nr,
        nome: alSed.nome,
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
        dataMovGravar: alPiloto.dataMovimentacao,
        dataNascimentoGravar: alPiloto.dataNascimento || alSed.dataNascimento,
        raGravar: alPiloto.ra || alSed.raFormatado,
        direitoImagemGravar: alPiloto.direitoImagem,
        observacoesGravar: alPiloto.observacoes,
        rmOrigemAnoAnterior: matchRmExistente.turmaAnterior,
        descricaoMudanca: `RM ${matchRmExistente.rm} recuperado do ano anterior (${matchRmExistente.turmaAnterior}) pelo RA.`
      });
      continue;
    }

    // Caso 4: Aluno com mesma situação, mas sem RA preenchido na Lista Piloto
    if (!alPiloto.raLimpo && alSed.raLimpo) {
      mudancas.push({
        id: `${turmaPiloto.idUnico}::nr-${alSed.nr}::ra`,
        tipo: 'DIVERGENCIA_DADOS',
        selecionada: true,
        linhaPlanilha: alPiloto.linhaPlanilha,
        nr: alSed.nr,
        nome: alSed.nome,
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
        rmGravar: alPiloto.rm,
        situacaoGravar: alPiloto.situacao,
        dataMovGravar: alPiloto.dataMovimentacao,
        dataNascimentoGravar: alPiloto.dataNascimento || alSed.dataNascimento,
        raGravar: alSed.raFormatado,
        direitoImagemGravar: alPiloto.direitoImagem,
        observacoesGravar: alPiloto.observacoes,
        descricaoMudanca: `RA ausente na Lista Piloto (SED informa ${alSed.raFormatado}).`
      });
    }
  }

  return mudancas;
}
