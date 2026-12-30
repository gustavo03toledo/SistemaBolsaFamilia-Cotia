import {
  addCalendarDays,
  extractClassPeriod,
  findNoClassForDate,
  formatDateBr,
  getMonthKeyFromDate,
  isAeeClass,
  isStudentBlockedOnDate,
  isWeekend,
  parseIsoDate,
  stripAccents
} from '../chamada/utils/dateUtils.ts';

export interface LegendaItem {
  codigo: string;
  titulo: string;
  descricao: string;
  classeCor: string;
}

export const LEGENDA_CODIGOS_CHAMADA: LegendaItem[] = [
  {
    codigo: 'C',
    titulo: 'Compareceu',
    descricao: 'Aluno presente na aula',
    classeCor: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  },
  {
    codigo: 'F',
    titulo: 'Falta',
    descricao: 'Ausência sem atestado',
    classeCor: 'bg-red-100 text-red-800 border-red-200'
  },
  {
    codigo: 'A',
    titulo: 'Atestado',
    descricao: 'Falta justificada por atestado médico',
    classeCor: 'bg-blue-100 text-blue-800 border-blue-200'
  }
];

export const LEGENDA_SIGLAS_MOVIMENTACAO: Array<{ sigla: string; significado: string }> = [
  { sigla: 'TRAN', significado: 'Transferido' },
  { sigla: 'REMA', significado: 'Remanejado' },
  { sigla: 'BXTR', significado: 'Baixa por transferência' },
  { sigla: 'NCOM', significado: 'Não compareceu' },
  { sigla: 'CEDE', significado: 'Desistência / cessão' },
  { sigla: 'ABAN', significado: 'Abandono' }
];

/**
 * Normaliza o nome de uma turma para pareamento consistente entre Lista Piloto,
 * cartões da Chamada, tela de chamada do dia e grade mensal, ignorando acentos,
 * hífens, símbolos ordinais (º/°), parênteses e espaços extras.
 */
export function normalizarChaveTurmaChamada(nome: string): string {
  return stripAccents(nome)
    .replace(/[º°ª]/g, ' ')
    .replace(/[-–—_/\\|().,]+/g, ' ')
    .replace(/\bMATUTINO\b/g, 'MANHA')
    .replace(/\bVESPERTINO\b/g, 'TARDE')
    .replace(/\bNOTURNO\b/g, 'NOITE')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Padroniza a exibição visual do nome da turma sem códigos técnicos internos.
 */
export function formatarNomeTurmaPadronizado(nome: string): string {
  const limpo = String(nome || '')
    .replace(/\s*[-–—]+\s*/g, ' • ')
    .replace(/\s+/g, ' ')
    .trim();
  return limpo || 'Turma sem nome';
}

/**
 * Oculta códigos técnicos internos (ex.: ESCOLA_PADRAO, Escola Ativa) e devolve nome amigável.
 */
export function resolverNomeEscolaAmigavel(
  nomeEscola?: string | null,
  fallback = 'Unidade Escolar'
): string {
  const limpo = String(nomeEscola || '').trim();
  if (
    !limpo ||
    limpo.toUpperCase() === 'ESCOLA_PADRAO' ||
    limpo.toLowerCase() === 'escola ativa'
  ) {
    return fallback;
  }
  return limpo;
}

/**
 * Traduz erros técnicos de planilha/Apps Script/rede para linguagem clara da secretaria escolar.
 */
export function traduzirErroChamadaParaEscola(erro: unknown): string {
  const msgBruta =
    typeof erro === 'string'
      ? erro
      : String((erro as any)?.message || '');
  const code = String((erro as any)?.code || '').toUpperCase();
  const upper = msgBruta.toUpperCase();

  if (
    code === 'TIMEOUT' ||
    upper.includes('ABORT') ||
    upper.includes('TEMPO LIMITE') ||
    upper.includes('TIMEOUT')
  ) {
    return 'A conexão demorou mais do que o esperado. Verifique a internet e toque em "Tentar novamente".';
  }

  if (
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORKERROR') ||
    upper.includes('ERR_NETWORK')
  ) {
    return 'Não foi possível conectar ao servidor da escola agora. Verifique sua conexão e tente novamente.';
  }

  if (
    code === 'MONTH_NOT_FOUND' ||
    upper.includes('MONTH_NOT_FOUND') ||
    upper.includes('MÊS NÃO ENCONTRADO') ||
    upper.includes('MES NAO ENCONTRADO')
  ) {
    return 'Este mês ainda não foi aberto na Chamada Escolar.';
  }

  if (
    code === 'CLASS_SHEET_NOT_FOUND' ||
    upper.includes('CLASS_SHEET_NOT_FOUND') ||
    upper.includes('NÃO FOI ENCONTRADA NESTA PLANILHA')
  ) {
    return 'Esta turma ainda não está atualizada neste mês. Use "Atualizar alunos" na aba Meses ou sincronize as turmas.';
  }

  if (
    upper.includes('MUITOS PEDIDOS SIMULTÂNEOS') ||
    upper.includes('MUITOS PEDIDOS SIMULTANEOS') ||
    upper.includes('SERVICE INVOKED TOO MANY TIMES') ||
    upper.includes('RATE LIMIT')
  ) {
    return 'O sistema recebeu muitos acessos ao mesmo tempo. Aguarde alguns segundos e toque em "Tentar novamente".';
  }

  if (
    upper.includes('PASTA') &&
    (upper.includes('NÃO CONFIGURADA') || upper.includes('NAO CONFIGURADA') || upper.includes('PILOT_FOLDER'))
  ) {
    return 'A pasta das turmas ainda não foi vinculada. Abra Configurações para conectar a pasta da escola.';
  }

  if (
    upper.includes('YYYY-MM') ||
    upper.includes('INVALID_MONTH') ||
    upper.includes('INVALID_DATE') ||
    upper.includes('INVALID RANGE') ||
    upper.includes('SHEET') ||
    upper.includes('SPREADSHEET') ||
    upper.includes('APPS SCRIPT') ||
    upper.includes('JSON')
  ) {
    return 'Não foi possível carregar os dados da Chamada neste momento. Toque em "Tentar novamente" ou verifique as Configurações.';
  }

  const limpa = msgBruta
    .replace(/\(\s*\d{4}-\d{2}\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return limpa || 'Não foi possível concluir a operação. Tente novamente em instantes.';
}

/**
 * Seleciona qual mês abrir por padrão na Grade Mensal:
 * - Sempre prioriza o mês ATUAL (hoje);
 * - Se o mês atual ainda não existir, escolhe o mês mais recente até hoje (nunca pula para um mês futuro);
 * - Só usa um mês futuro se não existir nenhum mês atual ou passado.
 */
export function selecionarMesInicialGrade(
  months: Array<{ monthKey: string; label?: string }>,
  todayIso: string
): string {
  if (!Array.isArray(months) || months.length === 0) return '';
  const currentMonthKey = getMonthKeyFromDate(todayIso);
  if (!currentMonthKey) return months[0]?.monthKey || '';

  const exact = months.find((m) => m.monthKey === currentMonthKey);
  if (exact) return exact.monthKey;

  const ordenadosDesc = [...months]
    .filter((m) => Boolean(m?.monthKey))
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));

  const passadoMaisRecente = ordenadosDesc.find((m) => m.monthKey < currentMonthKey);
  if (passadoMaisRecente) return passadoMaisRecente.monthKey;

  const futuroMaisProximo = [...ordenadosDesc].reverse().find((m) => m.monthKey > currentMonthKey);
  return futuroMaisProximo?.monthKey || ordenadosDesc[0]?.monthKey || '';
}

/**
 * Retorna true quando monthKey é anterior ao mês atual (mês histórico = somente leitura).
 */
export function ehMesHistorico(monthKey: string, todayIso: string): boolean {
  const currentMonthKey = getMonthKeyFromDate(todayIso);
  if (!monthKey || !currentMonthKey) return false;
  return monthKey < currentMonthKey;
}

export interface EstadoDiaAula {
  tipo: 'AULA' | 'FIM_DE_SEMANA' | 'SEM_AULA';
  rotulo: string;
  motivo: string;
  escopo?: string;
  registro?: any;
}

/**
 * Classifica uma data para a turma (aula normal, fim de semana ou feriado/recesso/sem aula)
 * como estado próprio, sem erro vermelho.
 */
export function classificarEstadoDiaAula(
  dateIso: string,
  noClassDays: any[],
  className = ''
): EstadoDiaAula {
  if (!dateIso || isWeekend(dateIso)) {
    return {
      tipo: 'FIM_DE_SEMANA',
      rotulo: 'Fim de semana',
      motivo: 'Não há aula aos sábados e domingos.'
    };
  }

  const noClass = findNoClassForDate(noClassDays || [], dateIso, className);
  if (noClass) {
    const motivo = String(noClass.reason || 'Dia sem aula').trim();
    const upper = stripAccents(motivo);
    const rotulo = upper.includes('RECESSO')
      ? 'Recesso escolar'
      : upper.includes('FERIADO')
      ? 'Feriado'
      : 'Dia sem aula';
    return {
      tipo: 'SEM_AULA',
      rotulo,
      motivo,
      escopo: noClass.scope,
      registro: noClass
    };
  }

  return {
    tipo: 'AULA',
    rotulo: 'Dia letivo',
    motivo: ''
  };
}

export type StatusDiarioTurmaTipo = 'FEITA' | 'PENDENTE' | 'SEM_AULA' | 'FIM_DE_SEMANA';

export interface StatusDiarioTurma {
  className: string;
  chaveNormalizada: string;
  ativos: number;
  movimentados: number;
  total: number;
  C: number;
  F: number;
  A: number;
  marcados: number;
  pendentesAlunos: number;
  statusDia: StatusDiarioTurmaTipo;
  rotuloSemAula?: string;
  motivoSemAula?: string;
}

export interface ResumoDiarioEscola {
  dateIso: string;
  totalTurmas: number;
  turmasFeitas: number;
  turmasPendentes: number;
  turmasSemAula: number;
  presentesHoje: number;
  faltasHoje: number;
  atestadosHoje: number;
  porTurma: Record<string, StatusDiarioTurma>;
}

/**
 * Calcula de forma consistente o status diário de todas as turmas (chamada feita hoje,
 * pendente hoje ou sem aula/recesso) usando normalização de nome sem acento/hífen.
 */
export function calcularStatusDiarioTurmas(params: {
  classes: any[];
  monthAttendanceClasses: any[] | null;
  dateIso: string;
  noClassDays: any[];
}): ResumoDiarioEscola {
  const { classes, monthAttendanceClasses, dateIso, noClassDays } = params;
  const attPorChave = new Map<string, any>();

  for (const attCls of monthAttendanceClasses || []) {
    if (!attCls?.className || isAeeClass(attCls.className)) continue;
    attPorChave.set(normalizarChaveTurmaChamada(attCls.className), attCls);
  }

  const porTurma: Record<string, StatusDiarioTurma> = {};
  let turmasFeitas = 0;
  let turmasPendentes = 0;
  let turmasSemAula = 0;
  let presentesHoje = 0;
  let faltasHoje = 0;
  let atestadosHoje = 0;

  const turmasValidas = (classes || []).filter((c) => c?.name && !isAeeClass(c.name));

  for (const cls of turmasValidas) {
    const chave = normalizarChaveTurmaChamada(cls.name);
    const att = attPorChave.get(chave);
    const estadoDia = classificarEstadoDiaAula(dateIso, noClassDays || [], cls.name);

    const listaAlunos = Array.isArray(att?.students)
      ? att.students
      : Array.isArray(cls.students)
      ? cls.students
      : [];

    let ativos = 0;
    let movimentados = 0;
    let C = 0;
    let F = 0;
    let A = 0;

    if (listaAlunos.length > 0) {
      for (const st of listaAlunos) {
        if (isStudentBlockedOnDate(st, dateIso)) {
          movimentados++;
          continue;
        }
        ativos++;
        const code = att ? st.records?.[dateIso] || '' : '';
        if (code === 'C') C++;
        else if (code === 'F') F++;
        else if (code === 'A') A++;
      }
    } else {
      const total = Number(cls.studentCount || 0);
      movimentados = Number(cls.movedCount || 0);
      ativos = Math.max(0, total - movimentados);
    }

    const total = listaAlunos.length > 0 ? listaAlunos.length : ativos + movimentados;
    const marcados = C + F + A;
    const pendentesAlunos = Math.max(0, ativos - marcados);

    let statusDia: StatusDiarioTurmaTipo;
    if (estadoDia.tipo === 'FIM_DE_SEMANA') {
      statusDia = 'FIM_DE_SEMANA';
      turmasSemAula++;
    } else if (estadoDia.tipo === 'SEM_AULA') {
      statusDia = 'SEM_AULA';
      turmasSemAula++;
    } else if (marcados > 0) {
      statusDia = 'FEITA';
      turmasFeitas++;
    } else {
      statusDia = 'PENDENTE';
      turmasPendentes++;
    }

    presentesHoje += C;
    faltasHoje += F;
    atestadosHoje += A;

    porTurma[chave] = {
      className: cls.name,
      chaveNormalizada: chave,
      ativos,
      movimentados,
      total,
      C,
      F,
      A,
      marcados,
      pendentesAlunos,
      statusDia,
      rotuloSemAula: estadoDia.tipo === 'SEM_AULA' ? estadoDia.rotulo : undefined,
      motivoSemAula: estadoDia.tipo === 'SEM_AULA' ? estadoDia.motivo : undefined
    };
  }

  return {
    dateIso,
    totalTurmas: turmasValidas.length,
    turmasFeitas,
    turmasPendentes,
    turmasSemAula,
    presentesHoje,
    faltasHoje,
    atestadosHoje,
    porTurma
  };
}

export interface ResultadoValidacaoChamada {
  podeSalvarDireto: boolean;
  bloqueado: boolean;
  nivel: 'OK' | 'AVISO_INCOMPLETA' | 'BLOQUEADO_ZERADA';
  ativos: number;
  marcados: number;
  pendentes: number;
  mensagem: string;
}

/**
 * Valida a chamada antes de gravar:
 * - Bloqueia se nenhum aluno ativo foi marcado (chamada zerada);
 * - Pede confirmação se ainda faltam alunos ativos sem marcação (chamada incompleta).
 */
export function validarChamadaParaSalvar(params: {
  students: any[];
  draftStatuses: Record<string, string>;
  dateIso: string;
  getStudentKeyFn: (st: any) => string;
}): ResultadoValidacaoChamada {
  const { students, draftStatuses, dateIso, getStudentKeyFn } = params;
  let ativos = 0;
  let marcados = 0;

  for (const st of students || []) {
    if (isStudentBlockedOnDate(st, dateIso)) continue;
    ativos++;
    const code = draftStatuses[getStudentKeyFn(st)] || '';
    if (code === 'C' || code === 'F' || code === 'A') {
      marcados++;
    }
  }

  const pendentes = Math.max(0, ativos - marcados);

  if (ativos > 0 && marcados === 0) {
    return {
      podeSalvarDireto: false,
      bloqueado: true,
      nivel: 'BLOQUEADO_ZERADA',
      ativos,
      marcados,
      pendentes,
      mensagem:
        'A chamada está zerada. Marque os alunos ou toque em "Todos Presentes (C)" antes de salvar.'
    };
  }

  if (pendentes > 0) {
    return {
      podeSalvarDireto: false,
      bloqueado: false,
      nivel: 'AVISO_INCOMPLETA',
      ativos,
      marcados,
      pendentes,
      mensagem: `Ainda há ${pendentes} ${
        pendentes === 1 ? 'aluno ativo sem marcação' : 'alunos ativos sem marcação'
      } (${marcados} de ${ativos} preenchidos). Deseja salvar mesmo assim?`
    };
  }

  return {
    podeSalvarDireto: true,
    bloqueado: false,
    nivel: 'OK',
    ativos,
    marcados,
    pendentes: 0,
    mensagem: ''
  };
}

export interface ResumoDatasAtestado {
  diasCorridos: number;
  diasLetivos: number;
  dataInicioIso: string;
  dataInicioBr: string;
  dataFinalCorridaIso: string;
  dataFinalCorridaBr: string;
  dataFinalLetivaIso: string;
  dataFinalLetivaBr: string;
}

/**
 * Calcula explicitamente dias corridos, dias letivos marcados e data final do atestado.
 */
export function calcularResumoDatasAtestado(params: {
  startDate: string;
  daysCount: number;
  appliedDates: Array<{ date: string }>;
}): ResumoDatasAtestado {
  const diasCorridos = Math.max(0, Math.floor(Number(params.daysCount) || 0));
  const parsed = parseIsoDate(params.startDate);
  if (!parsed || diasCorridos < 1) {
    return {
      diasCorridos: 0,
      diasLetivos: 0,
      dataInicioIso: '',
      dataInicioBr: '',
      dataFinalCorridaIso: '',
      dataFinalCorridaBr: '',
      dataFinalLetivaIso: '',
      dataFinalLetivaBr: ''
    };
  }

  const dataFinalCorridaIso = addCalendarDays(parsed.iso, diasCorridos - 1);
  const applied = params.appliedDates || [];
  const ultimaLetiva = applied.length > 0 ? applied[applied.length - 1].date : '';

  return {
    diasCorridos,
    diasLetivos: applied.length,
    dataInicioIso: parsed.iso,
    dataInicioBr: formatDateBr(parsed.iso),
    dataFinalCorridaIso,
    dataFinalCorridaBr: formatDateBr(dataFinalCorridaIso),
    dataFinalLetivaIso: ultimaLetiva,
    dataFinalLetivaBr: ultimaLetiva ? formatDateBr(ultimaLetiva) : ''
  };
}

/**
 * Filtra lista de alunos no lançamento de atestados por nome ou número de chamada (sem depender de acento).
 */
export function filtrarAlunosAtestado<T extends { name: string; number?: number | string }>(
  students: T[],
  query: string
): T[] {
  const q = stripAccents(query).trim();
  if (!q) return students || [];
  return (students || []).filter((st) => {
    const nomeNorm = stripAccents(st.name);
    const numStr = String(st.number ?? '').trim();
    return nomeNorm.includes(q) || numStr === q || numStr.includes(q);
  });
}

/**
 * Monta o cabeçalho padrão das Declarações sincronizado com a escola ativa do sistema.
 */
export function construirCabecalhoEscolaDeclaracao(escolaAtivaNome?: string | null): {
  nomeCurto: string;
  nomeExtenso: string;
} {
  const amigavel = resolverNomeEscolaAmigavel(escolaAtivaNome, 'UNIDADE ESCOLAR');
  const upper = amigavel.toUpperCase();
  const nomeExtenso = upper.startsWith('EM ')
    ? `ESCOLA MUNICIPAL ${upper.slice(3).trim()}`
    : upper.startsWith('E.M. ')
    ? `ESCOLA MUNICIPAL ${upper.slice(5).trim()}`
    : upper.startsWith('ESCOLA ')
    ? upper
    : `ESCOLA MUNICIPAL ${upper}`;
  return {
    nomeCurto: upper,
    nomeExtenso
  };
}

/**
 * Agrupa turmas por turno para exibição limpa.
 */
export function obterTurnoAmigavel(className: string): string {
  return extractClassPeriod(className);
}
