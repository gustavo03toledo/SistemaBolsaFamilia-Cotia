import {
  detectarPeriodoListaPiloto,
  obterHorarioPadraoPeriodo
} from './listaPilotoBuilder.ts';
import type { PeriodoListaPiloto } from './listaPilotoBuilder.ts';
import type { TurmaListaPilotoDrive } from '../types/sbf.ts';

const STORAGE_KEY_METADADOS_TURMAS_PILOTO = 'SBF_LISTA_PILOTO_METADADOS_TURMAS_V1';

export interface MetadadosTurmaListaPiloto {
  nrClasse: string;
  sala: string;
  professora: string;
  periodo: PeriodoListaPiloto;
  horarios: string;
  anoLetivo: string;
}

/**
 * Sanitiza estritamente SALA e NR CLASSE para que nunca se misturem:
 * - SALA é apenas o identificador curto da sala física (ex.: "04", "12", "AEE"), nunca um código SED de 6+ dígitos.
 * - NR CLASSE é campo próprio (ex.: "292116187").
 */
export function sanitizarSalaENrClasse(
  salaBruta: string,
  nrClasseBruto: string
): { sala: string; nrClasse: string } {
  let nrClasse = String(nrClasseBruto || '')
    .replace(/^NR\.?\s*CLASSE\s*[:\-]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  let sala = String(salaBruta || '')
    .replace(/^SALA\s*[:\-]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Se alguém ou uma planilha antiga trouxe "NR CLASSE ..." colado no campo SALA, separa com segurança
  const mNrEmSala = sala.match(/\bNR\.?\s*CLASSE\s*[:\-]?\s*([0-9A-Za-z.\-/]+)/i);
  if (mNrEmSala && mNrEmSala[1]) {
    if (!nrClasse) nrClasse = mNrEmSala[1].trim();
    sala = sala.replace(mNrEmSala[0], '').trim();
  }

  // Um número longo (6+ dígitos) jamais é número de sala física — pertence a NR CLASSE ou veio grudado por engano
  const mCodigoLongoEmSala = sala.match(/\b(\d{6,})\b/);
  if (mCodigoLongoEmSala && mCodigoLongoEmSala[1]) {
    if (!nrClasse) nrClasse = mCodigoLongoEmSala[1].trim();
    sala = sala
      .replace(mCodigoLongoEmSala[0], '')
      .replace(/^[\s\-–|/:]+|[\s\-–|/:]+$/g, '')
      .trim();
  }

  // Se restar lixo como "CLASSE", "HORARIOS" ou "ANO", limpar
  if (/^(CLASSE|HORARIOS?|ANO|PROFESSORA?|NR)$/i.test(sala)) {
    sala = '';
  }

  return { sala, nrClasse };
}

export function sanitizarMetadadosTurma(
  parcial: Partial<MetadadosTurmaListaPiloto>,
  contextoTurma = ''
): MetadadosTurmaListaPiloto {
  const periodo: PeriodoListaPiloto =
    parcial.periodo === 'TARDE' || parcial.periodo === 'MANHA'
      ? parcial.periodo
      : detectarPeriodoListaPiloto(contextoTurma, parcial.horarios || '');

  const { sala, nrClasse } = sanitizarSalaENrClasse(
    parcial.sala || '',
    parcial.nrClasse || ''
  );

  const horarios =
    String(parcial.horarios || '').trim() || obterHorarioPadraoPeriodo(periodo);
  const professora = String(parcial.professora || '')
    .replace(/^PROFESSORA?\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const anoLetivo =
    String(parcial.anoLetivo || '')
      .replace(/\D+/g, '')
      .slice(0, 4) || String(new Date().getFullYear());

  return {
    nrClasse,
    sala,
    professora,
    periodo,
    horarios,
    anoLetivo
  };
}

export function gerarChaveMetadadosTurma(turma: {
  planilhaId?: string;
  idUnico?: string;
  turmaCodigo?: string;
}): string {
  return (
    String(turma.planilhaId || '').trim() ||
    String(turma.idUnico || '').trim() ||
    String(turma.turmaCodigo || '').trim()
  );
}

export function carregarMapaMetadadosTurmasLocal(): Record<string, MetadadosTurmaListaPiloto> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY_METADADOS_TURMAS_PILOTO);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function salvarMetadadosTurmaLocal(
  chave: string,
  meta: MetadadosTurmaListaPiloto
): Record<string, MetadadosTurmaListaPiloto> {
  const mapa = carregarMapaMetadadosTurmasLocal();
  if (chave) {
    mapa[chave] = meta;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_METADADOS_TURMAS_PILOTO, JSON.stringify(mapa));
      }
    } catch {}
  }
  return mapa;
}

export function obterMetadadosEfetivosTurma(
  turma: TurmaListaPilotoDrive,
  mapaLocal: Record<string, MetadadosTurmaListaPiloto> = {},
  extras?: { nrClasseFallback?: string; anoLetivoFallback?: string }
): MetadadosTurmaListaPiloto {
  const chave = gerarChaveMetadadosTurma(turma);
  const salvo = (chave && mapaLocal[chave]) || (turma.turmaCodigo && mapaLocal[turma.turmaCodigo]) || null;
  const contexto = `${turma.planilhaNome || ''} ${turma.turmaExibicao || ''}`;

  const limpoTurma = sanitizarSalaENrClasse(
    turma.sala || '',
    turma.nrClasse || extras?.nrClasseFallback || ''
  );

  if (salvo) {
    return sanitizarMetadadosTurma(
      {
        nrClasse: salvo.nrClasse || limpoTurma.nrClasse,
        sala: salvo.sala !== undefined ? salvo.sala : limpoTurma.sala,
        professora: salvo.professora !== undefined ? salvo.professora : turma.professora || '',
        periodo: salvo.periodo,
        horarios: salvo.horarios || turma.horarios || '',
        anoLetivo: salvo.anoLetivo || turma.anoLetivo || extras?.anoLetivoFallback || ''
      },
      contexto
    );
  }

  const periodoDetectado = detectarPeriodoListaPiloto(contexto, turma.horarios || '');
  return sanitizarMetadadosTurma(
    {
      nrClasse: limpoTurma.nrClasse,
      sala: limpoTurma.sala,
      professora: turma.professora || '',
      periodo: periodoDetectado,
      horarios: turma.horarios || obterHorarioPadraoPeriodo(periodoDetectado),
      anoLetivo: turma.anoLetivo || extras?.anoLetivoFallback || ''
    },
    contexto
  );
}

export function aplicarMetadadosNaTurma(
  turma: TurmaListaPilotoDrive,
  meta: MetadadosTurmaListaPiloto
): TurmaListaPilotoDrive {
  const limpo = sanitizarMetadadosTurma(
    meta,
    `${turma.planilhaNome || ''} ${turma.turmaExibicao || ''}`
  );
  return {
    ...turma,
    sala: limpo.sala,
    nrClasse: limpo.nrClasse,
    professora: limpo.professora,
    horarios: limpo.horarios,
    anoLetivo: limpo.anoLetivo
  };
}
