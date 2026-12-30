import React from 'react';
import { ToastProvider } from './context/ToastContext';
import {
  ChamadaHeaderState,
  ChamadaProvider,
  ChamadaSubTabId,
  useApp
} from './context/ChamadaContext';
import { ToastContainer } from './components/ToastContainer';
import { ClassesPage } from './pages/ClassesPage';
import { AttendancePage } from './pages/AttendancePage';
import { MonthlyGridPage } from './pages/MonthlyGridPage';
import { CertificatesPage } from './pages/CertificatesPage';
import { MonthsPage } from './pages/MonthsPage';
import { SettingsPage } from './pages/SettingsPage';

export type { ChamadaHeaderState, ChamadaSubTabId };

function ChamadaActiveContent() {
  const { activeSubTab, selectedClassName } = useApp();

  return (
    <div className="chamada-print-root">
      {activeSubTab === 'turmas' && <ClassesPage />}
      {activeSubTab === 'chamada' &&
        (selectedClassName ? <AttendancePage /> : <ClassesPage />)}
      {activeSubTab === 'mensal' && <MonthlyGridPage />}
      {activeSubTab === 'atestados' && <CertificatesPage />}
      {activeSubTab === 'meses' && <MonthsPage />}
      {activeSubTab === 'config' && <SettingsPage />}
    </div>
  );
}

export function ChamadaModuleView({
  activeSubTab,
  onChangeSubTab,
  onHeaderStateChange,
  escolaNome,
  anoReferencia
}: {
  activeSubTab: ChamadaSubTabId;
  onChangeSubTab: (tab: ChamadaSubTabId) => void;
  onHeaderStateChange?: (state: ChamadaHeaderState) => void;
  escolaNome?: string;
  anoReferencia?: number;
}) {
  return (
    <ToastProvider>
      <ChamadaProvider
        activeSubTab={activeSubTab}
        onChangeSubTab={onChangeSubTab}
        onHeaderStateChange={onHeaderStateChange}
        escolaNome={escolaNome}
        anoReferencia={anoReferencia}
      >
        <ToastContainer />
        <ChamadaActiveContent />
      </ChamadaProvider>
    </ToastProvider>
  );
}
