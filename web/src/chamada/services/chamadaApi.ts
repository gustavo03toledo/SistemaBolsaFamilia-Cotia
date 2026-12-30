import { callGasApi } from '../../services/gasApi';

/**
 * Camada de integração da Chamada Escolar usando a API unificada do Gestão Escolar (gasApi).
 */
export const chamadaApi = {
  // Bootstrap único (evita concorrência no Google Sheets) com timeout explícito
  bootstrap: () => callGasApi<any>('CHAMADA_BOOTSTRAP', {}, { timeoutMs: 25000 }),

  // Configurações
  getConfig: () => callGasApi<any>('CHAMADA_GET_CONFIG', {}, { timeoutMs: 20000 }),
  saveConfig: (payload: Record<string, any>) => callGasApi<any>('CHAMADA_SAVE_CONFIG', payload),

  // Lista Piloto (Turmas e Alunos)
  syncPilot: (folderUrlOrId?: string) =>
    callGasApi<any>('CHAMADA_SYNC_PILOT', folderUrlOrId ? { folderUrl: folderUrlOrId } : {}, {
      timeoutMs: 45000
    }),
  listClasses: ({ forceSync = false }: { forceSync?: boolean } = {}) =>
    callGasApi<any>('CHAMADA_LIST_CLASSES', { forceSync }, { timeoutMs: 25000 }),

  // Planilhas Mensais
  listMonths: () => callGasApi<any[]>('CHAMADA_LIST_MONTHS', {}, { timeoutMs: 20000 }),
  createMonth: (monthKey: string, options: Record<string, any> = {}) =>
    callGasApi<any>('CHAMADA_CREATE_MONTH', { monthKey, ...options }, { timeoutMs: 60000 }),
  syncMonthStudents: (monthKey: string) =>
    callGasApi<any>('CHAMADA_SYNC_MONTH_STUDENTS', { monthKey }, { timeoutMs: 45000 }),

  // Frequência / Chamada
  getAttendance: (monthKey: string, className: string) =>
    callGasApi<any>('CHAMADA_GET_ATTENDANCE', { monthKey, className }, { timeoutMs: 25000 }),
  getAllMonthAttendance: (monthKey: string) =>
    callGasApi<any>('CHAMADA_GET_ALL_MONTH_ATTENDANCE', { monthKey }, { timeoutMs: 25000 }),
  saveAttendance: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_SAVE_ATTENDANCE', payload, { timeoutMs: 30000 }),

  // Dias Sem Aula
  listNoClassDays: (filters: Record<string, any> = {}) =>
    callGasApi<any[]>('CHAMADA_LIST_NO_CLASS_DAYS', filters, { timeoutMs: 20000 }),
  setNoClassDay: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_SET_NO_CLASS_DAY', payload),
  removeNoClassDay: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_REMOVE_NO_CLASS_DAY', payload),

  // Atestados
  listCertificates: (filters: Record<string, any> = {}) =>
    callGasApi<any[]>('CHAMADA_LIST_CERTIFICATES', filters, { timeoutMs: 25000 }),
  addCertificate: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_ADD_CERTIFICATE', payload),
  deleteCertificate: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_DELETE_CERTIFICATE', payload)
};
