import {
  ClipboardText,
  Flag,
  ThumbsUp,
  Prohibit,
  Repeat,
} from '@phosphor-icons/react';
import { useState } from 'react';

import { ModelOutput } from '@/components/ModelOutput';
import { ProviderIcon } from '@/components/ProviderIcon';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/Button';
import {
  isOutputTruncated,
  type EvaluationValue,
  type ModelResultState,
} from '@/core/arena/types';
import { formatCost, formatDuration, formatTokens } from '@/lib/format';

interface ResultCardProps {
  result: ModelResultState;
  onCancel: () => void;
  onRetry: () => void;
  onEvaluation: (value: EvaluationValue) => void;
}

export function ResultCard({ result, onCancel, onRetry, onEvaluation }: ResultCardProps) {
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const running =
    result.status === 'queued' ||
    result.status === 'connecting' ||
    result.status === 'streaming';
  const canRetry =
    result.status === 'failed' ||
    result.status === 'timed_out' ||
    result.status === 'cancelled';
  const truncated = isOutputTruncated(result.finishReason);

  async function copyResult(): Promise<void> {
    try {
      await navigator.clipboard.writeText(result.text);
      setCopyMessage('原文已复制');
    } catch {
      setCopyMessage('复制失败，请手动选择原文');
    }
  }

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
          {!running && result.text.length > 0 && (
            <button
              aria-label="复制原文"
              className="relative grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors before:absolute before:-inset-1 before:content-[''] hover:bg-accent-soft hover:text-accent"
              title="复制原文"
              type="button"
              onClick={() => void copyResult()}
            >
              <ClipboardText aria-hidden="true" size={19} />
            </button>
          )}
          <StatusBadge status={result.status} />
        </div>
      </header>

      <dl className="mx-4 mt-3 grid grid-cols-3 rounded-[14px] bg-surface-soft py-2.5 text-center">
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
        {copyMessage && <p className="mb-2 text-xs text-muted" role="status">{copyMessage}</p>}
        {truncated && (
          <div className="mb-2 rounded-[14px] border border-warning/30 bg-warning-soft p-3 text-sm leading-6 text-warning" role="alert">
            输出达到本轮 Token 上限，内容可能不完整。已保留当前原文。
          </div>
        )}
        {result.error ? (
          <div className="rounded-[14px] border border-[#f1c2c6] bg-danger-soft p-3 text-sm leading-6 text-danger" role="alert">
            <p className="font-medium">{result.error.code}</p>
            <p>{result.error.message}</p>
            {result.error.httpStatus !== null && <p>HTTP {result.error.httpStatus}</p>}
          </div>
        ) : (
          <ModelOutput
            className="max-h-[330px] min-h-36"
            emptyText={running ? '正在等待模型返回内容...' : '暂无输出'}
            structured={result.status === 'succeeded'}
            text={result.text}
          />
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
