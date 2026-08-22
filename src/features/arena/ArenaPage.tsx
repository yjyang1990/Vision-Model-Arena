import {
  CheckCircle,
  ImageSquare,
  Plus,
  Prohibit,
  Repeat,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';

import { useAppServices } from '@/app/services-context';
import { ProviderIcon } from '@/components/ProviderIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { arenaReducer, initialArenaState } from '@/core/arena/reducer';
import {
  defaultMaxOutputTokens,
  maxOutputTokenOptions,
  type MaxOutputTokens,
  type EvaluationValue,
} from '@/core/arena/types';
import {
  defaultPromptPreset,
  getPromptPreset,
  promptPresets,
  type PromptPresetId,
} from '@/core/arena/presets';
import { getModelReadiness } from '@/core/model-config';
import { ArenaOrchestrator } from '@/features/arena/orchestrator';
import { formatFileSize, validateImageBytes } from '@/lib/image';
import { ResultCard } from '@/features/arena/ResultCard';

export function ArenaPage() {
  const {
    configs,
    configsLoading,
    configsError,
    adapters,
    historyRepository,
    openConfigSheet,
  } = useAppServices();
  const [arenaState, dispatch] = useReducer(arenaReducer, initialArenaState);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const [evaluationMessage, setEvaluationMessage] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<PromptPresetId>(defaultPromptPreset.id);
  const [prompt, setPrompt] = useState(defaultPromptPreset.prompt);
  const [maxOutputTokens, setMaxOutputTokens] =
    useState<MaxOutputTokens>(defaultMaxOutputTokens);
  const [pendingPresetId, setPendingPresetId] = useState<PromptPresetId | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const orchestrator = useMemo(
    () =>
      new ArenaOrchestrator({
        adapters,
        historyRepository,
        onAction: dispatch,
      }),
    [adapters, historyRepository],
  );

  useEffect(() => () => orchestrator.dispose(), [orchestrator]);

  useEffect(() => {
    const readyConfigs = configs.filter((config) => getModelReadiness(config).ready);
    const current = selectedIdsRef.current;
    const valid = current.filter((id) => readyConfigs.some((config) => config.id === id));
    const removed = current.flatMap((id) => {
      const config = configs.find((candidate) => candidate.id === id);
      return config && !getModelReadiness(config).ready ? [config] : [];
    });
    if (removed.length > 0) {
      setSelectionNotice(
        `${removed.map((config) => config.displayName).join('、')} 已因配置未就绪从本轮选择中移除`,
      );
    }
    setSelectedIds(
      valid.length > 0 || readyConfigs.length === 0
        ? valid
        : readyConfigs.slice(0, 3).map((config) => config.id),
    );
  }, [configs]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const selectedConfigs = selectedIds
    .map((id) => configs.find((config) => config.id === id))
    .filter((config) => config !== undefined);
  const selectedReadiness = selectedConfigs.map((config) => ({
    config,
    readiness: getModelReadiness(config),
  }));
  const allReady = selectedReadiness.every(({ readiness }) => readiness.ready);
  const canRun =
    file !== null &&
    imageReady &&
    prompt.trim().length > 0 &&
    selectedConfigs.length >= 2 &&
    allReady &&
    !arenaState.running;

  async function acceptFile(nextFile: File): Promise<void> {
    try {
      const header = new Uint8Array(await nextFile.slice(0, 16).arrayBuffer());
      validateImageBytes(nextFile, header);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setFile(nextFile);
      setPreviewUrl(URL.createObjectURL(nextFile));
      setImageReady(false);
      setImageError(null);
      setRunError(null);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : '无法读取图片');
    }
  }

  function removeFile(): void {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setImageReady(false);
    setImageError(null);
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>): void {
    const nextFile = event.target.files?.[0];
    if (nextFile) void acceptFile(nextFile);
    event.target.value = '';
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    const nextFile = event.dataTransfer.files[0];
    if (nextFile) void acceptFile(nextFile);
  }

  function applyPreset(nextId: PromptPresetId): void {
    const nextPreset = getPromptPreset(nextId);
    setPresetId(nextId);
    setPrompt(nextPreset.prompt);
    setPendingPresetId(null);
  }

  function handlePresetChange(nextId: PromptPresetId): void {
    const currentPreset = getPromptPreset(presetId);
    if (prompt !== currentPreset.prompt) {
      setPendingPresetId(nextId);
    } else {
      applyPreset(nextId);
    }
  }

  async function startRun(): Promise<void> {
    if (!file || !canRun) return;
    setRunError(null);
    try {
      const preset = getPromptPreset(presetId);
      await orchestrator.start({
        file,
        prompt: prompt.trim(),
        presetId,
        presetVersion: preset.version,
        maxOutputTokens,
        configs: selectedConfigs,
      });
    } catch (error) {
      setRunError(error instanceof Error ? error.message : '运行失败，请检查配置');
    }
  }

  async function changeEvaluation(
    modelConfigId: string,
    value: EvaluationValue,
  ): Promise<void> {
    const previousValue = arenaState.results[modelConfigId]?.evaluation ?? null;
    dispatch({ type: 'evaluation_changed', modelConfigId, value });
    setEvaluationMessage(null);
    if (arenaState.runId) {
      try {
        await historyRepository.updateEvaluation(arenaState.runId, modelConfigId, value);
        setEvaluationMessage('评价已保存');
      } catch {
        dispatch({ type: 'evaluation_changed', modelConfigId, value: previousValue });
        setEvaluationMessage('评价保存失败，已恢复原状态');
      }
    }
  }

  const readinessMessage = (() => {
    if (!file) return '请先选择一张图片';
    if (!imageReady) return imageError ?? '正在验证图片是否可解码';
    if (selectedConfigs.length < 2) return '请至少选择两个模型';
    const blocked = selectedReadiness.find(({ readiness }) => !readiness.ready);
    if (blocked) return `${blocked.config.displayName}：${blocked.readiness.reason}`;
    return `预计上行约 ${formatFileSize((file.size * 4 * selectedConfigs.length) / 3)}`;
  })();

  return (
    <main className="mx-auto max-w-[1536px] px-4 py-7 sm:px-6 sm:py-8">
      <section className="grid gap-4 lg:grid-cols-[minmax(310px,0.95fr)_minmax(0,2fr)] xl:grid-cols-[477px_minmax(0,1fr)] xl:gap-[18px]">
        <div className="rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h1 className="text-xl font-semibold">上传图片</h1>
          <input
            ref={fileInputRef}
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            type="file"
            onChange={handleFileInput}
          />
          <div
            className="mt-4 flex h-[290px] flex-col rounded-[18px] border border-dashed border-line-strong bg-surface-soft p-3"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            {previewUrl && file ? (
              <>
                <div className="min-h-0 flex-1 overflow-hidden rounded-[14px] bg-white">
                  <img
                    alt="待比较图片预览"
                    className="h-full w-full object-contain"
                    src={previewUrl}
                    onError={() => {
                      setImageReady(false);
                      setImageError('图片无法解码，请选择有效图片');
                    }}
                    onLoad={() => {
                      setImageReady(true);
                      setImageError(null);
                    }}
                  />
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 px-2 pt-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ImageSquare aria-hidden="true" className="shrink-0 text-accent" size={30} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{file.name}</p>
                      <p className="text-xs text-muted">{formatFileSize(file.size)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      aria-label="更换图片"
                      className="px-3"
                      icon={<Repeat size={18} />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <span className="hidden sm:inline lg:hidden xl:inline">更换</span>
                    </Button>
                    <Button
                      aria-label="移除图片"
                      className="px-3"
                      icon={<Trash size={18} />}
                      variant="danger"
                      onClick={removeFile}
                    >
                      <span className="hidden sm:inline lg:hidden xl:inline">移除</span>
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <button
                className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[14px] text-center text-muted transition-colors hover:bg-accent-soft"
                type="button"
                onClick={() => fileInputRef.current?.click()}
              >
                <span className="grid size-14 place-items-center rounded-full bg-accent-soft text-accent">
                  <UploadSimple aria-hidden="true" size={29} />
                </span>
                <span className="font-medium text-ink">选择图片或拖放到这里</span>
                <span className="text-sm">JPEG、PNG、WebP，最大 5 MB</span>
              </button>
            )}
          </div>
          {imageError && <p className="mt-2 text-sm text-danger" role="alert">{imageError}</p>}
        </div>

        <div className="rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="text-xl font-semibold">识别配置</h2>
          <div className="mt-4">
            <label className="text-sm font-semibold" htmlFor="model-picker">
              选择模型
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedConfigs.map((config) => (
                <span
                  className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface-soft px-2.5"
                  key={config.id}
                >
                  <ProviderIcon provider={config.provider} size="small" />
                  <span className="max-w-48 truncate text-sm font-medium">{config.displayName}</span>
                  <span className="text-xs font-medium text-success">就绪</span>
                  <button
                    aria-label={`移除 ${config.displayName}`}
                    className="grid size-11 place-items-center rounded-full hover:bg-accent-soft hover:text-accent"
                    type="button"
                    onClick={() => setSelectedIds((current) => current.filter((id) => id !== config.id))}
                  >
                    <X aria-hidden="true" size={16} />
                  </button>
                </span>
              ))}
              <details className="relative" id="model-picker">
                <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-full border border-line-strong bg-white px-5 font-medium transition-colors hover:border-accent hover:text-accent">
                  <Plus aria-hidden="true" size={18} /> 添加模型
                </summary>
                <div className="absolute left-0 z-10 mt-2 w-72 rounded-[18px] border border-line bg-white p-2 shadow-[var(--shadow-float)]">
                  {configs.map((config) => {
                    const readiness = getModelReadiness(config);
                    return (
                      <div className="rounded-[10px] px-2 py-1.5 hover:bg-accent-soft" key={config.id}>
                        <label className={`flex min-h-11 items-center gap-3 ${readiness.ready ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                          <input
                            checked={selectedIds.includes(config.id)}
                            disabled={!readiness.ready}
                            type="checkbox"
                            onChange={(event) =>
                              setSelectedIds((current) =>
                                event.target.checked
                                  ? [...current, config.id]
                                  : current.filter((id) => id !== config.id),
                              )
                            }
                          />
                          <ProviderIcon provider={config.provider} size="small" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{config.displayName}</span>
                            <span className={readiness.ready ? 'text-xs text-success' : 'text-xs text-warning'}>
                              {readiness.reason}
                            </span>
                          </span>
                        </label>
                        {!readiness.ready && (
                          <button
                            className="ml-8 min-h-11 text-xs font-semibold text-accent hover:underline"
                            type="button"
                            onClick={() => openConfigSheet(config.id)}
                          >
                            前往配置
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <Button
                    className="mt-2 w-full"
                    icon={<Plus size={18} />}
                    onClick={() => openConfigSheet(null)}
                  >
                    新增配置
                  </Button>
                </div>
              </details>
            </div>
            {configsLoading && <p className="mt-2 text-sm text-muted">正在读取本地配置...</p>}
            {configsError && <p className="mt-2 text-sm text-danger" role="alert">{configsError}</p>}
          </div>

          <div className="mt-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label className="text-sm font-semibold" htmlFor="recognition-prompt">
                统一识别指令
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-muted">
                提示词预设
                <select
                  className="min-h-11 rounded-full border border-line bg-surface-soft px-4 text-sm text-ink"
                  id="prompt-preset"
                  value={presetId}
                  onChange={(event) => handlePresetChange(event.target.value as PromptPresetId)}
                >
                  {promptPresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              className="mt-2 min-h-28 w-full resize-y rounded-[20px] border border-transparent bg-surface-soft px-4 py-3.5 leading-6 placeholder:text-slate-400"
              id="recognition-prompt"
              maxLength={4000}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-xs text-muted">同一轮的所有模型使用相同上限</p>
              <label className="flex items-center gap-2 text-xs font-medium text-muted">
                最大输出 Token
                <select
                  aria-label="最大输出 Token"
                  className="min-h-11 rounded-full border border-line bg-surface-soft px-3 text-sm text-ink"
                  value={maxOutputTokens}
                  onChange={(event) => {
                    const nextValue = maxOutputTokenOptions.find(
                      (option) => option === Number(event.target.value),
                    );
                    if (nextValue !== undefined) setMaxOutputTokens(nextValue);
                  }}
                >
                  {maxOutputTokenOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="sr-only">
              {getPromptPreset(presetId).description}；预设内容可继续编辑。
            </p>
          </div>

          <div className="mt-3 flex flex-col justify-between gap-3 border-t border-line pt-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm text-muted">{readinessMessage}</p>
              {selectionNotice && <p className="mt-1 text-sm text-warning" role="status">{selectionNotice}</p>}
              {evaluationMessage && <p className="mt-1 text-sm text-muted" role="status">{evaluationMessage}</p>}
              {runError && <p className="mt-1 text-sm text-danger" role="alert">{runError}</p>}
              {arenaState.historyError && (
                <p className="mt-1 text-sm text-warning" role="alert">{arenaState.historyError}</p>
              )}
            </div>
            <div className="flex gap-3">
              {arenaState.running && (
                <Button icon={<Prohibit size={19} />} onClick={() => orchestrator.cancelAll()}>
                  取消全部
                </Button>
              )}
              {arenaState.runId && !arenaState.running && (
                <Button icon={<Trash size={19} />} onClick={() => orchestrator.clear()}>
                  清除结果
                </Button>
              )}
              <Button
                className="min-h-12 min-w-36"
                disabled={!canRun}
                variant="primary"
                onClick={() => void startRun()}
              >
                开始识别
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="result-heading">
        <p aria-atomic="true" aria-live="polite" className="sr-only">
          {arenaState.running
            ? `${arenaState.order.filter((id) => {
                const status = arenaState.results[id]?.status;
                return status === 'connecting' || status === 'streaming' || status === 'queued';
              }).length} 个模型正在运行`
            : arenaState.order.length > 0
              ? '本轮模型运行已结束'
              : '尚未开始运行'}
        </p>
        <div className="mb-3 flex flex-wrap items-center gap-3 px-1">
          <h2 className="text-xl font-semibold" id="result-heading">
            识别结果
          </h2>
          {arenaState.order.length > 0 && (() => {
            const succeededCount = arenaState.order.filter(
              (id) => arenaState.results[id]?.status === 'succeeded',
            ).length;
            return (
              <span className="inline-flex items-center gap-1.5 text-sm text-success">
                <CheckCircle aria-hidden="true" size={17} />
                {succeededCount === arenaState.order.length
                  ? `${succeededCount} 个模型均已完成`
                  : `${succeededCount} / ${arenaState.order.length} 个模型已完成`}
              </span>
            );
          })()}
        </div>
        {arenaState.order.length === 0 ? (
          <div className="grid min-h-52 place-items-center rounded-[var(--radius-card)] bg-surface-soft px-6 text-center">
            <div>
              <ImageSquare aria-hidden="true" className="mx-auto text-accent" size={34} />
              <p className="mt-3 font-medium">运行后将在这里并排展示模型结果</p>
              <p className="mt-1 text-sm text-muted">卡片顺序始终与选择顺序一致</p>
            </div>
          </div>
        ) : (
          <div
            className={`grid gap-4 lg:grid-cols-2 ${arenaState.order.length >= 3 ? 'xl:grid-cols-3' : ''}`}
          >
            {arenaState.order.map((modelConfigId) => {
              const result = arenaState.results[modelConfigId];
              if (!result) return null;
              return (
                <ResultCard
                  key={modelConfigId}
                  result={result}
                  onCancel={() => orchestrator.cancelModel(modelConfigId)}
                  onEvaluation={(value) => void changeEvaluation(modelConfigId, value)}
                  onRetry={() => {
                    setRunError(null);
                    void orchestrator.retry(modelConfigId).catch((error: unknown) => {
                      setRunError(error instanceof Error ? error.message : '重试失败，请稍后再试');
                    });
                  }}
                />
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        confirmLabel="覆盖提示词"
        description="当前提示词已经被编辑。切换预设会用新预设内容覆盖当前文本。"
        open={pendingPresetId !== null}
        title="覆盖当前提示词？"
        onCancel={() => setPendingPresetId(null)}
        onConfirm={() => pendingPresetId && applyPreset(pendingPresetId)}
      />
    </main>
  );
}
