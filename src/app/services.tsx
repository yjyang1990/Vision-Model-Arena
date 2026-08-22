import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
  const configSheetTriggerRef = useRef<HTMLElement | null>(null);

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

  const openConfigSheet = useCallback(
    (id: string | null) => {
      if (!configSheetOpen && document.activeElement instanceof HTMLElement) {
        configSheetTriggerRef.current = document.activeElement;
      }
      setEditingConfigId(id);
      setConfigSheetOpen(true);
    },
    [configSheetOpen],
  );
  const closeConfigSheet = useCallback(() => setConfigSheetOpen(false), []);
  const restoreConfigSheetFocus = useCallback(() => {
    const trigger = configSheetTriggerRef.current;
    if (trigger?.isConnected) {
      trigger.focus();
      if (document.activeElement === trigger) return;
    }
    document.querySelector<HTMLElement>('[data-config-sheet-fallback]')?.focus();
  }, []);

  const value = useMemo<AppServicesValue>(
    () => ({
      ...instances,
      configs,
      configsLoading,
      configsError,
      configSheetOpen,
      editingConfigId,
      reloadConfigs,
      openConfigSheet,
      closeConfigSheet,
      restoreConfigSheetFocus,
      clearLocalData: async () => {
        await clearAllLocalData(instances.database);
        await reloadConfigs();
      },
    }),
    [
      configSheetOpen,
      closeConfigSheet,
      configs,
      configsError,
      configsLoading,
      editingConfigId,
      instances,
      openConfigSheet,
      reloadConfigs,
      restoreConfigSheetFocus,
    ],
  );

  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}
