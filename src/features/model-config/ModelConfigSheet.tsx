import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  Plus,
  Power,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { useAppServices } from '@/app/services-context';
import { ProviderIcon } from '@/components/ProviderIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  getModelReadiness,
  providerKindSchema,
  pricingSourceSchema,
  type ConnectionStatus,
  type ModelConfig,
  type PricingSource,
  type ProviderKind,
} from '@/core/model-config';
import {
  listOfficialModelCandidates,
  matchOfficialModelPrice,
  OFFICIAL_PRICING_UNIT_LABEL,
  type OfficialPriceMatch,
} from '@/core/official-model-catalog';
import { providerPresetGroups, providerPresets } from '@/core/provider-presets';
import { ModelIdCombobox } from '@/features/model-config/ModelIdCombobox';
import { normalizeEndpoint } from '@/infrastructure/security/endpoints';

const formSchema = z.object({
  provider: providerKindSchema,
  displayName: z.string().trim().min(1, '请输入显示名称').max(80),
  baseUrl: z.string().trim().min(1, '请输入 API Base URL'),
  apiKey: z.string(),
  modelId: z.string().trim().min(1, '请输入模型 ID').max(160),
  supportsVision: z.boolean(),
  enabled: z.boolean(),
  pricingEnabled: z.boolean(),
  pricingSource: pricingSourceSchema.nullable(),
  inputPerMillion: z.number().nonnegative(),
  outputPerMillion: z.number().nonnegative(),
  currency: z.string().trim().min(1, '请输入币种').max(8),
  pricingVersion: z.string().trim().max(80),
});

type FormValues = z.infer<typeof formSchema>;

const blankValues: FormValues = {
  provider: 'openai',
  displayName: '',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  modelId: '',
  supportsVision: true,
  enabled: true,
  pricingEnabled: false,
  pricingSource: null,
  inputPerMillion: 0,
  outputPerMillion: 0,
  currency: 'USD',
  pricingVersion: '',
};

const connectionLabels: Record<ConnectionStatus, string> = {
  connected: '连接成功',
  invalid_key: 'API Key 无效',
  cors_blocked: '端点明确拒绝 CORS',
  cors_or_network: 'CORS 或网络不可区分错误',
  protocol_mismatch: '协议不兼容',
  model_unavailable: '模型不可用',
  rate_limited: '请求频率受限',
  timeout: '连接测试超时',
};

function toFormValues(config: ModelConfig): FormValues {
  return {
    provider: config.provider,
    displayName: config.displayName,
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    modelId: config.modelId,
    supportsVision: config.supportsVision,
    enabled: config.enabled,
    pricingEnabled: config.pricing !== null,
    pricingSource: config.pricingSource,
    inputPerMillion: config.pricing?.inputPerMillion ?? 0,
    outputPerMillion: config.pricing?.outputPerMillion ?? 0,
    currency: config.pricing?.currency ?? 'USD',
    pricingVersion: config.pricing?.version ?? '',
  };
}

interface ResolvedPricingBinding {
  key: string;
  match: OfficialPriceMatch | null;
}

function defaultCurrency(provider: ProviderKind): 'USD' | 'CNY' {
  return ['qwen', 'minimax', 'zhipu', 'doubao', 'kimi', 'deepseek'].includes(provider)
    ? 'CNY'
    : 'USD';
}

function pricingSourceLabel(source: PricingSource | null, enabled: boolean): string {
  if (!enabled) return '未配置';
  return source === 'official' ? '官方默认' : '自定义';
}

function resolvePricingBinding(
  provider: ProviderKind,
  baseUrl: string,
  modelId: string,
): ResolvedPricingBinding {
  const trimmedModelId = modelId.trim();
  try {
    const endpoint = normalizeEndpoint(baseUrl);
    return {
      key: JSON.stringify([provider, endpoint.baseUrl, trimmedModelId]),
      match: matchOfficialModelPrice({
        provider,
        baseUrl: endpoint.baseUrl,
        modelId: trimmedModelId,
      }),
    };
  } catch {
    return {
      key: JSON.stringify([provider, baseUrl.trim(), trimmedModelId]),
      match: null,
    };
  }
}

function connectionContractKey(
  config: Pick<ModelConfig, 'provider' | 'baseUrl' | 'apiKey' | 'modelId' | 'supportsVision'>,
): string {
  let baseUrl = config.baseUrl.trim();
  try {
    baseUrl = normalizeEndpoint(baseUrl).baseUrl;
  } catch {
    // Keep the raw value so an invalid edit cannot inherit a previous test result.
  }
  return JSON.stringify([
    config.provider,
    baseUrl,
    config.apiKey,
    config.modelId.trim(),
    config.supportsVision,
  ]);
}

export function ModelConfigSheet() {
  const {
    configs,
    configSheetOpen,
    editingConfigId,
    closeConfigSheet,
    openConfigSheet,
    reloadConfigs,
    restoreConfigSheetFocus,
    modelConfigRepository,
    adapters,
    clearLocalData,
  } = useAppServices();
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [testedConnectionKey, setTestedConnectionKey] = useState<string | null>(null);
  const [testedAt, setTestedAt] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [originChanged, setOriginChanged] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ModelConfig | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const pricingBindingBaselineRef = useRef(
    resolvePricingBinding(blankValues.provider, blankValues.baseUrl, blankValues.modelId).key,
  );
  const editingConfig = configs.find((config) => config.id === editingConfigId) ?? null;
  const filteredConfigs = useMemo(
    () =>
      configs.filter((config) =>
        `${config.displayName} ${config.modelId} ${providerPresets[config.provider].label}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [configs, search],
  );
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: blankValues });
  const pricingEnabled = watch('pricingEnabled');
  const pricingSource = watch('pricingSource');
  const watchedCurrency = watch('currency');
  const watchedInputPerMillion = watch('inputPerMillion');
  const watchedOutputPerMillion = watch('outputPerMillion');
  const watchedPricingVersion = watch('pricingVersion');
  const [watchedProvider, watchedBaseUrl, watchedApiKey, watchedModelId, watchedSupportsVision] =
    watch(['provider', 'baseUrl', 'apiKey', 'modelId', 'supportsVision']);
  const officialCandidates = useMemo(
    () => listOfficialModelCandidates(watchedProvider),
    [watchedProvider],
  );
  const currentPricingBinding = useMemo(
    () => resolvePricingBinding(watchedProvider, watchedBaseUrl, watchedModelId),
    [watchedBaseUrl, watchedModelId, watchedProvider],
  );
  const currentConnectionKey = connectionContractKey({
    provider: watchedProvider,
    baseUrl: watchedBaseUrl,
    apiKey: watchedApiKey,
    modelId: watchedModelId,
    supportsVision: watchedSupportsVision,
  });
  const visibleConnectionStatus =
    testedConnectionKey === currentConnectionKey ? connectionStatus : null;
  const formMessageIsError = /失败|无法|错误|无效|不可用|未能|超时|不兼容|受限|拒绝|请输入/.test(
    formMessage ?? '',
  );
  const nestedDialogOpen = deleteTarget !== null || clearConfirmOpen;
  const baseUrlRegistration = register('baseUrl');
  const providerRegistration = register('provider');
  const pricingEnabledRegistration = register('pricingEnabled');

  const applyOfficialPricing = useCallback(
    (match: OfficialPriceMatch | null, provider: ProviderKind, shouldDirty: boolean) => {
      if (match === null) {
        setValue('pricingEnabled', false, { shouldDirty });
        setValue('pricingSource', null, { shouldDirty });
        setValue('inputPerMillion', 0, { shouldDirty });
        setValue('outputPerMillion', 0, { shouldDirty });
        setValue('currency', defaultCurrency(provider), { shouldDirty });
        setValue('pricingVersion', '', { shouldDirty });
        return;
      }
      setValue('pricingEnabled', true, { shouldDirty });
      setValue('pricingSource', 'official', { shouldDirty });
      setValue('inputPerMillion', match.pricing.inputPerMillion, { shouldDirty });
      setValue('outputPerMillion', match.pricing.outputPerMillion, { shouldDirty });
      setValue('currency', match.pricing.currency, { shouldDirty });
      setValue('pricingVersion', match.pricing.version, { shouldDirty });
    },
    [setValue],
  );

  useLayoutEffect(() => {
    const nextValues = editingConfig ? toFormValues(editingConfig) : blankValues;
    pricingBindingBaselineRef.current = resolvePricingBinding(
      nextValues.provider,
      nextValues.baseUrl,
      nextValues.modelId,
    ).key;
    if (editingConfig) {
      reset(nextValues);
      setConnectionStatus(editingConfig.lastConnectionStatus);
      setTestedConnectionKey(connectionContractKey(editingConfig));
      setTestedAt(editingConfig.lastTestedAt);
    } else {
      reset(nextValues);
      setConnectionStatus(null);
      setTestedConnectionKey(null);
      setTestedAt(null);
    }
    setShowKey(false);
    setOriginChanged(false);
  }, [editingConfig, reset]);

  useEffect(() => {
    const liveValues = getValues();
    const liveBinding = resolvePricingBinding(
      liveValues.provider,
      liveValues.baseUrl,
      liveValues.modelId,
    );
    if (
      liveBinding.key !== currentPricingBinding.key ||
      pricingBindingBaselineRef.current === currentPricingBinding.key
    ) {
      return;
    }
    pricingBindingBaselineRef.current = currentPricingBinding.key;
    applyOfficialPricing(currentPricingBinding.match, watchedProvider, true);
  }, [applyOfficialPricing, currentPricingBinding, getValues, watchedProvider]);

  useEffect(() => {
    if (configSheetOpen) setFormMessage(null);
  }, [configSheetOpen]);

  useEffect(() => {
    if (!configSheetOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const modalLayers = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'));
      if (modalLayers.at(-1) !== sheetRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeConfigSheet();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(
        sheetRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (!sheetRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    closeButtonRef.current?.focus();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
      restoreConfigSheetFocus();
    };
  }, [closeConfigSheet, configSheetOpen, restoreConfigSheetFocus]);

  function buildConfig(values: FormValues, existing: ModelConfig | null): ModelConfig {
    const endpoint = normalizeEndpoint(values.baseUrl);
    const now = new Date().toISOString();
    return {
      id: existing?.id ?? crypto.randomUUID(),
      provider: values.provider,
      displayName: values.displayName.trim(),
      baseUrl: endpoint.baseUrl,
      origin: endpoint.origin,
      apiKey: values.apiKey,
      modelId: values.modelId.trim(),
      supportsVision: values.supportsVision,
      enabled: values.enabled,
      lastConnectionStatus: existing?.lastConnectionStatus ?? null,
      lastTestedAt: existing?.lastTestedAt ?? null,
      pricing: values.pricingEnabled
        ? {
            inputPerMillion: values.inputPerMillion,
            outputPerMillion: values.outputPerMillion,
            currency: values.currency,
            version: values.pricingVersion || '用户配置',
          }
        : null,
      pricingSource: values.pricingEnabled ? (values.pricingSource ?? 'custom') : null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  }

  async function saveConfig(values: FormValues): Promise<void> {
    setSaving(true);
    setFormMessage(null);
    try {
      const candidate = buildConfig(values, editingConfig);
      let saved = await modelConfigRepository.save(candidate);
      if (
        connectionStatus &&
        testedAt &&
        testedConnectionKey === connectionContractKey(candidate)
      ) {
        saved = await modelConfigRepository.updateConnectionStatus(
          saved.id,
          connectionStatus,
          testedAt,
        );
      }
      await reloadConfigs();
      openConfigSheet(saved.id);
      reset(toFormValues(saved));
      setConnectionStatus(saved.lastConnectionStatus);
      setOriginChanged(false);
      setFormMessage('配置已保存到当前浏览器');
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : '配置保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function testConnection(values: FormValues): Promise<void> {
    if (values.apiKey.length === 0) {
      setFormMessage('请输入 API Key 后再测试连接');
      return;
    }
    setTesting(true);
    setFormMessage(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const candidate = buildConfig(values, editingConfig);
      const result = await adapters[candidate.provider].testConnection(
        candidate,
        controller.signal,
      );
      const status = result.status ?? 'protocol_mismatch';
      const testedAtValue = new Date().toISOString();
      if (editingConfig && !isDirty) {
        await modelConfigRepository.updateConnectionStatus(editingConfig.id, status, testedAtValue);
        await reloadConfigs();
      }
      setConnectionStatus(status);
      setTestedConnectionKey(connectionContractKey(candidate));
      setTestedAt(testedAtValue);
      setFormMessage(connectionLabels[status]);
    } catch {
      setConnectionStatus('protocol_mismatch');
      setFormMessage('连接测试未能完成');
    } finally {
      window.clearTimeout(timer);
      setTesting(false);
    }
  }

  function applyProviderPreset(provider: ProviderKind): void {
    const preset = providerPresets[provider];
    const emptyModelBinding = resolvePricingBinding(provider, preset.defaultBaseUrl, '');
    let previousOrigin: string | null = null;
    let nextOrigin: string | null = null;
    try {
      previousOrigin = normalizeEndpoint(getValues('baseUrl')).origin;
    } catch {
      // Invalid current drafts cannot retain a connection contract.
    }
    try {
      nextOrigin = normalizeEndpoint(preset.defaultBaseUrl).origin;
    } catch {
      // The custom preset intentionally starts with a blank Base URL.
    }
    const shouldClearKey =
      getValues('apiKey').length > 0 &&
      (nextOrigin === null || previousOrigin === null || previousOrigin !== nextOrigin);

    pricingBindingBaselineRef.current = emptyModelBinding.key;
    setValue('provider', provider, { shouldDirty: true, shouldValidate: true });
    setValue('displayName', preset.defaultDisplayName, { shouldDirty: true });
    setValue('baseUrl', preset.defaultBaseUrl, { shouldDirty: true, shouldValidate: true });
    setValue('modelId', '', { shouldDirty: true });
    setValue('supportsVision', true, { shouldDirty: true });
    applyOfficialPricing(null, provider, true);
    if (shouldClearKey) setValue('apiKey', '', { shouldDirty: true });
    setConnectionStatus(null);
    setTestedConnectionKey(null);
    setTestedAt(null);
    setOriginChanged(shouldClearKey);
    setFormMessage(null);
  }

  function markPricingCustom(): void {
    if (getValues('pricingEnabled')) {
      setValue('pricingSource', 'custom', { shouldDirty: true });
    }
  }

  function handlePricingEnabledChange(enabled: boolean): void {
    if (!enabled) {
      setValue('pricingSource', null, { shouldDirty: true });
      return;
    }
    const values = getValues();
    const binding = resolvePricingBinding(values.provider, values.baseUrl, values.modelId);
    if (binding.match !== null) {
      applyOfficialPricing(binding.match, values.provider, true);
      return;
    }
    setValue('pricingEnabled', true, { shouldDirty: true });
    setValue('pricingSource', 'custom', { shouldDirty: true });
    if (values.currency.trim().length === 0) {
      setValue('currency', defaultCurrency(values.provider), { shouldDirty: true });
    }
  }

  function handleBaseUrlBlur(): void {
    if (!editingConfig) return;
    try {
      const nextOrigin = normalizeEndpoint(getValues('baseUrl')).origin;
      if (nextOrigin !== editingConfig.origin) {
        if (getValues('apiKey') === editingConfig.apiKey) setValue('apiKey', '', { shouldDirty: true });
        setConnectionStatus(null);
        setOriginChanged(true);
      }
    } catch {
      setOriginChanged(false);
    }
  }

  async function deleteConfig(): Promise<void> {
    if (!deleteTarget) return;
    setFormMessage(null);
    try {
      await modelConfigRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await reloadConfigs();
      openConfigSheet(null);
      setFormMessage('配置已删除');
    } catch {
      setDeleteTarget(null);
      setFormMessage('删除配置失败，请稍后重试');
    }
  }

  async function toggleConfigEnabled(config: ModelConfig): Promise<void> {
    setFormMessage(null);
    try {
      await modelConfigRepository.save({ ...config, enabled: !config.enabled });
      await reloadConfigs();
      setFormMessage(config.enabled ? '配置已停用' : '配置已启用');
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : '无法更新配置状态');
    }
  }

  async function clearAllData(): Promise<void> {
    setFormMessage(null);
    try {
      await clearLocalData();
      setFormMessage('全部本地数据已清除');
    } catch {
      setFormMessage('清除本地数据失败，请稍后重试');
    }
  }

  if (!configSheetOpen) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[var(--layer-overlay)] bg-[#151722]/20 backdrop-blur-[1px]"
        onClick={closeConfigSheet}
      />
      <aside
        ref={sheetRef}
        aria-hidden={nestedDialogOpen ? 'true' : undefined}
        aria-label="模型与 API 配置"
        aria-modal={nestedDialogOpen ? undefined : 'true'}
        className="fixed inset-y-0 right-0 z-[var(--layer-sheet)] flex w-full flex-col overflow-hidden bg-white shadow-[var(--shadow-float)] sm:bottom-0 sm:top-[68px] sm:w-[424px] sm:rounded-l-[24px]"
        inert={nestedDialogOpen}
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-line px-6 pb-4 pt-6">
          <div>
            <h2 className="text-xl font-semibold">模型与 API 配置</h2>
            <p className="mt-2 text-sm text-muted">添加官方平台或自定义视觉模型</p>
          </div>
          <button
            ref={closeButtonRef}
            aria-label="关闭模型配置"
            className="grid size-11 place-items-center rounded-full hover:bg-surface-soft hover:text-accent"
            type="button"
            onClick={closeConfigSheet}
          >
            <X aria-hidden="true" size={23} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 pb-5 pt-4">
          <div className="flex items-stretch gap-2" aria-label="已配置模型">
            <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-[14px] bg-surface-soft p-1">
              {filteredConfigs.map((config) => {
                const readiness = getModelReadiness(config);
                return (
                  <button
                    aria-label={`${config.displayName} ${config.modelId} ${readiness.reason}`}
                    aria-pressed={config.id === editingConfigId}
                    className={`min-h-12 min-w-36 flex-1 rounded-[10px] px-3 py-2 text-left transition-colors ${
                      config.id === editingConfigId
                        ? 'bg-white text-accent shadow-[var(--shadow-card)]'
                        : 'hover:bg-white/70 hover:text-accent'
                    }`}
                    key={config.id}
                    title={`${config.displayName} · ${readiness.reason}`}
                    type="button"
                    onClick={() => {
                      setFormMessage(null);
                      openConfigSheet(config.id);
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <ProviderIcon provider={config.provider} size="small" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{config.displayName}</span>
                        <span
                          className={`block truncate text-[11px] font-normal ${
                            readiness.ready ? 'text-success' : 'text-muted'
                          }`}
                        >
                          {readiness.reason}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
              <button
                aria-label="新增模型"
                className="min-h-11 min-w-28 flex-1 rounded-[10px] px-3 text-sm font-medium transition-colors hover:bg-white/70 hover:text-accent"
                type="button"
                onClick={() => {
                  setFormMessage(null);
                  openConfigSheet(null);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus aria-hidden="true" size={17} /> 新增
                </span>
              </button>
            </div>
            {configs.length > 3 && (
              <button
                aria-label="搜索模型"
                aria-pressed={searchOpen}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface-soft text-muted hover:border-accent hover:text-accent"
                type="button"
                onClick={() => setSearchOpen((current) => !current)}
              >
                <MagnifyingGlass aria-hidden="true" size={18} />
              </button>
            )}
          </div>
          {searchOpen && (
            <div className="relative mt-3">
              <MagnifyingGlass className="pointer-events-none absolute left-3 top-3.5 text-muted" size={17} />
              <input
                aria-label="搜索模型配置"
                autoFocus
                className="min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft pl-10 pr-3"
                id="config-search"
                placeholder="搜索名称或模型 ID"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          )}

          <form className="mt-[18px] space-y-[18px]" id="model-config-form" onSubmit={handleSubmit(saveConfig)}>
            <label className="block text-sm font-medium">
              服务商
              <select
                aria-describedby="provider-help"
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3"
                {...providerRegistration}
                onChange={(event) =>
                  applyProviderPreset(providerKindSchema.parse(event.currentTarget.value))
                }
              >
                {providerPresetGroups.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {group.providers.map((provider) => (
                      <option key={provider} value={provider}>
                        {providerPresets[provider].label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <span className="mt-1 block text-xs font-normal leading-5 text-muted" id="provider-help">
                {providerPresets[watchedProvider].protocolLabel} · 接口地址和模型名称可编辑
              </span>
            </label>
            <label className="block text-sm font-medium">
              显示名称
              <input
                aria-describedby={errors.displayName ? 'display-name-error' : undefined}
                aria-invalid={errors.displayName ? 'true' : 'false'}
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3"
                id="display-name"
                {...register('displayName')}
              />
              {errors.displayName && <span className="mt-1 block text-xs text-danger" id="display-name-error">{errors.displayName.message}</span>}
            </label>
            <label className="block text-sm font-medium">
              <span className="flex items-center justify-between gap-3">
                <span>API Base URL</span>
                <span className="max-w-56 truncate text-xs font-normal text-muted">
                  Origin: {(() => {
                    try {
                      return normalizeEndpoint(watch('baseUrl')).origin;
                    } catch {
                      return '等待有效 HTTPS 地址';
                    }
                  })()}
                </span>
              </span>
              <input
                aria-describedby={errors.baseUrl ? 'base-url-error' : undefined}
                aria-invalid={errors.baseUrl ? 'true' : 'false'}
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3"
                id="base-url"
                {...baseUrlRegistration}
                inputMode="url"
                onBlur={(event) => {
                  void baseUrlRegistration.onBlur(event);
                  handleBaseUrlBlur();
                }}
              />
              {errors.baseUrl && <span className="mt-1 block text-xs text-danger" id="base-url-error">{errors.baseUrl.message}</span>}
            </label>
            {originChanged && (
              <p className="text-xs leading-5 text-warning">Origin 已变化，旧 API Key 已清除，请重新输入并测试连接。</p>
            )}
            <div className="block text-sm font-medium">
              <label htmlFor="model-api-key">API Key</label>
              <span className="relative mt-2 block">
                <input
                  autoComplete="off"
                  className="min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3 pr-12"
                  id="model-api-key"
                  type={showKey ? 'text' : 'password'}
                  {...register('apiKey')}
                />
                <button
                  aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                  className="absolute right-1 top-0 grid size-11 place-items-center text-muted hover:text-accent"
                  type="button"
                  onClick={() => setShowKey((current) => !current)}
                >
                  {showKey ? <EyeSlash size={19} /> : <Eye size={19} />}
                </button>
              </span>
            </div>
            <div className="block text-sm font-medium">
              <label htmlFor="model-id">模型 ID</label>
              <Controller
                control={control}
                name="modelId"
                render={({ field }) =>
                  watchedProvider === 'openai-chat' ? (
                    <input
                      ref={field.ref}
                      aria-describedby={errors.modelId ? 'model-id-error' : undefined}
                      aria-invalid={errors.modelId ? 'true' : 'false'}
                      autoComplete="off"
                      className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3"
                      id="model-id"
                      name={field.name}
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={field.onChange}
                    />
                  ) : (
                    <ModelIdCombobox
                      candidates={officialCandidates}
                      describedBy={errors.modelId ? 'model-id-error' : undefined}
                      inputRef={field.ref}
                      invalid={errors.modelId !== undefined}
                      value={field.value}
                      onBlur={field.onBlur}
                      onChange={field.onChange}
                      onSelectCandidate={(candidate) => {
                        const values = getValues();
                        const binding = resolvePricingBinding(
                          values.provider,
                          values.baseUrl,
                          candidate.modelId,
                        );
                        pricingBindingBaselineRef.current = binding.key;
                        applyOfficialPricing(binding.match, values.provider, true);
                      }}
                    />
                  )
                }
              />
              {errors.modelId && <span className="mt-1 block text-xs text-danger" id="model-id-error">{errors.modelId.message}</span>}
              {watchedProvider !== 'openai-chat' && (
                <span className="mt-1 block text-xs font-normal leading-5 text-muted">
                  可搜索 {officialCandidates.length} 个官方精确 ID，也可直接输入目录外模型
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input
                  className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform checked:bg-accent checked:after:translate-x-4"
                  type="checkbox"
                  {...register('supportsVision')}
                />
                支持图片输入
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input
                  className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform checked:bg-accent checked:after:translate-x-4"
                  type="checkbox"
                  {...register('enabled')}
                />
                启用配置
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                aria-busy={testing}
                disabled={saving || testing}
                icon={testing ? <CircleNotch className="animate-spin" size={18} /> : undefined}
                onClick={() => void handleSubmit(testConnection)()}
              >
                {testing ? '测试中...' : '测试连接'}
              </Button>
              {visibleConnectionStatus && (
                <span className={visibleConnectionStatus === 'connected' ? 'inline-flex items-center gap-1.5 text-sm text-success' : 'text-sm text-warning'}>
                  {visibleConnectionStatus === 'connected' && <CheckCircle size={18} />}
                  {connectionLabels[visibleConnectionStatus]}
                </span>
              )}
              {editingConfig && (
                <div className="ml-auto flex items-center gap-1">
                  <button
                    aria-label={`${editingConfig.enabled ? '停用' : '启用'} ${editingConfig.displayName}`}
                    className={`grid size-11 place-items-center rounded-full hover:bg-accent-soft hover:text-accent ${
                      editingConfig.enabled ? 'text-success' : 'text-muted'
                    }`}
                    title={editingConfig.enabled ? '停用配置' : '启用配置'}
                    type="button"
                    onClick={() => void toggleConfigEnabled(editingConfig)}
                  >
                    <Power aria-hidden="true" size={18} />
                  </button>
                  <button
                    aria-label={`删除 ${editingConfig.displayName}`}
                    className="grid size-11 place-items-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                    type="button"
                    onClick={() => setDeleteTarget(editingConfig)}
                  >
                    <Trash aria-hidden="true" size={18} />
                  </button>
                </div>
              )}
            </div>
            {isDirty && editingConfig && <p className="text-xs text-muted">可以先测试当前填写内容，保存后配置才会用于正式识别。</p>}
            {formMessage && (
              <p
                className={formMessageIsError ? 'text-sm text-danger' : 'text-sm text-muted'}
                role={formMessageIsError ? 'alert' : 'status'}
              >
                {formMessage}
              </p>
            )}

            <details className="rounded-[14px] bg-surface-soft">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-sm font-medium">
                Token 价格（可选）
                <span className="text-right text-xs font-normal text-muted">
                  {pricingSourceLabel(pricingSource, pricingEnabled)}
                  {pricingEnabled && (
                    <span className="block">
                      {watchedCurrency || defaultCurrency(watchedProvider)} {OFFICIAL_PRICING_UNIT_LABEL}
                    </span>
                  )}
                </span>
              </summary>
              <div className="border-t border-line p-3">
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    {...pricingEnabledRegistration}
                    onChange={(event) => {
                      void pricingEnabledRegistration.onChange(event);
                      handlePricingEnabledChange(event.currentTarget.checked);
                    }}
                  />
                  配置 Token 价格
                </label>
                {pricingEnabled && (
                  <>
                    <p className="mt-2 rounded-[10px] bg-white px-3 py-2 text-xs font-normal leading-5 text-muted">
                      当前估算：{watchedCurrency || defaultCurrency(watchedProvider)}{' '}
                      {watchedInputPerMillion} 输入 / 1M Tokens ·{' '}
                      {watchedCurrency || defaultCurrency(watchedProvider)}{' '}
                      {watchedOutputPerMillion} 输出 / 1M Tokens
                      {watchedPricingVersion && (
                        <span className="mt-1 block">{watchedPricingVersion}</span>
                      )}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="text-xs font-medium">
                        输入价格（{watchedCurrency || defaultCurrency(watchedProvider)} / 1M Tokens）
                        <input
                          aria-invalid={errors.inputPerMillion ? 'true' : 'false'}
                          className="mt-1 min-h-11 w-full rounded-[10px] border border-line bg-white px-2"
                          step="0.0001"
                          type="number"
                          {...register('inputPerMillion', {
                            valueAsNumber: true,
                            onChange: markPricingCustom,
                          })}
                        />
                        {errors.inputPerMillion && (
                          <span className="mt-1 block text-xs text-danger">
                            {errors.inputPerMillion.message}
                          </span>
                        )}
                      </label>
                      <label className="text-xs font-medium">
                        输出价格（{watchedCurrency || defaultCurrency(watchedProvider)} / 1M Tokens）
                        <input
                          aria-invalid={errors.outputPerMillion ? 'true' : 'false'}
                          className="mt-1 min-h-11 w-full rounded-[10px] border border-line bg-white px-2"
                          step="0.0001"
                          type="number"
                          {...register('outputPerMillion', {
                            valueAsNumber: true,
                            onChange: markPricingCustom,
                          })}
                        />
                        {errors.outputPerMillion && (
                          <span className="mt-1 block text-xs text-danger">
                            {errors.outputPerMillion.message}
                          </span>
                        )}
                      </label>
                      <label className="text-xs font-medium">
                        币种
                        <input
                          aria-invalid={errors.currency ? 'true' : 'false'}
                          className="mt-1 min-h-11 w-full rounded-[10px] border border-line bg-white px-2"
                          {...register('currency', { onChange: markPricingCustom })}
                        />
                        {errors.currency && (
                          <span className="mt-1 block text-xs text-danger">
                            {errors.currency.message}
                          </span>
                        )}
                      </label>
                      <label className="text-xs font-medium">
                        价格版本 / 口径
                        <input
                          aria-invalid={errors.pricingVersion ? 'true' : 'false'}
                          className="mt-1 min-h-11 w-full rounded-[10px] border border-line bg-white px-2"
                          {...register('pricingVersion', { onChange: markPricingCustom })}
                        />
                        {errors.pricingVersion && (
                          <span className="mt-1 block text-xs text-danger">
                            {errors.pricingVersion.message}
                          </span>
                        )}
                      </label>
                    </div>
                  </>
                )}
                <p className="mt-3 text-xs font-normal leading-5 text-muted">
                  单位固定为每 1M Tokens（100 万 Token）；费用仅供估算，以供应商最终账单为准。缓存、长上下文阶梯和峰谷差异不在当前平面估算内。
                </p>
              </div>
            </details>
          </form>

          <div className="mt-8 border-t border-line pt-5">
            <Button variant="danger" onClick={() => setClearConfirmOpen(true)}>
              清除全部本地数据
            </Button>
            <p className="mt-2 text-xs leading-5 text-muted">将删除模型配置、API Key 和历史记录。</p>
          </div>
        </div>

        <footer className="grid grid-cols-2 gap-3 border-t border-line px-6 py-4 sm:pb-8 sm:pt-[18px]">
          <Button className="sm:min-h-[50px]" onClick={closeConfigSheet}>取消</Button>
          <Button className="sm:min-h-[50px]" disabled={saving} form="model-config-form" type="submit" variant="primary">
            {saving ? '保存中...' : '保存配置'}
          </Button>
        </footer>
      </aside>

      <ConfirmDialog
        danger
        confirmLabel="删除模型"
        description={`删除 ${deleteTarget?.displayName ?? '该模型'} 后，其 API Key 将同时从当前浏览器移除，已有历史快照不受影响。`}
        open={deleteTarget !== null}
        title="确认删除模型？"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void deleteConfig()}
      />
      <ConfirmDialog
        danger
        confirmLabel="清除全部"
        description="模型配置、API Key 和历史记录都会从当前浏览器删除。内置空白模板会重新创建。"
        open={clearConfirmOpen}
        title="清除全部本地数据？"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setClearConfirmOpen(false);
          void clearAllData();
        }}
      />
    </>
  );
}
