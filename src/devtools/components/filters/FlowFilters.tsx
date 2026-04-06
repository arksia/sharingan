import type { SessionFilterViewModel } from '@/shared/session-view';
import type { UiTranslator } from '@/shared/i18n';

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`filter-chip${active ? ' is-active' : ''}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export function FlowFilters({
  filters,
  translator,
  onChange,
}: {
  filters: SessionFilterViewModel;
  translator: UiTranslator;
  onChange: (next: Partial<SessionFilterViewModel>) => void;
}) {
  return (
    <div className="filter-bar">
      <FilterChip
        active={filters.visibleOnly}
        label={translator.t('sessionView.filter.visibleOnly')}
        onClick={() => onChange({ visibleOnly: !filters.visibleOnly })}
      />
      <FilterChip
        active={filters.includeMotion}
        label={translator.t('sessionView.filter.includeMotion')}
        onClick={() => onChange({ includeMotion: !filters.includeMotion })}
      />
      <FilterChip
        active={filters.includeAsync}
        label={translator.t('sessionView.filter.includeAsync')}
        onClick={() => onChange({ includeAsync: !filters.includeAsync })}
      />
    </div>
  );
}
