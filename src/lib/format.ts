export function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null) return '不可用';
  if (milliseconds < 1000) return `${Math.round(milliseconds)}ms`;
  return `${(milliseconds / 1000).toFixed(milliseconds < 10_000 ? 2 : 1)}s`;
}

export function formatTokens(inputTokens: number | null, outputTokens: number | null): string {
  if (inputTokens === null || outputTokens === null) return '不可用';
  return `${inputTokens.toLocaleString()} / ${outputTokens.toLocaleString()}`;
}

export function formatCost(
  cost: { amount: number; currency: string } | null,
): string {
  if (cost === null) return '未配置';
  return `${cost.currency} ${cost.amount.toFixed(cost.amount < 0.01 ? 5 : 3)}`;
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
