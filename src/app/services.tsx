import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  AppServicesContext,
  type AppServicesValue,
  type ServiceInstances,
} from '@/app/services-context';
import type { ModelConfig } from '@/core/model-config';
import { createProviderAdapterRegistry } from '@/infrastructure/providers/registry';
import {
  clearAllLocalData,
  openArenaDatabase,
} from '@/infrastructure/storage/database';
import { HistoryRepository } from '@/infrastructure/storage/history-repository';
import { ModelConfigRepository } from '@/infrastructure/storage/model-config-repository';

export function AppServicesProvider({ children }: { children: ReactNode }) {
  const [instances] = useState<ServiceInstances>(() => {
    const database = openArenaDatabase();
    return {
      database,
      modelConfigRepository: new ModelConfigRepository(database),
      historyRepository: new HistoryRepository(database),
      adapters: createProviderAdapterRegistry(),
    };
  });
  const [configs, setConfigs] = useState<ModelConfig[]>([]);
  const [configsLoading, setConfigsLoading] = useState(true);
  const [configsError, setConfigsError] = useState<string | null>(null);
  const [configSheetOpen, setConfigSheetOpen] = useState(false);
  const [editingConfigId, setEditingConfigId] = useState<string | null>(null);

  const reloadConfigs = useCallback(async () => {
    setConfigsLoading(true);
    try {
      const nextConfigs = await instances.modelConfigRepository.ensureDefaults();
      setConfigs(nextConfigs);
      setConfigsError(null);
    } catch {
      setConfigsError('无法读取当前浏览器中的模型配置');
    } finally {
      setConfigsLoading(false);
    }
  }, [instances.modelConfigRepository]);

  useEffect(() => {
    void reloadConfigs();
    void instances.historyRepository.prune().catch(() => undefined);
  }, [instances.historyRepository, reloadConfigs]);

  const value = useMemo<AppServicesValue>(
    () => ({
      ...instances,
      configs,
      configsLoading,
      configsError,
      configSheetOpen,
      editingConfigId,
      reloadConfigs,
      openConfigSheet: (id) => {
        setEditingConfigId(id);
        setConfigSheetOpen(true);
      },
      closeConfigSheet: () => setConfigSheetOpen(false),
      clearLocalData: async () => {
        await clearAllLocalData(instances.database);
        await reloadConfigs();
      },
    }),
    [
      configSheetOpen,
      configs,
      configsError,
      configsLoading,
      editingConfigId,
      instances,
      reloadConfigs,
    ],
  );

  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}
