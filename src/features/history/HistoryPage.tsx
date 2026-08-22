import {
  ArrowRight,
  ClockCounterClockwise,
  DownloadSimple,
  ImageSquare,
  Trash,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAppServices } from '@/app/services-context';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { PersistedRun } from '@/infrastructure/storage/history-repository';
import { formatDateTime } from '@/lib/format';

export function HistoryPage() {
  const { historyRepository } = useAppServices();
  const [runs, setRuns] = useState<PersistedRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearOpen, setClearOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setRuns(await historyRepository.listRuns());
    } catch {
      setErrorMessage('无法读取当前浏览器中的历史记录');
    } finally {
      setLoading(false);
    }
  }, [historyRepository]);

  useEffect(() => {
    void load();
  }, [load]);

  async function clearHistory(): Promise<void> {
    setBusy(true);
    setErrorMessage(null);
    try {
      await historyRepository.clearHistory();
      setClearOpen(false);
      setStatusMessage('历史记录已清空');
      await load();
    } catch {
      setErrorMessage('清空历史失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  async function exportHistory(): Promise<void> {
    setBusy(true);
    setErrorMessage(null);
    try {
      const json = await historyRepository.exportHistory();
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `vision-model-arena-history-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setStatusMessage('历史记录已导出');
    } catch {
      setErrorMessage('导出历史失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold">历史记录</h1>
          <p className="mt-1 text-sm text-muted">当前浏览器最近 100 次运行，不保留原图</p>
        </div>
        {runs.length > 0 && (
          <div className="flex gap-3">
            <Button disabled={busy} icon={<DownloadSimple size={19} />} onClick={() => void exportHistory()}>
              导出 JSON
            </Button>
            <Button disabled={busy} icon={<Trash size={19} />} variant="danger" onClick={() => setClearOpen(true)}>
              清空历史
            </Button>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[14px] bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
          <span>{errorMessage}</span>
          <Button className="ml-auto" onClick={() => void load()}>重试</Button>
        </div>
      )}
      {statusMessage && <p className="mt-3 text-sm text-muted" role="status">{statusMessage}</p>}

      <section className="mt-7 overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
        {loading ? (
          <div className="grid min-h-52 place-items-center text-muted">正在读取当前浏览器历史...</div>
        ) : errorMessage && runs.length === 0 ? (
          <div className="grid min-h-52 place-items-center px-6 text-center text-muted">历史记录暂时无法显示</div>
        ) : runs.length === 0 ? (
          <div className="grid min-h-56 place-items-center bg-surface-soft px-6 text-center">
            <div>
              <ClockCounterClockwise aria-hidden="true" className="mx-auto text-accent" size={34} />
              <p className="mt-3 font-medium">还没有运行记录</p>
              <p className="mt-1 text-sm text-muted">完成一次多模型比较后会自动保存结果文本</p>
              <Link
                className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-accent bg-accent px-5 font-medium text-white transition-colors hover:border-accent-hover hover:bg-accent-hover"
                to="/"
              >
                开始一次对比
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
            </div>
          </div>
        ) : (
          runs.map((run) => (
            <Link
              className="grid gap-3 border-b border-line px-5 py-5 transition-colors last:border-b-0 hover:bg-surface-soft sm:grid-cols-[150px_minmax(0,1fr)_160px] sm:items-center"
              key={run.id}
              to={`/history/${run.id}`}
            >
              <time className="text-sm text-muted">{formatDateTime(run.createdAt)}</time>
              <div className="min-w-0">
                <p className="truncate font-medium">{run.prompt}</p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted">
                  <ImageSquare size={15} /> 原图未保留
                </p>
              </div>
              <p className="text-sm text-muted sm:text-right">
                {run.modelCount} 个模型，{run.succeededCount} 成功，{run.failedCount} 未成功
              </p>
            </Link>
          ))
        )}
      </section>

      <ConfirmDialog
        danger
        confirmLabel="清空历史"
        description="将删除当前浏览器中的所有运行结果和评价，模型配置与 API Key 会保留。"
        open={clearOpen}
        title="确认清空历史？"
        onCancel={() => setClearOpen(false)}
        onConfirm={() => void clearHistory()}
      />
    </main>
  );
}
