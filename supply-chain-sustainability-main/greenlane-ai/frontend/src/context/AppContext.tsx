/**
 * GreenLane AI — Application Context
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  api,
  KPISummary,
  ScenarioResult,
  DisruptionResponse,
  UploadCSVResponse,
} from '../api/client';

interface AppContextType {
  dataset: string;
  setDataset: (dataset: string) => void;
  hasUploadedDataset: boolean;
  uploadedMeta: UploadCSVResponse | null;
  setUploadedDataset: (meta: UploadCSVResponse) => void;
  resetToDemo: () => void;
  currency: string;
  setCurrency: (currency: string) => void;
  carbonPrice: number;
  setCarbonPrice: (price: number) => void;
  kpis: KPISummary | null;
  loadingKPIs: boolean;
  refreshKPIs: () => void;
  isCopilotOpen: boolean;
  setIsCopilotOpen: (open: boolean) => void;
  isUploadModalOpen: boolean;
  setIsUploadModalOpen: (open: boolean) => void;
  savedScenarioForReport: ScenarioResult | null;
  setSavedScenarioForReport: (scenario: ScenarioResult | null) => void;
  savedDisruptionForReport: DisruptionResponse | null;
  setSavedDisruptionForReport: (disruption: DisruptionResponse | null) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dataset, setDatasetState] = useState<string>(() => localStorage.getItem('greenlane_dataset') || 'demo');
  const [uploadedMeta, setUploadedMeta] = useState<UploadCSVResponse | null>(() => {
    try {
      const raw = localStorage.getItem('greenlane_uploaded_meta');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [hasUploadedDataset, setHasUploadedDataset] = useState<boolean>(
    () => Boolean(localStorage.getItem('greenlane_uploaded_meta')) || localStorage.getItem('greenlane_dataset') === 'uploaded'
  );
  const [currency, setCurrencyState] = useState<string>(() => localStorage.getItem('greenlane_currency') || 'EUR');
  const [carbonPrice, setCarbonPrice] = useState<number>(50.0);
  const [kpis, setKPIs] = useState<KPISummary | null>(null);
  const [loadingKPIs, setLoadingKPIs] = useState<boolean>(true);
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [savedScenarioForReport, setSavedScenarioForReport] = useState<ScenarioResult | null>(null);
  const [savedDisruptionForReport, setSavedDisruptionForReport] = useState<DisruptionResponse | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const setDataset = (newDataset: string) => {
    setDatasetState(newDataset);
    localStorage.setItem('greenlane_dataset', newDataset);
    const label =
      newDataset === 'demo'
        ? 'VastraGlobal Exports (Demo)'
        : newDataset === 'uploaded'
          ? 'Uploaded Custom CSV'
          : 'Paris Logistics (Original CSV)';
    showToast(`Switched active dataset to ${label}`);
  };

  const setUploadedDataset = (meta: UploadCSVResponse) => {
    setUploadedMeta(meta);
    setHasUploadedDataset(true);
    localStorage.setItem('greenlane_uploaded_meta', JSON.stringify(meta));
    setDatasetState('uploaded');
    localStorage.setItem('greenlane_dataset', 'uploaded');
    showToast(`Ingested ${meta.shipments_ingested} shipments from ${meta.filename} (${meta.total_co2e_tonnes} t CO₂e)`);
  };

  const resetToDemo = () => {
    setDatasetState('demo');
    localStorage.setItem('greenlane_dataset', 'demo');
    showToast('Reset active dataset to VastraGlobal Exports (Demo)');
  };

  const setCurrency = (newCurrency: string) => {
    setCurrencyState(newCurrency);
    localStorage.setItem('greenlane_currency', newCurrency);
    const symbols: Record<string, string> = { EUR: '€ EUR', INR: '₹ INR', USD: '$ USD', GBP: '£ GBP' };
    showToast(`Reporting currency set to ${symbols[newCurrency] || newCurrency}`);
  };

  const refreshKPIs = () => {
    setLoadingKPIs(true);
    api.getKPIs(dataset)
      .then(data => {
        // If stored dataset was 'uploaded' across a fresh DB restart with 0 rows, gracefully fall back to 'demo'
        if (dataset === 'uploaded' && data.total_shipments === 0) {
          setDatasetState('demo');
          localStorage.setItem('greenlane_dataset', 'demo');
          setHasUploadedDataset(false);
          localStorage.removeItem('greenlane_uploaded_meta');
          return;
        }
        setKPIs(data);
        setLoadingKPIs(false);
      })
      .catch(err => {
        console.error('Failed to load KPIs:', err);
        setLoadingKPIs(false);
      });
  };

  useEffect(() => {
    refreshKPIs();
  }, [dataset]);

  return (
    <AppContext.Provider
      value={{
        dataset,
        setDataset,
        hasUploadedDataset,
        uploadedMeta,
        setUploadedDataset,
        resetToDemo,
        currency,
        setCurrency,
        carbonPrice,
        setCarbonPrice,
        kpis,
        loadingKPIs,
        refreshKPIs,
        isCopilotOpen,
        setIsCopilotOpen,
        isUploadModalOpen,
        setIsUploadModalOpen,
        savedScenarioForReport,
        setSavedScenarioForReport,
        savedDisruptionForReport,
        setSavedDisruptionForReport,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
