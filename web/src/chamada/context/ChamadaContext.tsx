import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { chamadaApi } from '../services/chamadaApi';
import { useToast } from './ToastContext';
import { isAeeClass } from '../utils/dateUtils';

export type ChamadaSubTabId = 'turmas' | 'chamada' | 'mensal' | 'atestados' | 'meses' | 'config';

export interface ChamadaHeaderState {
  totalTurmas: number;
  syncingPilot: boolean;
  lastSyncedAt: string;
  onSyncPilot: () => void;
}

const STORAGE_KEY = 'chamada_escolar_cache_v1';

const ChamadaContext = createContext<any>(null);

function loadLocalSnapshot() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveLocalSnapshot(data: any) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignora limite de storage
  }
}

export function ChamadaProvider({
  activeSubTab,
  onChangeSubTab,
  onHeaderStateChange,
  children
}: {
  activeSubTab: ChamadaSubTabId;
  onChangeSubTab: (tab: ChamadaSubTabId) => void;
  onHeaderStateChange?: (state: ChamadaHeaderState) => void;
  children: React.ReactNode;
}) {
  const { toast } = useToast();
  const cached = loadLocalSnapshot();

  const [config, setConfig] = useState<any>(cached?.config || null);
  const [months, setMonths] = useState<any[]>(cached?.months || []);
  const [classes, setClasses] = useState<any[]>(() =>
    (cached?.classes || []).filter((c: any) => !isAeeClass(c.name))
  );
  const [noClassDays, setNoClassDays] = useState<any[]>(cached?.noClassDays || []);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(cached?.lastSyncedAt || '');

  const [initialLoading, setInitialLoading] = useState<boolean>(!cached?.classes?.length);
  const [bootstrapping, setBootstrapping] = useState<boolean>(true);
  const [syncingPilot, setSyncingPilot] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string>('');

  // Navegação interna da Chamada (substitui react-router-dom)
  const [selectedClassName, setSelectedClassName] = useState<string>('');
  const [gridMonthParam, setGridMonthParam] = useState<string>('');
  const [gridClassParam, setGridClassParam] = useState<string>('');

  const hasBootstrapped = useRef(false);

  const openClassAttendance = useCallback(
    (className: string) => {
      setSelectedClassName(className);
      onChangeSubTab('chamada');
    },
    [onChangeSubTab]
  );

  const openMonthlyGrid = useCallback(
    (monthKey?: string, className?: string) => {
      if (monthKey !== undefined) setGridMonthParam(monthKey);
      if (className !== undefined) setGridClassParam(className);
      onChangeSubTab('mensal');
    },
    [onChangeSubTab]
  );

  const goBackToClasses = useCallback(() => {
    onChangeSubTab('turmas');
  }, [onChangeSubTab]);

  const persistSnapshot = useCallback((next: any) => {
    saveLocalSnapshot({
      config: next.config ?? null,
      months: next.months ?? [],
      classes: next.classes ?? [],
      noClassDays: next.noClassDays ?? [],
      lastSyncedAt: next.lastSyncedAt ?? ''
    });
  }, []);

  const syncPilotNow = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      setSyncingPilot(true);
      setSyncError('');
      try {
        const pilotData = await chamadaApi.syncPilot();
        const nextClasses = (pilotData?.classes || []).filter((c: any) => !isAeeClass(c.name));
        const syncedAt = pilotData?.syncedAt || new Date().toISOString();

        setClasses(nextClasses);
        setLastSyncedAt(syncedAt);

        setConfig((prev: any) => {
          const updated = prev ? { ...prev, lastSyncAt: syncedAt } : prev;
          saveLocalSnapshot({
            config: updated,
            months: loadLocalSnapshot()?.months || [],
            classes: nextClasses,
            noClassDays: loadLocalSnapshot()?.noClassDays || [],
            lastSyncedAt: syncedAt
          });
          return updated;
        });

        if (!silent) {
          toast.success(
            `Lista Piloto sincronizada (${nextClasses.length} ${nextClasses.length === 1 ? 'turma' : 'turmas'}).`
          );
        }
        return pilotData;
      } catch (err: any) {
        setSyncError(err?.message || 'Erro ao sincronizar.');
        if (!silent) {
          toast.error(err?.message || 'Erro ao sincronizar a Lista Piloto.');
        }
        return null;
      } finally {
        setSyncingPilot(false);
      }
    },
    [toast]
  );

  const refreshMonths = useCallback(async () => {
    const list = await chamadaApi.listMonths();
    setMonths(list || []);
    const snap = loadLocalSnapshot() || {};
    saveLocalSnapshot({ ...snap, months: list || [] });
    return list || [];
  }, []);

  const refreshNoClassDays = useCallback(async () => {
    const list = await chamadaApi.listNoClassDays();
    setNoClassDays(list || []);
    const snap = loadLocalSnapshot() || {};
    saveLocalSnapshot({ ...snap, noClassDays: list || [] });
    return list || [];
  }, []);

  const refreshConfig = useCallback(async () => {
    const cfg = await chamadaApi.getConfig();
    setConfig(cfg);
    const snap = loadLocalSnapshot() || {};
    saveLocalSnapshot({ ...snap, config: cfg });
    return cfg;
  }, []);

  useEffect(() => {
    onHeaderStateChange?.({
      totalTurmas: classes.length,
      syncingPilot,
      lastSyncedAt,
      onSyncPilot: () => syncPilotNow({ silent: false })
    });
  }, [classes.length, syncingPilot, lastSyncedAt, syncPilotNow, onHeaderStateChange]);

  useEffect(() => {
    if (hasBootstrapped.current) return;
    hasBootstrapped.current = true;

    let cancelled = false;

    async function bootstrap() {
      setSyncError('');
      try {
        // 1 única requisição HTTP no Apps Script (evita "Muitos pedidos simultâneos: Planilhas")
        const boot = await chamadaApi.bootstrap();

        if (cancelled) return;

        const cfg = boot?.config || null;
        const monthsList = boot?.months || [];
        const loadedClasses = (boot?.classes || []).filter((c: any) => !isAeeClass(c.name));
        const noClassList = boot?.noClassDays || [];
        const syncedAt = boot?.syncedAt || cfg?.lastSyncAt || '';

        setConfig(cfg);
        setMonths(monthsList);
        setClasses(loadedClasses);
        setNoClassDays(noClassList);
        setLastSyncedAt(syncedAt);
        setInitialLoading(false);
        setBootstrapping(false);

        persistSnapshot({
          config: cfg,
          months: monthsList,
          classes: loadedClasses,
          noClassDays: noClassList,
          lastSyncedAt: syncedAt
        });

        // Sincroniza automaticamente apenas se ainda não houver turmas no cache do banco
        if (loadedClasses.length === 0 && cfg?.pilotFolderId) {
          await syncPilotNow({ silent: true });
        }
      } catch (err: any) {
        if (cancelled) return;
        setInitialLoading(false);
        setBootstrapping(false);
        setSyncError(err?.message || 'Erro ao carregar dados iniciais da Chamada.');
        toast.error(err?.message || 'Erro ao carregar dados iniciais da Chamada.');
      }
    }

    bootstrap();

    return () => {
      cancelled = true;
    };
  }, [persistSnapshot, syncPilotNow, toast]);

  return (
    <ChamadaContext.Provider
      value={{
        config,
        months,
        classes,
        noClassDays,
        lastSyncedAt,
        initialLoading,
        bootstrapping,
        syncingPilot,
        syncError,
        syncPilotNow,
        refreshMonths,
        refreshNoClassDays,
        refreshConfig,
        activeSubTab,
        onChangeSubTab,
        selectedClassName,
        setSelectedClassName,
        gridMonthParam,
        setGridMonthParam,
        gridClassParam,
        setGridClassParam,
        openClassAttendance,
        openMonthlyGrid,
        goBackToClasses
      }}
    >
      {children}
    </ChamadaContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(ChamadaContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de ChamadaProvider.');
  return ctx;
}
