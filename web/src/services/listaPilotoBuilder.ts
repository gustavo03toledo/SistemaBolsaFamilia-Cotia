import {
  extrairCodigoCanonicoTurma,
  extrairDiaMesCurto,
  formatarNomeCurtoTurma,
  normalizarSituacaoEscolar,
  obterNomeTurmaDaPlanilha
} from './sedExtractor.ts';
import { sanitizarSalaENrClasse } from './listaPilotoMetadados.ts';
import type { PayloadCriarListaPilotoSed } from './gasApi.ts';
import type { TurmaListaPilotoDrive, TurmaRelatorioSed } from '../types/sbf.ts';

export type PeriodoListaPiloto = 'MANHA' | 'TARDE';

export interface LinhaPreviaListaPiloto {
  rm: string;
  nr: number;
  nome: string;
  situacao: string;
  dataMovimentacao: string;
  dataNascimento: string;
  ra: string;
  direitoImagem: string;
  observacoes: string;
}

export interface PreviaCriacaoListaPiloto {
  jaExiste: boolean;
  turmaExistente: TurmaListaPilotoDrive | null;
  turmaCodigo: string;
  nomePlanilha: string;
  tituloTopo: string;
  periodo: PeriodoListaPiloto;
  sala: string;
  classe: string;
  horarios: string;
  anoLetivo: string;
  professora: string;
  nrClasse: string;
  linhas: LinhaPreviaListaPiloto[];
  totalAlunos: number;
  totalAtivos: number;
  totalMovimentados: number;
}

export function detectarPeriodoListaPiloto(
  textoTurma: string,
  horarios = ''
): PeriodoListaPiloto {
  const combinado = `${textoTurma || ''} ${horarios || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (/\b(TARDE|VESPERTINO|13:00|13H|17:40)\b/.test(combinado)) {
    return 'TARDE';
  }
  return 'MANHA';
}

export function obterHorarioPadraoPeriodo(periodo: PeriodoListaPiloto): string {
  return periodo === 'TARDE' ? '13:00 AS 17:40' : '07:00 AS 11:40';
}

export function formatarTituloTopoListaPiloto(classe: string, turmaCodigo = ''): string {
  const codigo = turmaCodigo || extrairCodigoCanonicoTurma(classe);
  if (codigo.startsWith('FUND_')) {
    const rest = codigo.replace('FUND_', '');
    if (rest.length >= 2) {
      return `${rest[0]}° ${rest.slice(1)}`;
    }
  }
  if (codigo.startsWith('PRE_')) {
    const rest = codigo.replace('PRE_', '');
    if (rest.length >= 2) {
      return `PRÉ ${rest[0]}° ${rest.slice(1)}`;
    }
    return `PRÉ ${rest}`.trim();
  }
  if (codigo === 'AEE') return 'AEE';
  if (codigo.startsWith('AEE_')) {
    const rest = codigo.replace('AEE_', '');
    return rest === 'MANHA' ? 'AEE MANHÃ' : `AEE ${rest}`;
  }
  return String(classe || codigo)
    .replace(/\s+(MANHA|MANHÃ|TARDE|INTEGRAL)?\s*ANUAL$/i, '')
    .trim()
    .toUpperCase();
}

export function formatarNomePlanilhaListaPiloto(
  turmaSed: TurmaRelatorioSed,
  periodo: PeriodoListaPiloto
): string {
  const codigo = turmaSed.turmaCodigo || extrairCodigoCanonicoTurma(turmaSed.turmaSed);
  const nomeCurto = formatarNomeCurtoTurma(turmaSed.turmaSed, codigo).toUpperCase();
  const sufixoPeriodo = periodo === 'TARDE' ? 'TARDE' : 'MANHÃ';
  if (/\b(MANHA|MANHÃ|TARDE|INTEGRAL)\b/i.test(nomeCurto)) {
    return nomeCurto;
  }
  return `${nomeCurto} ${sufixoPeriodo}`;
}

/**
 * Verifica se já existe Lista Piloto cadastrada para a mesma turma (código canônico ou nome normalizado).
 */
export function verificarListaPilotoExistente(
  turmaSed: TurmaRelatorioSed,
  turmasPilotoExistentes: TurmaListaPilotoDrive[]
): TurmaListaPilotoDrive | null {
  const codigoAlvo =
    turmaSed.turmaCodigo || extrairCodigoCanonicoTurma(turmaSed.turmaSed);
  const nomeAlvoNorm = obterNomeTurmaDaPlanilha(turmaSed.turmaSed)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

  for (const pil of turmasPilotoExistentes || []) {
    const codPil =
      pil.turmaCodigo ||
      extrairCodigoCanonicoTurma(pil.planilhaNome || pil.turmaExibicao);
    if (codigoAlvo && codPil && codPil === codigoAlvo) {
      return pil;
    }
    const nomePilNorm = obterNomeTurmaDaPlanilha(pil.planilhaNome || pil.turmaExibicao)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim();
    if (nomeAlvoNorm && nomePilNorm && nomePilNorm === nomeAlvoNorm) {
      return pil;
    }
  }
  return null;
}

/**
 * Monta a prévia completa para criação de uma nova Lista Piloto a partir do PDF "Alunos por Classe" (SED).
 * - Preenche do SED: N°, Nome completo, RA, Situação, Data Mov. (apenas para movimentados) e Data Nasc.
 * - Mantém vazios para a escola preencher: RM, Direito de Imagem (IM) e Observações.
 * - Detecta se já existe Lista Piloto da turma para impedir sobrescrita.
 */
export function construirPreviaListaPilotoDeSed(
  turmaSed: TurmaRelatorioSed,
  turmasPilotoExistentes: TurmaListaPilotoDrive[] = [],
  opcoes?: {
    periodo?: PeriodoListaPiloto;
    sala?: string;
    professora?: string;
    horarios?: string;
    anoLetivo?: string;
    nomePlanilha?: string;
    nrClasse?: string;
  }
): PreviaCriacaoListaPiloto {
  const turmaExistente = verificarListaPilotoExistente(turmaSed, turmasPilotoExistentes);
  const turmaCodigo =
    turmaSed.turmaCodigo || extrairCodigoCanonicoTurma(turmaSed.turmaSed);
  const periodo =
    opcoes?.periodo || detectarPeriodoListaPiloto(turmaSed.turmaSed, opcoes?.horarios);
  const nomePlanilha =
    (opcoes?.nomePlanilha || '').trim() || formatarNomePlanilhaListaPiloto(turmaSed, periodo);
  const classe = nomePlanilha;
  const tituloTopo = formatarTituloTopoListaPiloto(classe, turmaCodigo);
  const horarios =
    (opcoes?.horarios || '').trim() || obterHorarioPadraoPeriodo(periodo);
  const { sala, nrClasse } = sanitizarSalaENrClasse(
    opcoes?.sala ?? turmaSed.sala ?? '',
    opcoes?.nrClasse ?? turmaSed.nrClasse ?? ''
  );
  const anoLetivo =
    (opcoes?.anoLetivo || turmaSed.anoLetivo || String(new Date().getFullYear())).trim();
  const professora = (opcoes?.professora || '').trim();

  const alunosOrdenados = [...(turmaSed.alunos || [])].sort((a, b) => (a.nr || 0) - (b.nr || 0));
  const linhas: LinhaPreviaListaPiloto[] = alunosOrdenados.map((al) => {
    const sitNorm = normalizarSituacaoEscolar(al.situacao || al.situacaoNormalizada);
    const ehAtivo = sitNorm === 'ATIVO';
    return {
      rm: '',
      nr: al.nr,
      nome: al.nome,
      situacao: ehAtivo ? '' : sitNorm,
      dataMovimentacao: ehAtivo
        ? ''
        : al.dataMovimentacaoCurta || extrairDiaMesCurto(al.dataMovimentacao),
      dataNascimento: al.dataNascimento || '',
      ra: al.raFormatado || al.ra || '',
      direitoImagem: '',
      observacoes: ''
    };
  });

  const totalAtivos = linhas.filter((l) => !l.situacao).length;
  return {
    jaExiste: Boolean(turmaExistente),
    turmaExistente,
    turmaCodigo,
    nomePlanilha,
    tituloTopo,
    periodo,
    sala,
    classe,
    horarios,
    anoLetivo,
    professora,
    nrClasse,
    linhas,
    totalAlunos: linhas.length,
    totalAtivos,
    totalMovimentados: linhas.length - totalAtivos
  };
}

/**
 * Converte a prévia confirmada em payload pronto para o backend Apps Script.
 * Bloqueia criação se `jaExiste` for verdadeiro para nunca sobrescrever lista existente.
 */
export function montarPayloadCriarListaPilotoSed(
  previa: PreviaCriacaoListaPiloto,
  pastaListaPilotoId = ''
): PayloadCriarListaPilotoSed {
  if (previa.jaExiste) {
    throw new Error(
      `Já existe uma Lista Piloto cadastrada para "${previa.turmaExistente?.planilhaNome || previa.classe}". Utilize o fluxo de comparação e atualização para evitar sobrescrita.`
    );
  }
  if (!previa.linhas.length) {
    throw new Error('A turma selecionada no relatório SED não possui alunos para criar a Lista Piloto.');
  }
  return {
    pastaListaPilotoId: pastaListaPilotoId.trim() || undefined,
    nomePlanilha: previa.nomePlanilha,
    tituloTopo: previa.tituloTopo,
    turmaCodigo: previa.turmaCodigo,
    periodo: previa.periodo,
    sala: previa.sala,
    classe: previa.classe,
    horarios: previa.horarios,
    anoLetivo: previa.anoLetivo,
    professora: previa.professora,
    nrClasse: previa.nrClasse,
    alunos: previa.linhas.map((l) => ({
      nr: l.nr,
      nome: l.nome,
      situacao: l.situacao,
      dataMovimentacao: l.dataMovimentacao,
      dataNascimento: l.dataNascimento,
      ra: l.ra,
      rm: '',
      direitoImagem: '',
      observacoes: ''
    }))
  };
}
