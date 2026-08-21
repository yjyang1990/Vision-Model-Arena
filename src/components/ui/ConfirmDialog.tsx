import { useEffect } from 'react';
import { WarningCircle } from '@phosphor-icons/react';

import { Button } from '@/components/ui/Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/35 px-4" role="presentation">
      <section
        aria-describedby="confirm-description"
        aria-labelledby="confirm-title"
        aria-modal="true"
        className="w-full max-w-md rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-[0_20px_70px_rgb(35_55_85_/_0.24)]"
        role="alertdialog"
      >
        <div className="flex gap-3">
          <WarningCircle aria-hidden="true" className="mt-0.5 shrink-0 text-warning" size={24} />
          <div>
            <h2 className="text-lg font-semibold" id="confirm-title">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted" id="confirm-description">
              {description}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button autoFocus onClick={onCancel}>
            取消
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}
