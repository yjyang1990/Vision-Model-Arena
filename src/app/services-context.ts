import { createContext, useContext } from 'react';

import type { ModelConfig } from '@/core/model-config';
import type { ProviderAdapterRegistry } from '@/infrastructure/providers/registry';
import type { HistoryRepository } from '@/infrastructure/storage/history-repository';
import type { ModelConfigRepository } from '@/infrastructure/storage/model-config-repository';

export interface ServiceInstances {
  database: Promise<IDBDatabase>;
  modelConfigRepository: ModelConfigRepository;
  historyRepository: HistoryRepository;
  adapters: ProviderAdapterRegistry;
}

export interface AppServicesValue extends ServiceInstances {
  configs: ModelConfig[];
  configsLoading: boolean;
  configsError: string | null;
  configSheetOpen: boolean;
  editingConfigId: string | null;
  reloadConfigs: () => Promise<void>;
  openConfigSheet: (id: string | null) => void;
  closeConfigSheet: () => void;
  restoreConfigSheetFocus: () => void;
  clearLocalData: () => Promise<void>;
}

export const AppServicesContext = createContext<AppServicesValue | null>(null);

export function useAppServices(): AppServicesValue {
  const context = useContext(AppServicesContext);
  if (!context) {
    throw new Error('useAppServices 必须在 AppServicesProvider 内使用');
  }
  return context;
}
