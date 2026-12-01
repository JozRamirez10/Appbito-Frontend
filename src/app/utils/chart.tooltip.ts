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
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function wrapTooltip(title: string, content: string): string {
  return `<div class="app-tt"><div class="app-tt-head">${escapeHtml(title)}</div>${content}</div>`;
}

export function renderHabitTooltip({ series, dataPointIndex, w }: CustomTooltipContext): string {
  const label =
    w.globals.categoryLabels?.[dataPointIndex] ??
    w.globals.labels?.[dataPointIndex] ??
    '';

  const items: TooltipEntry[] = series
    .map((values, idx) => ({
      name: w.globals.seriesNames[idx] ?? '',
      color: w.globals.colors[idx] ?? '#f43f5e',
      value: values[dataPointIndex] ?? 0,
    }))
    .filter(item => item.value > 0)
    .sort((a, b) => b.value - a.value);

  if (items.length === 0) {
    return wrapTooltip(label, `<div class="app-tt-empty">No activity</div>`);
  }

  const gridClass = items.length > 6 ? 'app-tt-grid is-two-col' : 'app-tt-grid';
  const rows = items
    .map(
      item =>
        `<div class="app-tt-row">
          <span class="app-tt-dot" style="background:${escapeHtml(item.color)}"></span>
          <span class="app-tt-name">${escapeHtml(item.name)}</span>
          <span class="app-tt-val">${item.value}</span>
        </div>`
    )
    .join('');

  return wrapTooltip(label, `<div class="${gridClass}">${rows}</div>`);
}