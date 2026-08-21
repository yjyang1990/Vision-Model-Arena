import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  Plus,
  Power,
  Trash,
  X,
} from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useAppServices } from '@/app/services-context';
import { ProviderIcon } from '@/components/ProviderIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { ConnectionStatus, ModelConfig } from '@/core/model-config';
import { normalizeEndpoint } from '@/infrastructure/security/endpoints';

const formSchema = z.object({
  provider: z.enum(['openai', 'anthropic']),
  displayName: z.string().trim().min(1, '请输入显示名称').max(80),
  baseUrl: z.string().trim().min(1, '请输入 API Base URL'),
  apiKey: z.string(),
  modelId: z.string().trim().min(1, '请输入模型 ID').max(160),
  supportsVision: z.boolean(),
  enabled: z.boolean(),
  pricingEnabled: z.boolean(),
  inputPerMillion: z.number().nonnegative(),
  outputPerMillion: z.number().nonnegative(),
  currency: z.string().trim().max(8),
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
    inputPerMillion: config.pricing?.inputPerMillion ?? 0,
    outputPerMillion: config.pricing?.outputPerMillion ?? 0,
    currency: config.pricing?.currency ?? 'USD',
    pricingVersion: config.pricing?.version ?? '',
  };
}

export function ModelConfigSheet() {
  const {
    configs,
    configSheetOpen,
    editingConfigId,
    closeConfigSheet,
    openConfigSheet,
    reloadConfigs,
    modelConfigRepository,
    adapters,
    clearLocalData,
  } = useAppServices();
  const [search, setSearch] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [originChanged, setOriginChanged] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ModelConfig | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const editingConfig = configs.find((config) => config.id === editingConfigId) ?? null;
  const filteredConfigs = useMemo(
    () =>
      configs.filter((config) =>
        `${config.displayName} ${config.modelId}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [configs, search],
  );
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: blankValues });
  const pricingEnabled = watch('pricingEnabled');
  const baseUrlRegistration = register('baseUrl');

  useLayoutEffect(() => {
    if (editingConfig) {
      reset(toFormValues(editingConfig));
      setConnectionStatus(editingConfig.lastConnectionStatus);
    } else {
      reset(blankValues);
      setConnectionStatus(null);
    }
    setShowKey(false);
    setOriginChanged(false);
  }, [editingConfig, reset]);

  useEffect(() => {
    if (configSheetOpen) setFormMessage(null);
  }, [configSheetOpen]);

  useEffect(() => {
    if (!configSheetOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeConfigSheet();
    };
    closeButtonRef.current?.focus();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [closeConfigSheet, configSheetOpen]);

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
            currency: values.currency || 'USD',
            version: values.pricingVersion || '用户配置',
          }
        : null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  }

  async function saveConfig(values: FormValues): Promise<void> {
    setSaving(true);
    setFormMessage(null);
    try {
      const saved = await modelConfigRepository.save(buildConfig(values, editingConfig));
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

  async function testConnection(): Promise<void> {
    if (!editingConfig || isDirty || editingConfig.apiKey.length === 0) return;
    setTesting(true);
    setFormMessage(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const result = await adapters[editingConfig.provider].testConnection(
        editingConfig,
        controller.signal,
      );
      const status = result.status ?? 'protocol_mismatch';
      await modelConfigRepository.updateConnectionStatus(editingConfig.id, status);
      await reloadConfigs();
      setConnectionStatus(status);
      setFormMessage(connectionLabels[status]);
    } catch {
      setConnectionStatus('protocol_mismatch');
      setFormMessage('连接测试未能完成');
    } finally {
      window.clearTimeout(timer);
      setTesting(false);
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
    await modelConfigRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    await reloadConfigs();
    openConfigSheet(null);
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

  if (!configSheetOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-[var(--layer-overlay)] bg-slate-900/30" onClick={closeConfigSheet} />
      <aside
        aria-label="模型与 API 配置"
        aria-modal="true"
        className="fixed inset-y-0 right-0 z-[var(--layer-sheet)] flex w-full flex-col bg-white shadow-[-12px_0_45px_rgb(28_49_82_/_0.18)] sm:w-[460px]"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-line px-6 py-5">
          <div>
            <h2 className="text-xl font-semibold">模型与 API 配置</h2>
            <p className="mt-1 text-sm text-muted">添加 OpenAI 或 Anthropic 视觉模型</p>
          </div>
          <button
            ref={closeButtonRef}
            aria-label="关闭模型配置"
            className="grid size-11 place-items-center rounded-[var(--radius-control)] hover:bg-accent-soft hover:text-accent"
            type="button"
            onClick={closeConfigSheet}
          >
            <X aria-hidden="true" size={23} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="flex items-center justify-between gap-3">
            <label className="font-semibold" htmlFor="config-search">
              已配置模型
            </label>
            <Button
              className="px-3 text-sm"
              icon={<Plus size={17} />}
              onClick={() => {
                setFormMessage(null);
                openConfigSheet(null);
              }}
            >
              新增模型
            </Button>
          </div>
          <div className="relative mt-3">
            <MagnifyingGlass className="pointer-events-none absolute left-3 top-3.5 text-muted" size={17} />
            <input
              className="min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong pl-10 pr-3"
              id="config-search"
              placeholder="搜索名称或模型 ID"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="mt-3 overflow-hidden rounded-[var(--radius-control)] border border-line">
            {filteredConfigs.map((config) => (
              <div
                className={`flex min-h-12 items-center gap-3 border-b border-line px-3 last:border-b-0 ${
                  config.id === editingConfigId ? 'bg-accent-soft' : 'bg-white'
                }`}
                key={config.id}
              >
                <button
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
                  type="button"
                  onClick={() => {
                    setFormMessage(null);
                    openConfigSheet(config.id);
                  }}
                >
                  <ProviderIcon provider={config.provider} size="small" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{config.displayName}</span>
                    <span className="block truncate text-xs text-muted">
                      {config.modelId} ·{' '}
                      {config.enabled
                        ? config.lastConnectionStatus
                          ? connectionLabels[config.lastConnectionStatus]
                          : '未测试'
                        : '已停用'}
                    </span>
                  </span>
                </button>
                <button
                  aria-label={`${config.enabled ? '停用' : '启用'} ${config.displayName}`}
                  className={`grid size-11 place-items-center rounded-[5px] hover:bg-accent-soft hover:text-accent ${
                    config.enabled ? 'text-success' : 'text-muted'
                  }`}
                  title={config.enabled ? '停用配置' : '启用配置'}
                  type="button"
                  onClick={() => void toggleConfigEnabled(config)}
                >
                  <Power aria-hidden="true" size={18} />
                </button>
                <button
                  aria-label={`删除 ${config.displayName}`}
                  className="grid size-11 place-items-center rounded-[5px] text-muted hover:bg-danger-soft hover:text-danger"
                  type="button"
                  onClick={() => setDeleteTarget(config)}
                >
                  <Trash aria-hidden="true" size={18} />
                </button>
              </div>
            ))}
          </div>

          <form className="mt-6 space-y-4" id="model-config-form" onSubmit={handleSubmit(saveConfig)}>
            <h3 className="font-semibold">{editingConfig ? '编辑模型' : '新增模型'}</h3>
            <label className="block text-sm font-medium">
              服务商
              <select
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong bg-white px-3"
                {...register('provider')}
              >
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              显示名称
              <input
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong px-3"
                {...register('displayName')}
              />
              {errors.displayName && <span className="mt-1 block text-xs text-danger">{errors.displayName.message}</span>}
            </label>
            <label className="block text-sm font-medium">
              API Base URL
              <input
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong px-3"
                {...baseUrlRegistration}
                inputMode="url"
                onBlur={(event) => {
                  void baseUrlRegistration.onBlur(event);
                  handleBaseUrlBlur();
                }}
              />
              {errors.baseUrl && <span className="mt-1 block text-xs text-danger">{errors.baseUrl.message}</span>}
            </label>
            <p className="rounded-[var(--radius-control)] bg-surface-soft px-3 py-2 text-xs text-muted">
              请求 Origin: {(() => {
                try {
                  return normalizeEndpoint(watch('baseUrl')).origin;
                } catch {
                  return '等待有效 HTTPS 地址';
                }
              })()}
            </p>
            {originChanged && (
              <p className="text-xs leading-5 text-warning">Origin 已变化，旧 API Key 已清除，请重新输入并测试连接。</p>
            )}
            <div className="block text-sm font-medium">
              <label htmlFor="model-api-key">API Key</label>
              <span className="relative mt-2 block">
                <input
                  autoComplete="off"
                  className="min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong px-3 pr-12"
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
            <label className="block text-sm font-medium">
              模型 ID
              <input
                className="mt-2 min-h-11 w-full rounded-[var(--radius-control)] border border-line-strong px-3"
                {...register('modelId')}
              />
              {errors.modelId && <span className="mt-1 block text-xs text-danger">{errors.modelId.message}</span>}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" {...register('supportsVision')} /> 支持图片输入
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" {...register('enabled')} /> 启用配置
              </label>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input type="checkbox" {...register('pricingEnabled')} /> 配置 Token 价格
            </label>
            {pricingEnabled && (
              <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-control)] border border-line bg-surface-soft p-3">
                <label className="text-xs font-medium">
                  输入 / 百万 Token
                  <input className="mt-1 min-h-11 w-full rounded-[5px] border border-line-strong px-2" step="0.0001" type="number" {...register('inputPerMillion', { valueAsNumber: true })} />
                </label>
                <label className="text-xs font-medium">
                  输出 / 百万 Token
                  <input className="mt-1 min-h-11 w-full rounded-[5px] border border-line-strong px-2" step="0.0001" type="number" {...register('outputPerMillion', { valueAsNumber: true })} />
                </label>
                <label className="text-xs font-medium">
                  币种
                  <input className="mt-1 min-h-11 w-full rounded-[5px] border border-line-strong px-2" {...register('currency')} />
                </label>
                <label className="text-xs font-medium">
                  价格版本
                  <input className="mt-1 min-h-11 w-full rounded-[5px] border border-line-strong px-2" {...register('pricingVersion')} />
                </label>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Button
                disabled={!editingConfig || isDirty || editingConfig.apiKey.length === 0 || testing}
                onClick={() => void testConnection()}
              >
                {testing ? '测试中...' : '测试连接'}
              </Button>
              {connectionStatus && (
                <span className={connectionStatus === 'connected' ? 'inline-flex items-center gap-1.5 text-sm text-success' : 'text-sm text-warning'}>
                  {connectionStatus === 'connected' && <CheckCircle size={18} />}
                  {connectionLabels[connectionStatus]}
                </span>
              )}
            </div>
            {isDirty && editingConfig && <p className="text-xs text-muted">保存当前修改后才能测试连接。</p>}
            {formMessage && <p className="text-sm text-muted" role="status">{formMessage}</p>}
          </form>

          <div className="mt-8 border-t border-line pt-5">
            <Button variant="danger" onClick={() => setClearConfirmOpen(true)}>
              清除全部本地数据
            </Button>
            <p className="mt-2 text-xs leading-5 text-muted">将删除模型配置、API Key 和历史记录。</p>
          </div>
        </div>

        <footer className="grid grid-cols-2 gap-3 border-t border-line px-6 py-4">
          <Button onClick={closeConfigSheet}>取消</Button>
          <Button disabled={saving} form="model-config-form" type="submit" variant="primary">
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
          void clearLocalData();
        }}
      />
    </>
  );
}
