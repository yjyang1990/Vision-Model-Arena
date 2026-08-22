import { ArrowLeft, ClipboardText, Flag, ImageSquare, ThumbsUp } from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { useAppServices } from '@/app/services-context';
import { ModelOutput } from '@/components/ModelOutput';
import { ProviderIcon } from '@/components/ProviderIcon';
import { Button } from '@/components/ui/Button';
import { isOutputTruncated, type EvaluationValue } from '@/core/arena/types';
import type { HistoryDetail } from '@/infrastructure/storage/history-repository';
import { formatCost, formatDateTime, formatDuration, formatTokens } from '@/lib/format';

export function HistoryDetailPage() {
  const { runId = '' } = useParams();
  const { historyRepository } = useAppServices();
  const [detail, setDetail] = useState<HistoryDetail | null | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErrorMessage(null);
    try {
      setDetail(await historyRepository.getRun(runId));
    } catch {
      setDetail(null);
      setErrorMessage('无法读取这条历史记录');
    }
  }, [historyRepository, runId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeEvaluation(modelId: string, value: EvaluationValue): Promise<void> {
    const previous = detail?.results.find((result) => result.model.id === modelId)?.evaluation ?? null;
    setErrorMessage(null);
    setDetail((current) => current ? {
      ...current,
      results: current.results.map((result) =>
        result.model.id === modelId ? { ...result, evaluation: value } : result,
      ),
    } : current);
    setStatusMessage(null);
    try {
      await historyRepository.updateEvaluation(runId, modelId, value);
      setStatusMessage('评价已保存');
    } catch {
      setDetail((current) => current ? {
        ...current,
        results: current.results.map((result) =>
          result.model.id === modelId ? { ...result, evaluation: previous } : result,
        ),
      } : current);
      setErrorMessage('评价保存失败，已恢复原状态');
    }
  }

  async function copyResult(text: string): Promise<void> {
    setErrorMessage(null);
    try {
      await navigator.clipboard.writeText(text);
      setStatusMessage('原文已复制');
    } catch {
      setErrorMessage('复制失败，请手动选择原文');
    }
  }

  if (detail === undefined) {
    return <main className="mx-auto max-w-6xl px-4 py-8 text-muted">正在读取历史详情...</main>;
  }
  if (detail === null) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <p className="font-medium" role={errorMessage ? 'alert' : undefined}>{errorMessage ?? '找不到这条历史记录'}</p>
        {errorMessage && <Button className="mt-4" onClick={() => void load()}>重试</Button>}
        <Link className="mt-4 inline-flex text-accent hover:underline" to="/history">返回历史记录</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1536px] px-4 py-8 sm:px-6 sm:py-10">
      <Link className="inline-flex min-h-11 items-center gap-2 font-medium text-accent hover:underline" to="/history">
        <ArrowLeft size={19} /> 返回历史记录
      </Link>
      <section className="mt-3 rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row">
          <div>
            <h1 className="text-xl font-semibold">运行详情</h1>
            <p className="mt-1 text-sm text-muted">{formatDateTime(detail.run.createdAt)}</p>
          </div>
          <p className="inline-flex items-center gap-2 text-sm text-muted">
            <ImageSquare size={19} /> 原图未保留，刷新后不能重试
          </p>
        </div>
        <div className="mt-5 rounded-[16px] bg-surface-soft p-4">
          <p className="text-xs font-medium text-muted">运行提示词</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{detail.run.prompt}</p>
        </div>
        <p className="mt-3 text-xs text-muted">最大输出 Token：{detail.run.maxOutputTokens}</p>
      </section>

      {errorMessage && <p className="mt-4 text-sm text-danger" role="alert">{errorMessage}</p>}
      {statusMessage && <p className="mt-4 text-sm text-muted" role="status">{statusMessage}</p>}

      <section className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {detail.results.map((result) => (
          <article className="flex min-h-[350px] min-w-0 flex-col rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]" key={result.id}>
            <header className="flex items-center gap-3 border-b border-line px-4 py-3">
              <ProviderIcon provider={result.model.provider} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{result.model.displayName}</h2>
                <p className="text-xs text-muted">{result.status}</p>
              </div>
              {result.text.length > 0 && (
                <button
                  aria-label={`复制 ${result.model.displayName} 原文`}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-accent-soft hover:text-accent"
                  type="button"
                  onClick={() => void copyResult(result.text)}
                >
                  <ClipboardText aria-hidden="true" size={19} />
                </button>
              )}
            </header>
            <dl className="mx-4 mt-3 grid grid-cols-3 rounded-[14px] bg-surface-soft py-3 text-center text-xs">
              <div><dt className="text-muted">首响应</dt><dd className="mt-1 text-sm font-medium">{formatDuration(result.ttftMs)}</dd></div>
              <div><dt className="text-muted">总耗时</dt><dd className="mt-1 text-sm font-medium">{formatDuration(result.totalMs)}</dd></div>
              <div><dt className="text-muted">费用</dt><dd className="mt-1 text-sm font-medium">{formatCost(result.cost)}</dd></div>
            </dl>
            <div className="flex-1 p-4">
              <p className="mb-2 text-xs text-muted">Token 输入 / 输出: {formatTokens(result.usage.inputTokens, result.usage.outputTokens)}</p>
              {isOutputTruncated(result.finishReason) && (
                <p className="mb-2 rounded-[14px] bg-warning-soft p-3 text-sm text-warning" role="alert">
                  输出达到本轮 Token 上限，内容可能不完整。已保留当前原文。
                </p>
              )}
              <ModelOutput
                className="max-h-[360px]"
                emptyText={result.error?.message || '暂无输出'}
                structured={result.status === 'succeeded'}
                text={result.text}
              />
            </div>
            <footer className="grid grid-cols-2 gap-3 border-t border-line p-4">
              <Button
                aria-pressed={result.evaluation === 'accurate'}
                className={result.evaluation === 'accurate' ? 'border-accent bg-accent-soft text-accent' : ''}
                icon={<ThumbsUp size={18} />}
                onClick={() => void changeEvaluation(result.model.id, result.evaluation === 'accurate' ? null : 'accurate')}
              >
                准确
              </Button>
              <Button
                aria-pressed={result.evaluation === 'omission'}
                className={result.evaluation === 'omission' ? 'border-warning bg-warning-soft text-warning' : ''}
                icon={<Flag size={18} />}
                onClick={() => void changeEvaluation(result.model.id, result.evaluation === 'omission' ? null : 'omission')}
              >
                有遗漏
              </Button>
            </footer>
          </article>
        ))}
      </section>
    </main>
  );
}
