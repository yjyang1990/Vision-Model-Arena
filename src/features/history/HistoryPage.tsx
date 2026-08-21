import {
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

  const load = useCallback(async () => {
    setLoading(true);
    setRuns(await historyRepository.listRuns());
    setLoading(false);
  }, [historyRepository]);

  useEffect(() => {
    void load();
  }, [load]);

  async function clearHistory(): Promise<void> {
    await historyRepository.clearHistory();
    setClearOpen(false);
    await load();
  }

  async function exportHistory(): Promise<void> {
    const json = await historyRepository.exportHistory();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vision-model-arena-history-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold">历史记录</h1>
          <p className="mt-1 text-sm text-muted">当前浏览器最近 100 次运行，不保留原图</p>
        </div>
        <div className="flex gap-3">
          <Button disabled={runs.length === 0} icon={<DownloadSimple size={19} />} onClick={() => void exportHistory()}>
            导出 JSON
          </Button>
          <Button disabled={runs.length === 0} icon={<Trash size={19} />} variant="danger" onClick={() => setClearOpen(true)}>
            清空历史
          </Button>
        </div>
      </div>

      <section className="mt-7 overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
        {loading ? (
          <div className="grid min-h-52 place-items-center text-muted">正在读取当前浏览器历史...</div>
        ) : runs.length === 0 ? (
          <div className="grid min-h-56 place-items-center bg-surface-soft px-6 text-center">
            <div>
              <ClockCounterClockwise className="mx-auto text-accent" size={34} />
              <p className="mt-3 font-medium">还没有运行记录</p>
              <p className="mt-1 text-sm text-muted">完成一次多模型比较后会自动保存结果文本</p>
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
