import { CaretDown } from '@phosphor-icons/react';
import { useId, useMemo, useRef, useState } from 'react';

import {
  OFFICIAL_PRICING_UNIT_LABEL,
  type OfficialModelCandidate,
} from '@/core/official-model-catalog';

interface ModelIdComboboxProps {
  candidates: readonly OfficialModelCandidate[];
  describedBy: string | undefined;
  inputRef: (element: HTMLInputElement | null) => void;
  invalid: boolean;
  value: string;
  onBlur: () => void;
  onChange: (value: string) => void;
  onSelectCandidate: (candidate: OfficialModelCandidate) => void;
}

const idKindLabels = {
  model: '精确 ID',
  alias: 'Alias',
  snapshot: 'Snapshot',
} as const;

function formatPrice(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(value);
}

export function ModelIdCombobox({
  candidates,
  describedBy,
  inputRef,
  invalid,
  value,
  onBlur,
  onChange,
  onSelectCandidate,
}: ModelIdComboboxProps) {
  const generatedId = useId();
  const listboxId = `official-models-${generatedId}`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const filteredCandidates = useMemo(() => {
    const query = value.trim().toLocaleLowerCase();
    if (query.length === 0) return candidates;
    return candidates.filter((candidate) =>
      `${candidate.modelId} ${candidate.displayName} ${candidate.family}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [candidates, value]);
  const activeCandidate = filteredCandidates[activeIndex] ?? filteredCandidates[0];

  function selectCandidate(candidate: OfficialModelCandidate): void {
    onChange(candidate.modelId);
    onSelectCandidate(candidate);
    setOpen(false);
    setActiveIndex(0);
  }

  return (
    <div className="relative mt-2" ref={wrapperRef}>
      <input
        ref={inputRef}
        aria-activedescendant={
          open && activeCandidate ? `${listboxId}-${activeCandidate.modelId}` : undefined
        }
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-describedby={describedBy}
        aria-expanded={open && filteredCandidates.length > 0}
        aria-haspopup="listbox"
        aria-invalid={invalid ? 'true' : 'false'}
        autoComplete="off"
        className="min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-soft px-3 pr-11"
        id="model-id"
        role="combobox"
        value={value}
        onBlur={(event) => {
          onBlur();
          if (!wrapperRef.current?.contains(event.relatedTarget)) setOpen(false);
        }}
        onChange={(event) => {
          onChange(event.currentTarget.value);
          setActiveIndex(0);
          setOpen(candidates.length > 0);
        }}
        onFocus={() => setOpen(candidates.length > 0)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            return;
          }
          if (event.key === 'Tab') {
            setOpen(false);
            return;
          }
          if (filteredCandidates.length === 0) return;
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((current) => (current + 1) % filteredCandidates.length);
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex(
              (current) => (current - 1 + filteredCandidates.length) % filteredCandidates.length,
            );
            return;
          }
          if (event.key === 'Enter' && open && activeCandidate) {
            event.preventDefault();
            selectCandidate(activeCandidate);
          }
        }}
      />
      <button
        aria-label={open ? '收起官方模型候选' : '展开官方模型候选'}
        className="absolute right-0 top-0 grid size-11 place-items-center text-muted hover:text-accent"
        tabIndex={-1}
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          setActiveIndex(0);
          setOpen((current) => !current && candidates.length > 0);
        }}
      >
        <CaretDown aria-hidden="true" className={open ? 'rotate-180' : ''} size={17} />
      </button>
      {open && filteredCandidates.length > 0 && (
        <div
          className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-72 overflow-y-auto rounded-[14px] border border-line bg-white p-1 shadow-[var(--shadow-float)]"
          id={listboxId}
          role="listbox"
        >
          {filteredCandidates.map((candidate, index) => (
            <button
              aria-selected={candidate.modelId === activeCandidate?.modelId}
              className={`min-h-11 w-full rounded-[10px] px-3 py-2 text-left hover:bg-accent-soft ${
                index === activeIndex ? 'bg-accent-soft' : ''
              }`}
              id={`${listboxId}-${candidate.modelId}`}
              key={candidate.modelId}
              role="option"
              tabIndex={-1}
              type="button"
              onClick={() => selectCandidate(candidate)}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block break-all text-sm font-medium">{candidate.modelId}</span>
                  <span className="mt-0.5 block text-[11px] font-normal text-muted">
                    {candidate.family} · {idKindLabels[candidate.idKind]}
                  </span>
                </span>
                <span className="shrink-0 text-right text-[10px] font-normal leading-4 text-muted">
                  {candidate.pricing.currency} {formatPrice(candidate.pricing.inputPerMillion)} 输入
                  <br />
                  {candidate.pricing.currency} {formatPrice(candidate.pricing.outputPerMillion)} 输出
                  <br />
                  {OFFICIAL_PRICING_UNIT_LABEL}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      {open && value.trim().length > 0 && filteredCandidates.length === 0 && (
        <p className="absolute inset-x-0 top-[calc(100%+6px)] z-20 rounded-[12px] border border-line bg-white px-3 py-2 text-xs font-normal text-muted shadow-[var(--shadow-float)]">
          未匹配官方目录；仍可保留并保存该自定义模型 ID
        </p>
      )}
    </div>
  );
}
