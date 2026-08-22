import { Plus } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

import { ProviderIcon } from '@/components/ProviderIcon';
import { Button } from '@/components/ui/Button';
import { getModelReadiness, type ModelConfig } from '@/core/model-config';

interface ModelPickerProps {
  configs: ModelConfig[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onConfigure: (configId: string | null) => void;
}

const panelId = 'model-picker-panel';

export function ModelPicker({
  configs,
  selectedIds,
  onSelectionChange,
  onConfigure,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const readyCount = configs.filter((config) => getModelReadiness(config).ready).length;

  useEffect(() => {
    if (!open) return;

    const closeAndRestoreFocus = () => {
      setOpen(false);
      triggerRef.current?.focus();
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        closeAndRestoreFocus();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeAndRestoreFocus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const openConfiguration = (configId: string | null) => {
    setOpen(false);
    triggerRef.current?.focus();
    onConfigure(configId);
  };

  return (
    <div ref={rootRef} className="relative w-full sm:w-auto">
      <button
        ref={triggerRef}
        aria-controls={panelId}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-white px-5 font-medium transition-colors hover:border-accent hover:text-accent sm:w-auto"
        type="button"
        onClick={() => setOpen((current) => !current)}
      >
        <Plus aria-hidden="true" size={18} />
        添加模型
        <span className="text-xs font-normal text-muted">
          {selectedIds.length} 已选 · {readyCount} 就绪
        </span>
      </button>

      {open && (
        <div
          aria-label="选择比较模型"
          className="absolute inset-x-0 z-10 mt-2 max-h-[min(26rem,60vh)] overflow-y-auto rounded-[18px] border border-line bg-white p-2 shadow-[var(--shadow-float)] sm:left-0 sm:right-auto sm:w-80"
          id={panelId}
          role="dialog"
        >
          {configs.length === 0 ? (
            <div className="px-3 py-4 text-sm text-muted">
              <p>还没有模型配置</p>
              <p className="mt-1 text-xs">新增并测试至少两个视觉模型后即可开始比较。</p>
            </div>
          ) : (
            <div className="space-y-1">
              {configs.map((config) => {
                const readiness = getModelReadiness(config);
                if (readiness.ready) {
                  return (
                    <label
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2 hover:bg-accent-soft"
                      key={config.id}
                    >
                      <input
                        checked={selectedIds.includes(config.id)}
                        type="checkbox"
                        onChange={(event) =>
                          onSelectionChange(
                            event.target.checked
                              ? [...selectedIds, config.id]
                              : selectedIds.filter((id) => id !== config.id),
                          )
                        }
                      />
                      <ProviderIcon provider={config.provider} size="small" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {config.displayName}
                        </span>
                        <span className="text-xs text-success">{readiness.reason}</span>
                      </span>
                    </label>
                  );
                }

                return (
                  <div
                    className="flex min-h-14 items-center gap-3 rounded-[12px] px-3 py-2 hover:bg-surface-soft"
                    key={config.id}
                  >
                    <ProviderIcon provider={config.provider} size="small" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {config.displayName}
                      </span>
                      <span className="block text-xs leading-5 text-warning">{readiness.reason}</span>
                    </span>
                    <Button
                      aria-label={`配置 ${config.displayName}`}
                      className="px-3"
                      size="compact"
                      onClick={() => openConfiguration(config.id)}
                    >
                      配置
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          <Button
            className="mt-2 w-full"
            icon={<Plus aria-hidden="true" size={18} />}
            onClick={() => openConfiguration(null)}
          >
            新增配置
          </Button>
        </div>
      )}
    </div>
  );
}
