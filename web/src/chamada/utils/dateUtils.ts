/**
 * Utilitários de datas, dias úteis, bloqueio por movimentação e prévia de atestados.
 */

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

export const WEEKDAY_FULL_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado'
];

export const WEEKDAY_SHORT_PT = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseIsoDate(iso: any) {
  if (!iso || typeof iso !== 'string') return null;
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, iso: `${year}-${pad2(month)}-${pad2(day)}` };
}

export function getDayOfWeek(iso: string): number {
  const p = parseIsoDate(iso);
  if (!p) return -1;
  return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
}

export function isWeekend(iso: string): boolean {
  const dow = getDayOfWeek(iso);
  return dow === 0 || dow === 6;
}

export function addCalendarDays(iso: string, offset: number): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + offset));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function getNearestBusinessDay(iso = getTodayIso()): string {
  const dow = getDayOfWeek(iso);
  if (dow === 6) return addCalendarDays(iso, -1);
  if (dow === 0) return addCalendarDays(iso, -2);
  return iso;
}

export function stepBusinessDay(iso: string, direction: number): string {
  let cursor = addCalendarDays(iso, direction >= 0 ? 1 : -1);
  let safety = 0;
  while (isWeekend(cursor) && safety < 7) {
    cursor = addCalendarDays(cursor, direction >= 0 ? 1 : -1);
    safety++;
  }
  return cursor;
}

export function getMonthKeyFromDate(iso: string): string {
  const p = parseIsoDate(iso);
  if (!p) return '';
  return `${p.year}-${pad2(p.month)}`;
}

export function formatDateBr(iso: string): string {
  const p = parseIsoDate(iso);
  if (!p) return '';
  return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
}

export function formatDayMonth(iso: string): string {
  const p = parseIsoDate(iso);
  if (!p) return '';
  return `${pad2(p.day)}/${pad2(p.month)}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (!monthKey || typeof monthKey !== 'string') return '';
  const m = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const idx = Number(m[2]) - 1;
  return `${MONTH_NAMES_PT[idx] || m[2]} ${m[1]}`;
}

export function formatFullDateLabel(iso: string): string {
  const dow = getDayOfWeek(iso);
  if (dow === -1) return iso || '';
  return `${WEEKDAY_FULL_PT[dow]}, ${formatDateBr(iso)}`;
}

export function normalizeText(text: any): string {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function stripAccents(text: any): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

export function extractClassPeriod(className: string): string {
  const norm = stripAccents(className);
  if (/\b(MANHA|MATUTINO)\b/.test(norm)) return 'Manhã';
  if (/\b(TARDE|VESPERTINO)\b/.test(norm)) return 'Tarde';
  if (/\b(NOITE|NOTURNO)\b/.test(norm)) return 'Noite';
  if (/\bINTEGRAL\b/.test(norm)) return 'Integral';
  return 'Outros';
}

export const PERIOD_ORDER = ['Manhã', 'Tarde', 'Noite', 'Integral', 'Outros'];

export function isAeeClass(className: string): boolean {
  if (!className) return false;
  return /\bAEE\b/i.test(stripAccents(className));
}

export function getStudentKey(student: any): string {
  if (!student) return '';
  return `${Number(student.number) || 0}::${normalizeText(student.name)}`;
}

export function isStudentBlockedOnDate(student: any, dateIso: string): boolean {
  if (!student) return false;
  const movCode = student.movCode ? String(student.movCode).trim() : '';
  if (!movCode) return false;

  const movDate = student.movDate ? String(student.movDate).trim() : '';
  if (!movDate) return true;

  return String(dateIso) >= movDate;
}

function normalizeClassKeyForMatch(text: any): string {
  return stripAccents(text)
    .replace(/[º°ª]/g, ' ')
    .replace(/[-–—_/\\|().,]+/g, ' ')
    .replace(/\bMATUTINO\b/g, 'MANHA')
    .replace(/\bVESPERTINO\b/g, 'TARDE')
    .replace(/\bNOTURNO\b/g, 'NOITE')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findNoClassForDate(noClassDays: any[], dateIso: string, className: string): any {
  if (!Array.isArray(noClassDays) || !dateIso) return null;
  const targetClass = normalizeClassKeyForMatch(className);
  const targetPeriod = stripAccents(extractClassPeriod(className));
  let periodMatch: any = null;
  let generalMatch: any = null;

  for (const item of noClassDays) {
    if (item.date !== dateIso) continue;
    if (item.scope === 'TURMA' && normalizeClassKeyForMatch(item.className) === targetClass) {
      return item;
    }
    if (
      item.scope === 'PERIODO' &&
      stripAccents(item.period || item.className || '') === targetPeriod
    ) {
      periodMatch = item;
    }
    if (item.scope === 'GERAL') {
      generalMatch = item;
    }
  }
  return periodMatch || generalMatch;
}

export function formatNoClassScopeLabel(item: any): string {
  if (!item) return '';
  if (item.scope === 'GERAL') return 'Escola toda';
  if (item.scope === 'PERIODO') return `Período: ${item.period || item.className}`;
  return item.className || 'Turma';
}

export function previewCertificatePeriod({
  startDate,
  daysCount,
  student,
  className,
  noClassDays = []
}: {
  startDate: string;
  daysCount: number | string;
  student?: any;
  className: string;
  noClassDays?: any[];
}) {
  const count = Number(daysCount);
  if (!parseIsoDate(startDate) || !Number.isInteger(count) || count < 1 || count > 180) {
    return { applied: [] as any[], skipped: [] as any[] };
  }

  const applied: any[] = [];
  const skipped: any[] = [];

  for (let i = 0; i < count; i++) {
    const iso = addCalendarDays(startDate, i);
    const dow = getDayOfWeek(iso);
    const weekday = WEEKDAY_SHORT_PT[dow] || '';

    if (dow === 0 || dow === 6) {
      skipped.push({
        date: iso,
        label: formatDayMonth(iso),
        weekday,
        reason: dow === 6 ? 'Sábado' : 'Domingo'
      });
      continue;
    }

    const noClass = findNoClassForDate(noClassDays, iso, className);
    if (noClass) {
      skipped.push({
        date: iso,
        label: formatDayMonth(iso),
        weekday,
        reason: `Sem aula (${noClass.reason})`
      });
      continue;
    }

    if (student && isStudentBlockedOnDate(student, iso)) {
      skipped.push({
        date: iso,
        label: formatDayMonth(iso),
        weekday,
        reason: `Movimentado (${student.movLabel || student.movCode})`
      });
      continue;
    }

    applied.push({
      date: iso,
      label: formatDayMonth(iso),
      weekday
    });
  }

  return { applied, skipped };
}
