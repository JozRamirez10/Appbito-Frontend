import { computed, DestroyRef, Directive, effect, ElementRef, inject, Signal, signal, untracked, viewChild } from '@angular/core';
import ApexCharts, { ApexAnnotations, ApexAxisChartSeries, ApexOptions } from 'apexcharts';
import { addIcons } from 'ionicons';
import { addOutline, arrowUndoOutline, chevronBackOutline, chevronForwardOutline, handLeftOutline, refreshOutline, removeOutline, todayOutline } from 'ionicons/icons';
import { UI_HINTS } from 'src/app/constants/constants';
import { HabitState } from 'src/app/states/habit.state';
import { getAppTheme } from 'src/app/utils/app.theme';
import { renderHabitTooltip } from 'src/app/utils/chart.tooltip';
import { getChartHabitColor, getHabitColor } from 'src/app/utils/habit.colors';

export interface ChartLegendItem {
  id: number;
  name: string;
  color: string;
  badge: string;
  hidden: boolean;
}

interface ZoomRange {
  min: number;
  max: number;
}

interface IsolatedAverage {
  value: number;
  color: string;
}

interface ChartRenderState {
  series: ApexAxisChartSeries;
  colors: string[];
  categories: string[];
  range: ZoomRange | null;
  markerLabel: string | null;
  forecastCount: number;
  isolatedAverage: IsolatedAverage | null;
}

const CHART_COLOR_MIX_WEIGHT = 0.45;
const MIN_ZOOM_SPAN = 2;
const MIN_PAN_STEP_PX = 35;

@Directive()
export abstract class BaseHabitChart {

  public readonly habitState = inject(HabitState);
  protected readonly destroyRef = inject(DestroyRef);

  readonly chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  readonly hiddenHabitIds = signal<Set<number>>(new Set());

  private readonly zoomHistory = signal<Array<ZoomRange | null>>([]);
  readonly zoomRange = signal<ZoomRange | null>(null);
  readonly isPanMode = signal<boolean>(false);
  readonly isDragging = signal<boolean>(false);

  abstract readonly chartSeries: Signal<ApexAxisChartSeries>;
  abstract readonly chartCategories: Signal<string[]>;
  abstract reloadData(): void;

  readonly helpHint = UI_HINTS.CHART_LEGEND;
  readonly currentMarkerLabel: Signal<string | null> = signal(null);
  readonly forecastCount: Signal<number> = signal(0);

  private readonly baseHabitEntries = computed(() => {
    const habits = this.habitState.habits();
    const series = this.chartSeries();
    const forecast = this.forecastCount();

    return habits.map((habit, index) => {
      const serie = series[index];
      const data = (serie?.data as Array<number | null> | undefined) ?? [];
      const total = data.reduce<number>(
        (sum, val) => sum + (typeof val === 'number' ? val : 0),
        0
      );
      const closedAverage = this.calculateAverage(data, forecast, null);

      return {
        habit,
        serie,
        data,
        closedAverage,
        chartColor: getChartHabitColor(habit.id, CHART_COLOR_MIX_WEIGHT),
        pillColor: getHabitColor(habit.id),
        badge: this.formatLegendBadge(total, closedAverage),
      };
    });
  });

  private readonly visibleEntries = computed(() => {
    const hidden = this.hiddenHabitIds();
    return this.baseHabitEntries().filter(
      entry => !hidden.has(entry.habit.id) && entry.serie != null
    );
  });

  private readonly isolatedAverage = computed<IsolatedAverage | null>(() => {
    const visible = this.visibleEntries();
    if (visible.length !== 1) return null;

    const entry = visible[0];
    const range = this.zoomRange();
    const value = range
      ? this.calculateAverage(entry.data, this.forecastCount(), range)
      : entry.closedAverage;

    if (value === null || value <= 0) return null;

    return { value, color: entry.pillColor };
  });

  private readonly visibleSeries = computed<ApexAxisChartSeries>(() =>
    this.visibleEntries().map(entry => entry.serie!)
  );

  private readonly visibleColors = computed<string[]>(() =>
    this.visibleEntries().map(entry => entry.chartColor)
  );

  readonly legendItems = computed<ChartLegendItem[]>(() => {
    const hidden = this.hiddenHabitIds();
    return this.baseHabitEntries().map(({ habit, pillColor, badge }) => ({
      id: habit.id,
      name: habit.name,
      color: pillColor,
      badge,
      hidden: hidden.has(habit.id),
    }));
  });

  readonly isZoomed = computed<boolean>(() => this.zoomRange() !== null);

  readonly canZoomIn = computed<boolean>(
    () => this.getCurrentSpan(this.chartCategories().length) > MIN_ZOOM_SPAN
  );

  readonly canZoomOut = computed<boolean>(() => this.zoomHistory().length > 0);

  readonly canReset = computed<boolean>(
    () => this.zoomRange() !== null || this.legendItems().some(item => item.hidden)
  );

  private chartInstance: ApexCharts | null = null;
  private panStartX = 0;

  constructor() {
    addIcons({ chevronBackOutline, chevronForwardOutline, todayOutline, addOutline, removeOutline, 
      handLeftOutline, arrowUndoOutline, refreshOutline,
    });

    effect(() => {
      const container = this.chartContainer()?.nativeElement;
      if (!container) {
        this.destroyChart();
        return;
      }

      const state: ChartRenderState = {
        series: this.visibleSeries(),
        colors: this.visibleColors(),
        categories: this.chartCategories(),
        range: this.zoomRange(),
        markerLabel: this.currentMarkerLabel(),
        forecastCount: this.forecastCount(),
        isolatedAverage: this.isolatedAverage(),
      };

      const animate = !untracked(() => this.isDragging());
      this.syncChart(container, state, animate);
    });

    this.destroyRef.onDestroy(() => this.destroyChart());
  }

  zoomIn(): void {
    const total = this.chartCategories().length;
    const current = this.zoomRange();
    const min = current?.min ?? 1;
    const max = current?.max ?? total;
    const span = max - min;
    if (span <= MIN_ZOOM_SPAN) return;

    const newSpan = Math.max(MIN_ZOOM_SPAN, Math.floor(span * 0.6));
    const center = (min + max) / 2;
    const newMin = Math.max(1, Math.min(total - newSpan, Math.round(center - newSpan / 2)));
    const newMax = newMin + newSpan;

    this.zoomHistory.update(history => [...history, current]);
    this.zoomRange.set({ min: newMin, max: newMax });
  }

  zoomOut(): void {
    const history = this.zoomHistory();
    if (history.length === 0) return;

    const previous = history[history.length - 1];
    this.zoomHistory.set(history.slice(0, -1));
    this.zoomRange.set(previous);

    if (previous === null) {
      this.isPanMode.set(false);
    }
  }

  togglePanMode(): void {
    if (!this.isZoomed()) return;
    this.isPanMode.update(active => !active);
  }

  onPanStart(event: PointerEvent): void {
    const canPan = this.isZoomed() && (this.isPanMode() || event.pointerType === 'touch');
    if (!canPan) return;

    this.isDragging.set(true);
    this.panStartX = event.clientX;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  onPanMove(event: PointerEvent): void {
    if (!this.isDragging()) return;

    const range = this.zoomRange();
    const total = this.chartCategories().length;
    if (!range) return;

    const deltaX = event.clientX - this.panStartX;
    const containerWidth = this.chartContainer()?.nativeElement.clientWidth ?? 300;
    const span = range.max - range.min;
    const stepPx = Math.max(MIN_PAN_STEP_PX, containerWidth / (span + 1));
    if (Math.abs(deltaX) < stepPx) return;

    const shift = deltaX > 0 ? -1 : 1;
    const nextMin = Math.max(1, Math.min(total - span, range.min + shift));
    const nextMax = nextMin + span;

    if (nextMin !== range.min) {
      this.zoomRange.set({ min: nextMin, max: nextMax });
      this.panStartX = event.clientX;
    }
  }

  onPanEnd(): void {
    this.isDragging.set(false);
  }

  protected resetZoom(): void {
    this.zoomHistory.set([]);
    this.zoomRange.set(null);
    this.isPanMode.set(false);
    this.isDragging.set(false);
  }

  protected formatLegendBadge(total: number, _closedAverage: number | null): string {
    return String(total);
  }

  protected formatAverage(value: number): string {
    return String(Number(value.toFixed(1)));
  }

  resetChart(): void {
    this.resetZoom();
    this.hiddenHabitIds.set(new Set());
  }

  toggleHabitVisibility(habitId: number): void {
    this.hiddenHabitIds.update(current => {
      const next = new Set(current);
      if (next.has(habitId)) {
        next.delete(habitId);
      } else {
        next.add(habitId);
      }
      return next;
    });
  }

  isolateHabit(habitId: number): void {
    const habits = this.habitState.habits();
    if (habits.length <= 1) return;

    const current = this.hiddenHabitIds();
    const isAlreadyIsolated = habits.every(h =>
      h.id === habitId ? !current.has(h.id) : current.has(h.id)
    );

    this.hiddenHabitIds.set(
      isAlreadyIsolated
        ? new Set()
        : new Set(habits.filter(h => h.id !== habitId).map(h => h.id))
    );
  }

  private calculateAverage(
    data: Array<number | null>,
    forecastCount: number,
    range: ZoomRange | null
  ): number | null {
    const closedLimit = forecastCount > 0
      ? Math.max(0, data.length - forecastCount)
      : data.length;

    const startIdx = range ? Math.max(0, range.min - 1) : 0;
    const endIdx = range ? Math.min(closedLimit, range.max) : closedLimit;

    if (endIdx <= startIdx) return null;

    const values = data
      .slice(startIdx, endIdx)
      .filter((val): val is number => typeof val === 'number');

    if (values.length === 0) return null;

    const sum = values.reduce((acc, val) => acc + val, 0);
    return sum / values.length;
  }

  private getCurrentSpan(total: number): number {
    const range = this.zoomRange();
    return range ? range.max - range.min : Math.max(0, total - 1);
  }

  private syncChart(
    container: HTMLDivElement,
    state: ChartRenderState,
    animate: boolean
  ): void {
    if (!this.chartInstance) {
      this.chartInstance = new ApexCharts(container, this.buildOptions(state));
      this.chartInstance.render();
      return;
    }

    this.chartInstance.updateOptions(
      {
        series: state.series,
        colors: state.colors,
        xaxis: {
          categories: state.categories,
          min: state.range?.min,
          max: state.range?.max,
        },
        forecastDataPoints: this.buildForecastConfig(state.forecastCount),
        annotations: this.buildAnnotations(state.markerLabel, state.isolatedAverage),
      },
      false,
      animate
    );
  }

  private destroyChart(): void {
    this.chartInstance?.destroy();
    this.chartInstance = null;
  }

  private buildForecastConfig(count: number): ApexOptions['forecastDataPoints'] {
    return {
      count,
      fillOpacity: 0.35,
      strokeWidth: 2,
      dashArray: 4,
    };
  }

  private buildAnnotations(
    markerLabel: string | null,
    isolatedAverage: IsolatedAverage | null
  ): ApexAnnotations {
    const theme = getAppTheme();

    const xaxis = markerLabel
      ? [
          {
            x: markerLabel,
            borderColor: theme.accent,
            strokeDashArray: 4,
            opacity: 0.65,
          },
        ]
      : [];

    const yaxis = isolatedAverage
      ? [
          {
            y: isolatedAverage.value,
            borderColor: isolatedAverage.color,
            strokeDashArray: 4,
            opacity: 0.75,
            label: {
              text: `Avg: ${this.formatAverage(isolatedAverage.value)}`,
              position: 'right',
              offsetX: -6,
              offsetY: -4,
              borderColor: isolatedAverage.color,
              borderWidth: 1,
              borderRadius: 4,
              style: {
                background: theme.surfaceHeader,
                color: theme.textPrimary,
                fontSize: '10px',
                fontWeight: 600,
                padding: { left: 6, right: 6, top: 2, bottom: 2 },
              },
            },
          },
        ]
      : [];

    return { xaxis, yaxis };
  }

  private buildOptions(state: ChartRenderState): ApexOptions {
    const theme = getAppTheme();

    return {
      series: state.series,
      colors: state.colors,
      chart: {
        type: 'area',
        height: 380,
        background: 'transparent',
        fontFamily: 'inherit',
        toolbar: { show: false },
        zoom: { enabled: false },
        animations: { enabled: true, speed: 350 },
      },
      theme: { mode: 'dark' },
      stroke: { curve: 'smooth', width: 2.5 },
      forecastDataPoints: this.buildForecastConfig(state.forecastCount),
      fill: {
        type: 'gradient',
        gradient: {
          shadeIntensity: 0.5,
          opacityFrom: 0.6,
          opacityTo: 0.02,
          stops: [0, 90, 100],
        },
      },
      dataLabels: {
        enabled: true,
        formatter: val => (typeof val === 'number' && val > 0 ? String(Math.round(val)) : ''),
        offsetY: -7,
        style: { fontSize: '10px', fontWeight: 700 },
        background: {
          enabled: true,
          foreColor: theme.textPrimary,
          borderRadius: 4,
          padding: 3,
          opacity: 0.85,
          borderWidth: 0,
        },
      },
      markers: {
        size: 4,
        strokeColors: theme.surfaceHeader,
        strokeWidth: 2,
        hover: { size: 6, sizeOffset: 2 },
      },
      grid: {
        borderColor: 'rgba(255, 255, 255, 0.08)',
        strokeDashArray: 4,
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
        padding: { left: 6, right: 12, top: 8, bottom: 0 },
      },
      xaxis: {
        categories: state.categories,
        min: state.range?.min,
        max: state.range?.max,
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: theme.textMuted, fontSize: '11px' } },
      },
      yaxis: {
        min: 0,
        forceNiceScale: true,
        labels: {
          style: { colors: theme.textDim, fontSize: '11px' },
          formatter: (val: number) => Math.round(val).toString(),
        },
      },
      annotations: this.buildAnnotations(state.markerLabel, state.isolatedAverage),
      tooltip: {
        shared: true,
        intersect: false,
        custom: renderHabitTooltip,
      },
      legend: { show: false },
      responsive: [
        {
          breakpoint: 1024,
          options: {
            chart: { height: 300 },
          },
        },
        {
          breakpoint: 640,
          options: {
            chart: { height: 235 },
            dataLabels: { style: { fontSize: '9px' }, offsetY: -6 },
            markers: { size: 3.5 },
          },
        },
      ],
    };
  }
}