import { callGasApi } from '../../services/gasApi';

/**
 * Camada de integração da Chamada Escolar usando a API unificada do Gestão Escolar (gasApi).
 */
export const chamadaApi = {
  // Bootstrap único (evita concorrência no Google Sheets)
  bootstrap: () => callGasApi<any>('CHAMADA_BOOTSTRAP', {}),

  // Configurações
  getConfig: () => callGasApi<any>('CHAMADA_GET_CONFIG', {}),
  saveConfig: (payload: Record<string, any>) => callGasApi<any>('CHAMADA_SAVE_CONFIG', payload),

  // Lista Piloto (Turmas e Alunos)
  syncPilot: (folderUrlOrId?: string) =>
    callGasApi<any>('CHAMADA_SYNC_PILOT', folderUrlOrId ? { folderUrl: folderUrlOrId } : {}),
  listClasses: ({ forceSync = false }: { forceSync?: boolean } = {}) =>
    callGasApi<any>('CHAMADA_LIST_CLASSES', { forceSync }),

  // Planilhas Mensais
  listMonths: () => callGasApi<any[]>('CHAMADA_LIST_MONTHS', {}),
  createMonth: (monthKey: string, options: Record<string, any> = {}) =>
    callGasApi<any>('CHAMADA_CREATE_MONTH', { monthKey, ...options }),
  syncMonthStudents: (monthKey: string) =>
    callGasApi<any>('CHAMADA_SYNC_MONTH_STUDENTS', { monthKey }),

  // Frequência / Chamada
  getAttendance: (monthKey: string, className: string) =>
    callGasApi<any>('CHAMADA_GET_ATTENDANCE', { monthKey, className }),
  getAllMonthAttendance: (monthKey: string) =>
    callGasApi<any>('CHAMADA_GET_ALL_MONTH_ATTENDANCE', { monthKey }),
  saveAttendance: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_SAVE_ATTENDANCE', payload),

  // Dias Sem Aula
  listNoClassDays: (filters: Record<string, any> = {}) =>
    callGasApi<any[]>('CHAMADA_LIST_NO_CLASS_DAYS', filters),
  setNoClassDay: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_SET_NO_CLASS_DAY', payload),
  removeNoClassDay: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_REMOVE_NO_CLASS_DAY', payload),

  // Atestados
  listCertificates: (filters: Record<string, any> = {}) =>
    callGasApi<any[]>('CHAMADA_LIST_CERTIFICATES', filters),
  addCertificate: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_ADD_CERTIFICATE', payload),
  deleteCertificate: (payload: Record<string, any>) =>
    callGasApi<any>('CHAMADA_DELETE_CERTIFICATE', payload)
};
