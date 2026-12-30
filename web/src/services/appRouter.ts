export type ModuleId =
  | 'bolsaFamilia'
  | 'declaracoes'
  | 'listaPiloto'
  | 'chamada'
  | 'configuracoes';

export type ScreenId =
  | 'painel'
  | 'diarios'
  | 'processamento'
  | 'conferencia'
  | 'declaracao'
  | 'declaracaoMatricula'
  | 'declaracaoTransferencia'
  | 'declaracaoConclusao'
  | 'declaracaoConvocacao'
  | 'listaPiloto'
  | 'chamada'
  | 'configuracoes';

export type SubTabListaPilotoRouteId =
  | 'conferencia'
  | 'procurarAluno'
  | 'turmas'
  | 'quadroEscolar'
  | 'config';

export type ChamadaSubTabRouteId =
  | 'turmas'
  | 'chamada'
  | 'mensal'
  | 'atestados'
  | 'meses'
  | 'config';

export interface AppRouteState {
  path: string;
  module: ModuleId;
  screen: ScreenId;
  listaPilotoSubTab?: SubTabListaPilotoRouteId;
  chamadaSubTab?: ChamadaSubTabRouteId;
}

export const STORAGE_KEY_ULTIMA_ROTA = 'SBF_ULTIMA_ROTA_V1';

export const ROTA_PADRAO_SISTEMA: AppRouteState = {
  path: '/bolsa-familia',
  module: 'bolsaFamilia',
  screen: 'painel'
};

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function limparPathname(pathname: string): string {
  const bruto = String(pathname || '')
    .split('?')[0]
    .split('#')[0]
    .trim();
  if (!bruto || bruto === '/' || bruto === '/index.html') return '/';
  const semBarraFinal = bruto.replace(/\/+$/, '');
  return semBarraFinal.startsWith('/') ? semBarraFinal.toLowerCase() : `/${semBarraFinal.toLowerCase()}`;
}

export function interpretarRota(pathname: string): AppRouteState | null {
  const norm = limparPathname(pathname);
  if (norm === '/') return null;

  // Bolsa Família
  if (norm === '/bolsa-familia' || norm === '/bolsa-familia/painel') {
    return { path: '/bolsa-familia', module: 'bolsaFamilia', screen: 'painel' };
  }
  if (norm === '/bolsa-familia/diarios') {
    return { path: '/bolsa-familia/diarios', module: 'bolsaFamilia', screen: 'diarios' };
  }
  if (norm === '/bolsa-familia/nova-conferencia' || norm === '/bolsa-familia/processamento') {
    return {
      path: '/bolsa-familia/nova-conferencia',
      module: 'bolsaFamilia',
      screen: 'processamento'
    };
  }
  if (norm === '/bolsa-familia/conferencia') {
    return { path: '/bolsa-familia/conferencia', module: 'bolsaFamilia', screen: 'conferencia' };
  }

  // Lista Piloto (abre em Turmas por padrão; Conferência SED é fluxo secundário)
  if (norm === '/lista-piloto' || norm === '/lista-piloto/turmas') {
    return {
      path: '/lista-piloto/turmas',
      module: 'listaPiloto',
      screen: 'listaPiloto',
      listaPilotoSubTab: 'turmas'
    };
  }
  if (norm === '/lista-piloto/conferencia-sed' || norm === '/lista-piloto/conferencia') {
    return {
      path: '/lista-piloto/conferencia-sed',
      module: 'listaPiloto',
      screen: 'listaPiloto',
      listaPilotoSubTab: 'conferencia'
    };
  }
  if (norm === '/lista-piloto/procurar-aluno') {
    return {
      path: '/lista-piloto/procurar-aluno',
      module: 'listaPiloto',
      screen: 'listaPiloto',
      listaPilotoSubTab: 'procurarAluno'
    };
  }
  if (norm === '/lista-piloto/quadro-escolar') {
    return {
      path: '/lista-piloto/quadro-escolar',
      module: 'listaPiloto',
      screen: 'listaPiloto',
      listaPilotoSubTab: 'quadroEscolar'
    };
  }
  if (norm === '/lista-piloto/configuracoes') {
    return {
      path: '/lista-piloto/configuracoes',
      module: 'listaPiloto',
      screen: 'listaPiloto',
      listaPilotoSubTab: 'config'
    };
  }

  // Chamada Escolar
  if (norm === '/chamada' || norm === '/chamada/turmas') {
    return {
      path: '/chamada',
      module: 'chamada',
      screen: 'chamada',
      chamadaSubTab: 'turmas'
    };
  }
  if (norm === '/chamada/dia') {
    return {
      path: '/chamada/dia',
      module: 'chamada',
      screen: 'chamada',
      chamadaSubTab: 'chamada'
    };
  }
  if (norm === '/chamada/grade-mensal' || norm === '/chamada/mensal') {
    return {
      path: '/chamada/grade-mensal',
      module: 'chamada',
      screen: 'chamada',
      chamadaSubTab: 'mensal'
    };
  }
  if (norm === '/chamada/atestados') {
    return {
      path: '/chamada/atestados',
      module: 'chamada',
      screen: 'chamada',
      chamadaSubTab: 'atestados'
    };
  }
  if (norm === '/chamada/meses' || norm === '/chamada/feriados') {
    return {
      path: '/chamada/meses',
      module: 'chamada',
      screen: 'chamada',
      chamadaSubTab: 'meses'
    };
  }

  // Declarações
  if (norm === '/declaracoes' || norm === '/declaracoes/matricula') {
    return {
      path: '/declaracoes/matricula',
      module: 'declaracoes',
      screen: 'declaracaoMatricula'
    };
  }
  if (norm === '/declaracoes/transferencia') {
    return {
      path: '/declaracoes/transferencia',
      module: 'declaracoes',
      screen: 'declaracaoTransferencia'
    };
  }
  if (norm === '/declaracoes/conclusao') {
    return {
      path: '/declaracoes/conclusao',
      module: 'declaracoes',
      screen: 'declaracaoConclusao'
    };
  }
  if (norm === '/declaracoes/convocacao') {
    return {
      path: '/declaracoes/convocacao',
      module: 'declaracoes',
      screen: 'declaracaoConvocacao'
    };
  }
  if (norm === '/declaracoes/faltas' || norm === '/declaracoes/cras') {
    return {
      path: '/declaracoes/faltas',
      module: 'declaracoes',
      screen: 'declaracao'
    };
  }

  // Configurações
  if (norm === '/configuracoes' || norm === '/config') {
    return {
      path: '/configuracoes',
      module: 'configuracoes',
      screen: 'configuracoes'
    };
  }

  return null;
}

export function montarRotaParaEstado(params: {
  screen: ScreenId;
  listaPilotoSubTab?: SubTabListaPilotoRouteId;
  chamadaSubTab?: ChamadaSubTabRouteId;
}): AppRouteState {
  const { screen, listaPilotoSubTab = 'turmas', chamadaSubTab = 'turmas' } = params;

  switch (screen) {
    case 'painel':
      return { path: '/bolsa-familia', module: 'bolsaFamilia', screen: 'painel' };
    case 'diarios':
      return { path: '/bolsa-familia/diarios', module: 'bolsaFamilia', screen: 'diarios' };
    case 'processamento':
      return {
        path: '/bolsa-familia/nova-conferencia',
        module: 'bolsaFamilia',
        screen: 'processamento'
      };
    case 'conferencia':
      return { path: '/bolsa-familia/conferencia', module: 'bolsaFamilia', screen: 'conferencia' };
    case 'declaracaoMatricula':
      return {
        path: '/declaracoes/matricula',
        module: 'declaracoes',
        screen: 'declaracaoMatricula'
      };
    case 'declaracaoTransferencia':
      return {
        path: '/declaracoes/transferencia',
        module: 'declaracoes',
        screen: 'declaracaoTransferencia'
      };
    case 'declaracaoConclusao':
      return {
        path: '/declaracoes/conclusao',
        module: 'declaracoes',
        screen: 'declaracaoConclusao'
      };
    case 'declaracaoConvocacao':
      return {
        path: '/declaracoes/convocacao',
        module: 'declaracoes',
        screen: 'declaracaoConvocacao'
      };
    case 'declaracao':
      return { path: '/declaracoes/faltas', module: 'declaracoes', screen: 'declaracao' };
    case 'configuracoes':
      return { path: '/configuracoes', module: 'configuracoes', screen: 'configuracoes' };
    case 'listaPiloto': {
      const sub = listaPilotoSubTab || 'turmas';
      const pathMap: Record<SubTabListaPilotoRouteId, string> = {
        turmas: '/lista-piloto/turmas',
        conferencia: '/lista-piloto/conferencia-sed',
        procurarAluno: '/lista-piloto/procurar-aluno',
        quadroEscolar: '/lista-piloto/quadro-escolar',
        config: '/lista-piloto/configuracoes'
      };
      return {
        path: pathMap[sub] || '/lista-piloto/turmas',
        module: 'listaPiloto',
        screen: 'listaPiloto',
        listaPilotoSubTab: sub
      };
    }
    case 'chamada': {
      const sub = chamadaSubTab || 'turmas';
      const pathMap: Record<ChamadaSubTabRouteId, string> = {
        turmas: '/chamada',
        chamada: '/chamada/dia',
        mensal: '/chamada/grade-mensal',
        atestados: '/chamada/atestados',
        meses: '/chamada/meses',
        config: '/configuracoes'
      };
      if (sub === 'config') {
        return { path: '/configuracoes', module: 'configuracoes', screen: 'configuracoes' };
      }
      return {
        path: pathMap[sub] || '/chamada',
        module: 'chamada',
        screen: 'chamada',
        chamadaSubTab: sub
      };
    }
    default:
      return ROTA_PADRAO_SISTEMA;
  }
}

export function obterRotaPadraoDoModulo(mod: ModuleId): AppRouteState {
  switch (mod) {
    case 'bolsaFamilia':
      return { path: '/bolsa-familia', module: 'bolsaFamilia', screen: 'painel' };
    case 'listaPiloto':
      return {
        path: '/lista-piloto/turmas',
        module: 'listaPiloto',
        screen: 'listaPiloto',
        listaPilotoSubTab: 'turmas'
      };
    case 'chamada':
      return {
        path: '/chamada',
        module: 'chamada',
        screen: 'chamada',
        chamadaSubTab: 'turmas'
      };
    case 'declaracoes':
      return {
        path: '/declaracoes/matricula',
        module: 'declaracoes',
        screen: 'declaracaoMatricula'
      };
    case 'configuracoes':
      return {
        path: '/configuracoes',
        module: 'configuracoes',
        screen: 'configuracoes'
      };
  }
}

export function salvarUltimaRota(path: string, storage?: StorageLike | null): void {
  const rotaValida = interpretarRota(path);
  if (!rotaValida) return;
  // Evita memorizar tela interna de chamada do dia sem turma selecionada; memoriza a raiz da Chamada
  const pathPersistir = rotaValida.path === '/chamada/dia' ? '/chamada' : rotaValida.path;
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    target?.setItem(STORAGE_KEY_ULTIMA_ROTA, pathPersistir);
  } catch {
    // Ignora storage bloqueado
  }
}

export function carregarUltimaRota(storage?: StorageLike | null): string {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return target?.getItem(STORAGE_KEY_ULTIMA_ROTA) || '';
  } catch {
    return '';
  }
}

/**
 * Resolve a rota inicial ao abrir o sistema:
 * 1. Se o usuário abriu uma URL específica (favorito/atalho/reload), respeita diretamente;
 * 2. Se abriu a raiz "/", lembra o último módulo/página usado;
 * 3. Caso contrário, abre na rota padrão do sistema.
 */
export function resolverRotaInicial(
  pathname: string,
  ultimaRotaSalva?: string
): AppRouteState {
  const direta = interpretarRota(pathname);
  if (direta) {
    // Ao recarregar diretamente em /chamada/dia sem turma em memória, abre em /chamada
    if (direta.path === '/chamada/dia') {
      return {
        path: '/chamada',
        module: 'chamada',
        screen: 'chamada',
        chamadaSubTab: 'turmas'
      };
    }
    return direta;
  }

  if (ultimaRotaSalva) {
    const salva = interpretarRota(ultimaRotaSalva);
    if (salva) {
      return salva.path === '/chamada/dia'
        ? { path: '/chamada', module: 'chamada', screen: 'chamada', chamadaSubTab: 'turmas' }
        : salva;
    }
  }

  return ROTA_PADRAO_SISTEMA;
}

/**
 * Indica se o módulo aberto precisa carregar os dados completos do Bolsa Família.
 * Abrir direto na Chamada ou Lista Piloto NÃO deve carregar nem processar o Bolsa Família antes.
 */
export function moduloRequerBootstrapBolsa(module: ModuleId, screen?: ScreenId): boolean {
  if (module === 'bolsaFamilia' || module === 'configuracoes') return true;
  if (module === 'declaracoes' && screen === 'declaracao') return true;
  return false;
}

/**
 * Indica se o módulo aberto precisa escanear as Listas Piloto no carregamento inicial.
 */
export function moduloRequerListasPiloto(module: ModuleId): boolean {
  return module === 'listaPiloto' || module === 'declaracoes';
}
