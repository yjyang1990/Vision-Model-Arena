import {
  CheckCircle,
  CircleNotch,
  Clock,
  Prohibit,
  WarningCircle,
} from '@phosphor-icons/react';

import type { ModelResultStatus } from '@/core/arena/types';

const labels: Record<ModelResultStatus, string> = {
  idle: '等待',
  queued: '排队中',
  connecting: '连接中',
  streaming: '生成中',
  succeeded: '完成',
  failed: '失败',
  timed_out: '已超时',
  cancelled: '已取消',
};

export function StatusBadge({ status }: { status: ModelResultStatus }) {
  const success = status === 'succeeded';
  const running = status === 'queued' || status === 'connecting' || status === 'streaming';
  const warning = status === 'timed_out';
  const Icon = success
    ? CheckCircle
    : running
      ? CircleNotch
      : warning
        ? Clock
        : status === 'cancelled'
          ? Prohibit
          : WarningCircle;
  return (
    <span
      className={
        success
          ? 'inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success'
          : running
            ? 'inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent'
            : warning
              ? 'inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning'
              : 'inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger'
      }
    >
      <Icon aria-hidden="true" className={running ? 'motion-safe:animate-spin' : ''} size={15} />
      {labels[status]}
    </span>
  );
}
