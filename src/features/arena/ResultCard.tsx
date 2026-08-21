import {
  ClipboardText,
  Flag,
  ThumbsUp,
  Prohibit,
  Repeat,
} from '@phosphor-icons/react';

import { ProviderIcon } from '@/components/ProviderIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/Button';
import type { EvaluationValue, ModelResultState } from '@/core/arena/types';
import { formatCost, formatDuration, formatTokens } from '@/lib/format';

interface ResultCardProps {
  result: ModelResultState;
  onCancel: () => void;
  onRetry: () => void;
  onEvaluation: (value: EvaluationValue) => void;
}

export function ResultCard({ result, onCancel, onRetry, onEvaluation }: ResultCardProps) {
  const running =
    result.status === 'queued' ||
    result.status === 'connecting' ||
    result.status === 'streaming';
  const canRetry =
    result.status === 'failed' ||
    result.status === 'timed_out' ||
    result.status === 'cancelled';

  return (
    <article className="flex min-h-[442px] min-w-0 flex-col rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <ProviderIcon provider={result.model.provider} />
          <div className="min-w-0">
            <h3 className="truncate font-semibold">{result.model.displayName}</h3>
            {result.attempt > 1 && <p className="text-xs text-muted">第 {result.attempt} 次尝试</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {!running && !canRetry && (
            <button
              aria-label="复制原文"
              className="relative grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] text-muted transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-accent-soft hover:text-accent"
              title="复制原文"
              type="button"
              onClick={() => void navigator.clipboard.writeText(result.text)}
            >
              <ClipboardText aria-hidden="true" size={19} />
            </button>
          )}
          <StatusBadge status={result.status} />
        </div>
      </header>

      <dl className="mx-4 mt-3 grid grid-cols-3 rounded-[var(--radius-control)] border border-line bg-surface-soft py-2 text-center">
        <div className="border-r border-line px-2">
          <dt className="text-xs text-muted">首响应</dt>
          <dd className="mt-1 font-medium tabular-nums">{formatDuration(result.ttftMs)}</dd>
        </div>
        <div className="border-r border-line px-2">
          <dt className="text-xs text-muted">总耗时</dt>
          <dd className="mt-1 font-medium tabular-nums">{formatDuration(result.totalMs)}</dd>
        </div>
        <div className="px-2">
          <dt className="text-xs text-muted">预估费用</dt>
          <dd className="mt-1 truncate font-medium tabular-nums">{formatCost(result.cost)}</dd>
        </div>
      </dl>
      <p className="mx-4 mt-1 text-[11px] text-muted">耗时为客户端观测</p>

      <div className="flex-1 px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h4 className="text-sm font-semibold">识别内容</h4>
          <span className="truncate text-xs text-muted">
            Token 输入 / 输出: {formatTokens(result.usage.inputTokens, result.usage.outputTokens)}
          </span>
        </div>
        {result.error ? (
          <div className="rounded-[var(--radius-control)] border border-[#f0b6b6] bg-danger-soft p-3 text-sm leading-6 text-danger">
            <p className="font-medium">{result.error.code}</p>
            <p>{result.error.message}</p>
            {result.error.httpStatus !== null && <p>HTTP {result.error.httpStatus}</p>}
          </div>
        ) : (
          <pre className="max-h-[330px] min-h-36 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-ink">
            {result.text || (running ? '正在等待模型返回内容...' : '暂无输出')}
          </pre>
        )}
      </div>

      <footer className="grid grid-cols-2 gap-3 border-t border-line p-3">
        {running ? (
          <Button className="col-span-2" icon={<Prohibit size={19} />} onClick={onCancel}>
            取消该模型
          </Button>
        ) : canRetry ? (
          <Button className="col-span-2" icon={<Repeat size={19} />} onClick={onRetry}>
            使用原快照重试
          </Button>
        ) : (
          <>
            <Button
              aria-pressed={result.evaluation === 'accurate'}
              className={result.evaluation === 'accurate' ? 'border-accent bg-accent-soft text-accent' : ''}
              icon={<ThumbsUp size={19} />}
              onClick={() => onEvaluation(result.evaluation === 'accurate' ? null : 'accurate')}
            >
              准确
            </Button>
            <Button
              aria-pressed={result.evaluation === 'omission'}
              className={result.evaluation === 'omission' ? 'border-warning bg-warning-soft text-warning' : ''}
              icon={<Flag size={19} />}
              onClick={() => onEvaluation(result.evaluation === 'omission' ? null : 'omission')}
            >
              有遗漏
            </Button>
          </>
        )}
      </footer>
    </article>
  );
}
