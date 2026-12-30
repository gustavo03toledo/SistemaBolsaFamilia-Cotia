import {
  extrairCodigoCanonicoTurma,
  extrairRaBaseLimpo,
  normalizarNomeAluno,
  removerAcentos
} from './sedExtractor.ts';
import type { TurmaListaPilotoDrive, VinculoAluno } from '../types/sbf.ts';

export interface AtestadoChamadaRegistro {
  id: string;
  monthKey?: string;
  className: string;
  studentNumber?: number;
  studentName: string;
  studentRa?: string;
  studentBirthDate?: string;
  startDate: string; // YYYY-MM-DD
  startDateBr?: string;
  daysCount: number;
  appliedDates?: string[];
  appliedDatesBr?: string[];
  skippedDates?: any[];
  note?: string;
  summaryText?: string;
  createdAt?: string;
}

export interface PeriodoBimestreIso {
  inicio: string; // YYYY-MM-DD
  fim: string; // YYYY-MM-DD
  ano: number;
  rotulo: string;
}

export interface AtestadoCruzadoDetalhe {
  id: string;
  className: string;
  studentName: string;
  studentNumber: number;
  studentRa: string;
  startDate: string;
  endDate: string;
  periodoFormatado: string; // "DD/MM" ou "DD/MM a DD/MM"
  daysCount: number;
  appliedDates: string[];
  note: string;
  criterioMatch: 'RA' | 'PAREAMENTO_SEGURO' | 'CONFERENCIA_MANUAL';
}

export interface ResumoAtestadoBolsaAluno {
  status: 'CONFIRMADO' | 'AMBIGUO';
  criterioMatch: 'RA' | 'PAREAMENTO_SEGURO' | 'CONFERENCIA_MANUAL';
  totalDias: number;
  totalDiasLetivosAplicados: number;
  textoAviso: string;
  atestados: AtestadoCruzadoDetalhe[];
}

const MESES_PT_NUM: Record<string, number> = {
  JAN: 1,
  JANEIRO: 1,
  FEV: 2,
  FEVEREIRO: 2,
  MAR: 3,
  MARCO: 3,
  ABR: 4,
  ABRIL: 4,
  MAI: 5,
  MAIO: 5,
  JUN: 6,
  JUNHO: 6,
  JUL: 7,
  JULHO: 7,
  AGO: 8,
  AGOSTO: 8,
  SET: 9,
  SETEMBRO: 9,
  OUT: 10,
  OUTUBRO: 10,
  NOV: 11,
  NOVEMBRO: 11,
  DEZ: 12,
  DEZEMBRO: 12
};

const PERIODOS_PADRAO_BOLSA: Record<string, [number, number]> = {
  FEV_MAR: [2, 3],
  ABR_MAI: [4, 5],
  JUN_JUL: [6, 7],
  AGO_SET: [8, 9],
  OUT_NOV: [10, 11],
  NOV_DEZ: [11, 12],
  DEZ_JAN: [12, 12]
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

export function somarDiasIso(isoDate: string, dias: number): string {
  const m = String(isoDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + dias));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function formatarDiaMesIso(isoDate: string): string {
  const m = String(isoDate || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(isoDate || '');
  return `${m[3]}/${m[2]}`;
}

function normalizarDataNascBrOuIso(valor: unknown): string {
  const s = String(valor || '').trim();
  if (!s) return '';
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return `${br[3]}-${pad2(Number(br[2]))}-${pad2(Number(br[1]))}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return '';
}

function extrairDigitoRaLocal(raStr: string): string {
  const limpo = String(raStr || '')
    .toUpperCase()
    .replace(/\s+[A-Z]{2}$/, '')
    .trim();
  if (!limpo) return '';
  const m = limpo.match(/(?:[-–/]|\s+)([0-9X])$/);
  return m ? m[1] : '';
}

function rasEquivalentesLocal(
  raLimpoA: string,
  raRawA: string,
  raLimpoB: string,
  raRawB: string
): boolean {
  if (!raLimpoA || !raLimpoB) return false;
  if (raLimpoA === raLimpoB) return true;
  const digA = extrairDigitoRaLocal(raRawA);
  const digB = extrairDigitoRaLocal(raRawB);
  if (digA && !digB && raLimpoB === `${raLimpoA}${digA}`) return true;
  if (digB && !digA && raLimpoA === `${raLimpoB}${digB}`) return true;
  return false;
}

function extrairMesNumero(texto: string): number {
  const norm = removerAcentos(String(texto || ''))
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (!norm) return 0;
  if (MESES_PT_NUM[norm]) return MESES_PT_NUM[norm];
  const prefixo3 = norm.slice(0, 3);
  return MESES_PT_NUM[prefixo3] || 0;
}

/**
 * Resolve o intervalo ISO [inicio, fim] do bimestre conferido no Bolsa Família.
 */
export function resolverPeriodoBimestre(params: {
  periodoId?: string;
  mesesCiclo?: { mes1?: string; mes2?: string };
  abaCiclo?: string;
  anoReferencia?: number;
}): PeriodoBimestreIso | null {
  const aba = removerAcentos(String(params.abaCiclo || '')).toUpperCase();
  const mAnoAba = aba.match(/\b(20\d{2})\b/);
  const ano = mAnoAba
    ? Number(mAnoAba[1])
    : Number(params.anoReferencia || new Date().getFullYear());

  // 1. Tentar por periodoId explícito ou contido no nome da aba (ex.: "ABR_MAI", "CICLO_ABR_MAI_2026")
  const candidatosId = [
    removerAcentos(String(params.periodoId || '')).toUpperCase(),
    aba
  ];
  for (const cand of candidatosId) {
    for (const [chave, [m1, m2]] of Object.entries(PERIODOS_PADRAO_BOLSA)) {
      if (cand.includes(chave)) {
        return {
          inicio: `${ano}-${pad2(m1)}-01`,
          fim: `${ano}-${pad2(m2)}-${pad2(ultimoDiaDoMes(ano, m2))}`,
          ano,
          rotulo: `${pad2(m1)}/${ano} a ${pad2(m2)}/${ano}`
        };
      }
    }
  }

  // 2. Tentar pelos nomes dos dois meses (mesesCiclo.mes1 / mesesCiclo.mes2)
  const m1 = extrairMesNumero(params.mesesCiclo?.mes1 || '');
  const m2 = extrairMesNumero(params.mesesCiclo?.mes2 || '');
  if (m1 > 0 && m2 > 0) {
    const mesInicio = Math.min(m1, m2);
    const mesFim = Math.max(m1, m2);
    return {
      inicio: `${ano}-${pad2(mesInicio)}-01`,
      fim: `${ano}-${pad2(mesFim)}-${pad2(ultimoDiaDoMes(ano, mesFim))}`,
      ano,
      rotulo: `${pad2(mesInicio)}/${ano} a ${pad2(mesFim)}/${ano}`
    };
  }
  if (m1 > 0) {
    return {
      inicio: `${ano}-${pad2(m1)}-01`,
      fim: `${ano}-${pad2(m1)}-${pad2(ultimoDiaDoMes(ano, m1))}`,
      ano,
      rotulo: `${pad2(m1)}/${ano}`
    };
  }

  return null;
}

/**
 * Verifica se o período do atestado intersecta o bimestre conferido.
 */
export function atestadoIntersectaBimestre(
  atestado: AtestadoChamadaRegistro,
  bimestre: PeriodoBimestreIso
): { intersecta: boolean; endDate: string; diasNoPeriodo: number } {
  const startDate = String(atestado.startDate || '').trim();
  const dias = Math.max(1, Number(atestado.daysCount || 0) || (atestado.appliedDates?.length || 0));
  const endDate = startDate ? somarDiasIso(startDate, Math.max(0, dias - 1)) : '';

  if (startDate && endDate) {
    const intersecta = startDate <= bimestre.fim && endDate >= bimestre.inicio;
    if (intersecta) {
      return { intersecta: true, endDate, diasNoPeriodo: dias };
    }
  }

  const aplicadas = Array.isArray(atestado.appliedDates) ? atestado.appliedDates : [];
  const aplicadasNoBimestre = aplicadas.filter(
    (d) => typeof d === 'string' && d >= bimestre.inicio && d <= bimestre.fim
  );
  if (aplicadasNoBimestre.length > 0) {
    const ordenadas = [...aplicadasNoBimestre].sort();
    return {
      intersecta: true,
      endDate: endDate || ordenadas[ordenadas.length - 1],
      diasNoPeriodo: dias || ordenadas.length
    };
  }

  return { intersecta: false, endDate, diasNoPeriodo: 0 };
}

/**
 * Determina se uma linha da conferência do Bolsa Família está abaixo do limite de frequência
 * (60% Educação Infantil / 75% Ensino Fundamental). Nunca altera status nem percentual.
 */
export function alunoEstaAbaixoDoLimiteBolsa(row: Record<string, any>): boolean {
  if (!row || typeof row !== 'object') return false;
  if (row._abaixoLimite === true || row.abaixoLimite === true) return true;
  if (row._abaixoLimite === false || row.abaixoLimite === false) return false;

  const statusPerc = removerAcentos(
    String(row['Status do percentual'] || row['Status'] || '')
  ).toUpperCase();
  if (statusPerc.includes('ABAIXO')) return true;
  if (
    statusPerc.includes('OK') ||
    statusPerc.includes('REGULAR') ||
    statusPerc.includes('ACIMA') ||
    statusPerc.includes('MOVIMENTA') ||
    statusPerc.includes('TRANSFERID')
  ) {
    return false;
  }

  // Fallback defensivo caso a linha venha da visão dedicada `abaixoLimite` sem campo de status textual
  const turma = removerAcentos(String(row['Turma'] || '')).toUpperCase();
  const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/.test(turma);
  const limiteMin = isInfantil ? 60 : 75;

  const parsePerc = (val: unknown): number | null => {
    const str = String(val || '').replace('%', '').replace(',', '.').trim();
    if (!str) return null;
    const n = Number(str);
    return Number.isFinite(n) ? n : null;
  };

  const p1 = parsePerc(row['Presenca Mes 1']);
  const p2 = parsePerc(row['Presenca Mes 2']);
  if (p1 !== null && p1 < limiteMin) return true;
  if (p2 !== null && p2 < limiteMin) return true;
  return false;
}

interface AlunoPilotoIndiceItem {
  turmaCodigo: string;
  turmaNome: string;
  nr: number;
  nomeNorm: string;
  raRaw: string;
  raLimpo: string;
  nascIso: string;
}

function indexarTurmasPiloto(turmasPiloto: TurmaListaPilotoDrive[]): AlunoPilotoIndiceItem[] {
  const itens: AlunoPilotoIndiceItem[] = [];
  for (const t of turmasPiloto || []) {
    const turmaCodigo =
      t.turmaCodigo || extrairCodigoCanonicoTurma(t.planilhaNome || t.turmaExibicao);
    for (const al of t.alunos || []) {
      const raRaw = String(al.ra || '').trim();
      const raLimpo = al.raLimpo || extrairRaBaseLimpo(raRaw);
      itens.push({
        turmaCodigo,
        turmaNome: t.turmaExibicao || t.planilhaNome || '',
        nr: Number(al.nr || 0),
        nomeNorm: al.nomeNormalizado || normalizarNomeAluno(al.nome),
        raRaw,
        raLimpo,
        nascIso: normalizarDataNascBrOuIso(al.dataNascimento)
      });
    }
  }
  return itens;
}

interface IdentidadeResolvida {
  nomesNorm: string[];
  turmaCodigo: string;
  nr: number;
  raRaw: string;
  raLimpo: string;
  nascIso: string;
}

function resolverIdentidadeAtestado(
  cert: AtestadoChamadaRegistro,
  indicePiloto: AlunoPilotoIndiceItem[]
): IdentidadeResolvida {
  const nomeNorm = normalizarNomeAluno(cert.studentName || '');
  const turmaCodigo = extrairCodigoCanonicoTurma(cert.className || '');
  const nr = Number(cert.studentNumber || 0);
  let raRaw = String(cert.studentRa || '').trim();
  let raLimpo = extrairRaBaseLimpo(raRaw);
  let nascIso = normalizarDataNascBrOuIso(cert.studentBirthDate || '');

  if (!raLimpo && indicePiloto.length > 0 && nomeNorm) {
    // 1. Mesmo código de turma + nome exato (+ preferência por Nº igual)
    const daTurmaExato = indicePiloto.filter(
      (p) => p.turmaCodigo === turmaCodigo && p.nomeNorm === nomeNorm
    );
    const escolhido =
      daTurmaExato.length === 1
        ? daTurmaExato[0]
        : daTurmaExato.find((p) => nr > 0 && p.nr === nr) || null;

    if (escolhido) {
      raRaw = escolhido.raRaw;
      raLimpo = escolhido.raLimpo;
      if (!nascIso) nascIso = escolhido.nascIso;
    } else if (nr > 0 && turmaCodigo) {
      // 2. Mesmo código de turma + Nº igual + um nome sendo sufixo exato do outro (sem conflito de nascimento)
      const porNrSufixo = indicePiloto.filter(
        (p) =>
          p.turmaCodigo === turmaCodigo &&
          p.nr === nr &&
          (!nascIso || !p.nascIso || p.nascIso === nascIso) &&
          (p.nomeNorm.endsWith(` ${nomeNorm}`) || nomeNorm.endsWith(` ${p.nomeNorm}`))
      );
      if (porNrSufixo.length === 1) {
        raRaw = porNrSufixo[0].raRaw;
        raLimpo = porNrSufixo[0].raLimpo;
        if (!nascIso) nascIso = porNrSufixo[0].nascIso;
      }
    }
  }

  return {
    nomesNorm: nomeNorm ? [nomeNorm] : [],
    turmaCodigo,
    nr,
    raRaw,
    raLimpo,
    nascIso
  };
}

function resolverIdentidadeAlunoBolsa(
  row: Record<string, any>,
  indicePiloto: AlunoPilotoIndiceItem[],
  vinculos: VinculoAluno[]
): IdentidadeResolvida {
  const nis = String(row['NIS Bolsa Familia'] || row['NIS'] || '').trim();
  const nomeBolsa = String(row['Nome no Bolsa Familia'] || row['Nome Aluno'] || '').trim();
  const nomeDiario = String(
    row['Nome encontrado no diario'] || row['Melhor match no diario'] || ''
  ).trim();
  let turmaStr = String(row['Turma'] || '').trim();

  const nomesSet = new Set<string>();
  const addNome = (n: string) => {
    const norm = normalizarNomeAluno(n);
    if (norm) nomesSet.add(norm);
  };
  addNome(nomeDiario);
  addNome(nomeBolsa);

  // Enriquecer com vínculo NIS memorizado, se existir
  if (nis && vinculos.length > 0) {
    const v = vinculos.find((item) => String(item.nis || '').trim() === nis);
    if (v) {
      addNome(v.nomeDiario || '');
      addNome(v.nomeBolsa || '');
      if (!turmaStr && v.turma) turmaStr = v.turma;
    }
  }

  const nomesNorm = Array.from(nomesSet);
  const turmaCodigo = turmaStr ? extrairCodigoCanonicoTurma(turmaStr) : '';
  const nr = Number(row['Numero chamada'] || row['Nr'] || row['nr'] || 0);
  let raRaw = String(row['RA'] || row['ra'] || '').trim();
  let raLimpo = extrairRaBaseLimpo(raRaw);
  let nascIso = normalizarDataNascBrOuIso(
    row['Dt. Nasc. Bolsa Familia'] || row['Data Nascimento'] || row['dataNascimento'] || ''
  );

  // Resolver RA confiável via Lista Piloto quando o aluno do Bolsa não traz RA direto
  if (!raLimpo && indicePiloto.length > 0 && nomesNorm.length > 0) {
    const candidatos = indicePiloto.filter((p) => {
      if (!nomesNorm.includes(p.nomeNorm)) return false;
      if (nascIso && p.nascIso && nascIso !== p.nascIso) return false;
      return true;
    });

    // Preferir mesma turma ou mesma data de nascimento; nunca assumir se houver homônimos ambíguos
    const mesmaTurma = turmaCodigo
      ? candidatos.filter((p) => p.turmaCodigo === turmaCodigo)
      : [];
    const mesmaNasc = nascIso ? candidatos.filter((p) => p.nascIso === nascIso) : [];

    const escolhido =
      mesmaTurma.length === 1
        ? mesmaTurma[0]
        : mesmaNasc.length === 1
        ? mesmaNasc[0]
        : candidatos.length === 1 && (!turmaCodigo || candidatos[0].turmaCodigo === turmaCodigo)
        ? candidatos[0]
        : null;

    if (escolhido) {
      raRaw = escolhido.raRaw;
      raLimpo = escolhido.raLimpo;
      if (!nascIso) nascIso = escolhido.nascIso;
    }
  }

  return {
    nomesNorm,
    turmaCodigo,
    nr,
    raRaw,
    raLimpo,
    nascIso
  };
}

function avaliarVinculoIdentidade(
  bolsa: IdentidadeResolvida,
  cert: IdentidadeResolvida,
  indicePiloto: AlunoPilotoIndiceItem[]
): 'RA' | 'PAREAMENTO_SEGURO' | 'CONFERENCIA_MANUAL' | 'SEM_MATCH' {
  // 1. Chave principal: RA equivalente
  if (bolsa.raLimpo && cert.raLimpo) {
    return rasEquivalentesLocal(bolsa.raLimpo, bolsa.raRaw, cert.raLimpo, cert.raRaw)
      ? 'RA'
      : 'SEM_MATCH';
  }

  // Conflito explícito de data de nascimento sempre bloqueia o pareamento
  if (bolsa.nascIso && cert.nascIso && bolsa.nascIso !== cert.nascIso) {
    return 'SEM_MATCH';
  }

  const certNomeNorm = cert.nomesNorm[0] || '';
  if (!certNomeNorm || !bolsa.nomesNorm.length) {
    return 'SEM_MATCH';
  }

  // 2. Sem RA em ao menos um dos lados: exige nome completo EXATO (nunca nome parecido solto!)
  const nomeExato = bolsa.nomesNorm.includes(certNomeNorm);
  if (!nomeExato) {
    return 'SEM_MATCH';
  }

  const mesmaTurma = Boolean(
    bolsa.turmaCodigo && cert.turmaCodigo && bolsa.turmaCodigo === cert.turmaCodigo
  );
  const mesmaNasc = Boolean(bolsa.nascIso && cert.nascIso && bolsa.nascIso === cert.nascIso);

  // Verificar homônimo na base da Lista Piloto para não assumir identidade em caso de ambiguidade
  const homonimosNaBase = indicePiloto.filter((p) => p.nomeNorm === certNomeNorm);
  const rasDistintosHomonimos = new Set(homonimosNaBase.map((p) => p.raLimpo).filter(Boolean));
  if (rasDistintosHomonimos.size > 1) {
    // Existem dois alunos distintos com exatamente o mesmo nome -> sinaliza conferência manual!
    return 'CONFERENCIA_MANUAL';
  }

  // Pareamento seguro exige nome completo exato + confirmação por turma OU data de nascimento
  if (mesmaTurma || mesmaNasc) {
    return 'PAREAMENTO_SEGURO';
  }

  // Nome exato solto sem turma coincidente nem data de nascimento nem RA -> não assume, pede conferência manual
  return 'CONFERENCIA_MANUAL';
}

function formatarTextoAvisoAtestados(
  status: 'CONFIRMADO' | 'AMBIGUO',
  atestados: AtestadoCruzadoDetalhe[],
  totalDias: number
): string {
  if (status === 'AMBIGUO') {
    return atestados.length === 1
      ? `Possível atestado na Chamada (${atestados[0].periodoFormatado}) — conferir manualmente`
      : `${atestados.length} possíveis atestados na Chamada — conferir manualmente`;
  }
  const diaLabel = totalDias === 1 ? '1 dia' : `${totalDias} dias`;
  if (atestados.length === 1) {
    return `Atestado cadastrado: ${diaLabel} (${atestados[0].periodoFormatado})`;
  }
  const periodos = atestados.map((a) => a.periodoFormatado).join('; ');
  return `${atestados.length} atestados cadastrados: ${diaLabel} (${periodos})`;
}

/**
 * Cruza atestados médicos cadastrados no módulo Chamada com um aluno da conferência do Bolsa Família.
 *
 * REGRA CENTRAL: puramente informativo — NÃO abate faltas, NÃO recalcula frequência,
 * NÃO altera percentual nem status do aluno.
 * Retorna `null` para alunos acima do limite ou sem atestados no bimestre.
 */
export function cruzarAtestadosParaAlunoBolsa(params: {
  row: Record<string, any>;
  atestados: AtestadoChamadaRegistro[];
  bimestre: PeriodoBimestreIso | null;
  turmasPiloto?: TurmaListaPilotoDrive[];
  vinculos?: VinculoAluno[];
}): ResumoAtestadoBolsaAluno | null {
  const { row, atestados, bimestre, turmasPiloto = [], vinculos = [] } = params;
  if (!bimestre || !atestados?.length) return null;
  if (!alunoEstaAbaixoDoLimiteBolsa(row)) return null;

  const indicePiloto = indexarTurmasPiloto(turmasPiloto);
  const idBolsa = resolverIdentidadeAlunoBolsa(row, indicePiloto, vinculos);

  const confirmados: AtestadoCruzadoDetalhe[] = [];
  const ambiguos: AtestadoCruzadoDetalhe[] = [];

  for (const cert of atestados) {
    const inter = atestadoIntersectaBimestre(cert, bimestre);
    if (!inter.intersecta) continue;

    const idCert = resolverIdentidadeAtestado(cert, indicePiloto);
    const criterio = avaliarVinculoIdentidade(idBolsa, idCert, indicePiloto);
    if (criterio === 'SEM_MATCH') continue;

    const inicioBr = formatarDiaMesIso(cert.startDate);
    const fimBr = formatarDiaMesIso(inter.endDate);
    const periodoFormatado =
      inter.diasNoPeriodo <= 1 || !fimBr || inicioBr === fimBr
        ? inicioBr
        : `${inicioBr} a ${fimBr}`;

    const detalhe: AtestadoCruzadoDetalhe = {
      id: cert.id,
      className: cert.className,
      studentName: cert.studentName,
      studentNumber: Number(cert.studentNumber || 0),
      studentRa: idCert.raRaw || '',
      startDate: cert.startDate,
      endDate: inter.endDate,
      periodoFormatado,
      daysCount: inter.diasNoPeriodo,
      appliedDates: Array.isArray(cert.appliedDates) ? cert.appliedDates : [],
      note: String(cert.note || '').trim(),
      criterioMatch: criterio
    };

    if (criterio === 'CONFERENCIA_MANUAL') {
      ambiguos.push(detalhe);
    } else {
      confirmados.push(detalhe);
    }
  }

  if (confirmados.length > 0) {
    confirmados.sort((a, b) => a.startDate.localeCompare(b.startDate));
    const totalDias = confirmados.reduce((acc, item) => acc + item.daysCount, 0);
    const totalDiasLetivosAplicados = confirmados.reduce(
      (acc, item) => acc + item.appliedDates.length,
      0
    );
    const criterioPrincipal = confirmados.some((c) => c.criterioMatch === 'RA')
      ? 'RA'
      : 'PAREAMENTO_SEGURO';

    return {
      status: 'CONFIRMADO',
      criterioMatch: criterioPrincipal,
      totalDias,
      totalDiasLetivosAplicados,
      textoAviso: formatarTextoAvisoAtestados('CONFIRMADO', confirmados, totalDias),
      atestados: confirmados
    };
  }

  if (ambiguos.length > 0) {
    ambiguos.sort((a, b) => a.startDate.localeCompare(b.startDate));
    const totalDias = ambiguos.reduce((acc, item) => acc + item.daysCount, 0);
    const totalDiasLetivosAplicados = ambiguos.reduce(
      (acc, item) => acc + item.appliedDates.length,
      0
    );
    return {
      status: 'AMBIGUO',
      criterioMatch: 'CONFERENCIA_MANUAL',
      totalDias,
      totalDiasLetivosAplicados,
      textoAviso: formatarTextoAvisoAtestados('AMBIGUO', ambiguos, totalDias),
      atestados: ambiguos
    };
  }

  return null;
}

/**
 * Gera um mapa indexado pela chave da linha (`gerarChaveLinha(row)`) com o resumo de atestados
 * para cada aluno abaixo do limite no bimestre.
 */
export function cruzarAtestadosComListaAbaixoLimite(params: {
  rows: Record<string, any>[];
  gerarChaveLinha: (row: Record<string, any>) => string;
  atestados: AtestadoChamadaRegistro[];
  bimestre: PeriodoBimestreIso | null;
  turmasPiloto?: TurmaListaPilotoDrive[];
  vinculos?: VinculoAluno[];
}): Record<string, ResumoAtestadoBolsaAluno> {
  const resultado: Record<string, ResumoAtestadoBolsaAluno> = {};
  if (!params.bimestre || !params.atestados?.length || !params.rows?.length) {
    return resultado;
  }

  for (const row of params.rows) {
    const resumo = cruzarAtestadosParaAlunoBolsa({
      row,
      atestados: params.atestados,
      bimestre: params.bimestre,
      turmasPiloto: params.turmasPiloto,
      vinculos: params.vinculos
    });
    if (resumo) {
      resultado[params.gerarChaveLinha(row)] = resumo;
    }
  }
  return resultado;
}
