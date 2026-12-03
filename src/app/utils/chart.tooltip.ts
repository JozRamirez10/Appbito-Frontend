import { getAppTheme } from 'src/app/utils/app.theme';

export interface CustomTooltipContext {
  series: Array<Array<number | null>>;
  dataPointIndex: number;
  w: {
    globals: {
      categoryLabels?: string[];
      labels?: string[];
      seriesNames: string[];
      colors: string[];
    };
  };
}

interface TooltipEntry {
  name: string;
  color: string;
  value: number;
  delta: number | null;
}

const TWO_COL_THRESHOLD = 6;
const EMPTY_ACTIVITY_LABEL = 'No activity';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => HTML_ESCAPE_MAP[char]);
}

function wrapTooltip(title: string, content: string): string {
  return `<div class="app-tt"><div class="app-tt-head">${escapeHtml(title)}</div>${content}</div>`;
}

function formatDelta(delta: number | null): string {
  if (delta === null) return '';
  if (delta === 0) return '<span class="app-tt-delta is-flat">=</span>';

  const sign = delta > 0 ? '+' : '';
  return `<span class="app-tt-delta">${sign}${delta}</span>`;
}

function renderRow(item: TooltipEntry): string {
  return `<div class="app-tt-row">
    <span class="app-tt-dot" style="background:${escapeHtml(item.color)}"></span>
    <span class="app-tt-name">${escapeHtml(item.name)}</span>
    <span class="app-tt-metrics">
      <span class="app-tt-val">${item.value}</span>
      ${formatDelta(item.delta)}
    </span>
  </div>`;
}

export function renderHabitTooltip({ series, dataPointIndex, w }: CustomTooltipContext): string {
  const { categoryLabels, labels, seriesNames, colors } = w.globals;
  const label = categoryLabels?.[dataPointIndex] ?? labels?.[dataPointIndex] ?? '';
  const fallbackColor = getAppTheme().accent;

  const items: TooltipEntry[] = [];

  for (let i = 0; i < series.length; i++) {
    const values = series[i];
    const value = values[dataPointIndex];
    if (typeof value !== 'number' || value <= 0) continue;

    const prev = dataPointIndex > 0 ? values[dataPointIndex - 1] : null;

    items.push({
      name: seriesNames[i] ?? '',
      color: colors[i] ?? fallbackColor,
      value,
      delta: typeof prev === 'number' ? value - prev : null,
    });
  }

  if (items.length === 0) {
    return wrapTooltip(label, `<div class="app-tt-empty">${EMPTY_ACTIVITY_LABEL}</div>`);
  }

  items.sort((a, b) => b.value - a.value);

  const gridClass = items.length > TWO_COL_THRESHOLD ? 'app-tt-grid is-two-col' : 'app-tt-grid';
  const rows = items.map(renderRow).join('');

  return wrapTooltip(label, `<div class="${gridClass}">${rows}</div>`);
}