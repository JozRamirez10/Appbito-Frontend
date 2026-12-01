import { computed, DestroyRef, Directive, effect, ElementRef, inject, Signal, signal, viewChild } from '@angular/core';
import ApexCharts, { ApexAnnotations, ApexAxisChartSeries, ApexOptions } from 'apexcharts';
import { addIcons } from 'ionicons';
import { addOutline, arrowUndoOutline, chevronBackOutline, chevronForwardOutline, handLeftOutline, refreshOutline, removeOutline, todayOutline } from 'ionicons/icons';
import { HabitState } from 'src/app/states/habit.state';
import { renderHabitTooltip } from 'src/app/utils/chart.tooltip';
import { getChartHabitColor, getHabitColor } from 'src/app/utils/habit.colors';

export interface ChartLegendItem {
  id: number;
  name: string;
  color: string;
  total: number;
  hidden: boolean;
}

interface ZoomRange {
  min: number;
  max: number;
}

const CHART_ICONS = {
  chevronBackOutline,
  chevronForwardOutline,
  todayOutline,
  addOutline,
  removeOutline,
  handLeftOutline,
  arrowUndoOutline,
  refreshOutline,
};

const CHART_COLOR_MIX_WEIGHT = 0.45;
const MIN_ZOOM_SPAN = 2;
const MIN_PAN_STEP_PX = 35;
const FALLBACK_ACCENT = '#f43f5e';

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

  readonly currentMarkerLabel: Signal<string | null> = signal(null);

  private readonly habitEntries = computed(() => {
    const habits = this.habitState.habits();
    const series = this.chartSeries();
    const hidden = this.hiddenHabitIds();

    return habits.map((habit, index) => {
      const data = (series[index]?.data as Array<number | null> | undefined) ?? [];
      const total = data.reduce<number>(
        (sum, val) => sum + (typeof val === 'number' ? val : 0),
        0
      );

      return {
        habit,
        serie: series[index],
        chartColor: getChartHabitColor(habit.id, CHART_COLOR_MIX_WEIGHT),
        pillColor: getHabitColor(habit.id),
        total,
        hidden: hidden.has(habit.id),
      };
    });
  });

  private readonly visibleEntries = computed(() =>
    this.habitEntries().filter(entry => !entry.hidden && entry.serie != null)
  );

  readonly legendItems = computed<ChartLegendItem[]>(() =>
    this.habitEntries().map(({ habit, pillColor, total, hidden }) => ({
      id: habit.id,
      name: habit.name,
      color: pillColor,
      total,
      hidden,
    }))
  );

  readonly visibleSeries = computed<ApexAxisChartSeries>(() =>
    this.visibleEntries().map(entry => entry.serie!)
  );

  readonly visibleColors = computed<string[]>(() =>
    this.visibleEntries().map(entry => entry.chartColor)
  );

  readonly isZoomed = computed<boolean>(() => this.zoomRange() !== null);

  readonly canZoomIn = computed<boolean>(
    () => this.getCurrentSpan(this.chartCategories().length) > MIN_ZOOM_SPAN
  );

  readonly canZoomOut = computed<boolean>(() => this.zoomHistory().length > 0);

  readonly canReset = computed<boolean>(
    () => this.zoomRange() !== null || this.hiddenHabitIds().size > 0
  );

  private chartInstance: ApexCharts | null = null;
  private panStartX = 0;

  constructor() {
    addIcons(CHART_ICONS);

    effect(() => {
      const container = this.chartContainer()?.nativeElement;
      const series = this.visibleSeries();
      const colors = this.visibleColors();
      const categories = this.chartCategories();
      const range = this.zoomRange();
      const markerLabel = this.currentMarkerLabel();

      if (!container) {
        this.destroyChart();
        return;
      }

      this.syncChart(container, series, colors, categories, range, markerLabel);
    });

    this.destroyRef.onDestroy(() => this.destroyChart());
  }

  zoomIn(): void {
    const total = this.chartCategories().length;
    if (total <= 3) return;

    const current = this.zoomRange();
    const min = current?.min ?? 1;
    const max = current?.max ?? total;
    const span = max - min;
    if (span <= MIN_ZOOM_SPAN) return;

    const newSpan = Math.max(MIN_ZOOM_SPAN, Math.floor(span * 0.6));
    const center = (min + max) / 2;
    const newMin = Math.max(1, Math.round(center - newSpan / 2));
    const newMax = Math.min(total, newMin + newSpan);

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

  resetChart(): void {
    this.resetZoom();
    this.hiddenHabitIds.set(new Set());
  }

  toggleHabitVisibility(habitId: number): void {
    this.hiddenHabitIds.update(current => {
      const next = new Set(current);
      next.has(habitId) ? next.delete(habitId) : next.add(habitId);
      return next;
    });
  }

  isolateHabit(habitId: number): void {
    const habits = this.habitState.habits();
    if (habits.length <= 1) return;

    const current = this.hiddenHabitIds();
    const isAlreadyIsolated = current.size === habits.length - 1 && !current.has(habitId);

    this.hiddenHabitIds.set(
      isAlreadyIsolated
        ? new Set()
        : new Set(habits.filter(h => h.id !== habitId).map(h => h.id))
    );
  }

  private getCurrentSpan(total: number): number {
    const range = this.zoomRange();
    return range ? range.max - range.min : Math.max(0, total - 1);
  }

  private syncChart(
    container: HTMLDivElement,
    series: ApexAxisChartSeries,
    colors: string[],
    categories: string[],
    range: ZoomRange | null,
    markerLabel: string | null
  ): void {
    if (!this.chartInstance) {
      this.chartInstance = new ApexCharts(
        container,
        this.buildOptions(series, colors, categories, range, markerLabel)
      );
      this.chartInstance.render();
      return;
    }

    this.chartInstance.updateOptions(
      {
        series,
        colors,
        xaxis: { categories, min: range?.min, max: range?.max },
        annotations: this.buildAnnotations(markerLabel),
      },
      false,
      true
    );
  }

  private destroyChart(): void {
    this.chartInstance?.destroy();
    this.chartInstance = null;
  }

  private getAccentColor(): string {
    return (
      getComputedStyle(document.documentElement)
        .getPropertyValue('--app-accent')
        .trim() || FALLBACK_ACCENT
    );
  }

  private buildAnnotations(markerLabel: string | null): ApexAnnotations {
    if (!markerLabel) return { xaxis: [] };

    return {
      xaxis: [
        {
          x: markerLabel,
          borderColor: this.getAccentColor(),
          strokeDashArray: 4,
          opacity: 0.65,
        },
      ],
    };
  }

  private buildOptions(
    series: ApexAxisChartSeries,
    colors: string[],
    categories: string[],
    range: ZoomRange | null,
    markerLabel: string | null
  ): ApexOptions {
    return {
      series,
      colors,
      chart: {
        type: 'area',
        height: 290,
        background: 'transparent',
        fontFamily: 'inherit',
        toolbar: { show: false },
        zoom: { enabled: false },
        animations: { enabled: true, speed: 350 },
      },
      theme: { mode: 'dark' },
      stroke: { curve: 'smooth', width: 2.5 },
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
          foreColor: '#f5f5f5',
          borderRadius: 4,
          padding: 3,
          opacity: 0.85,
          borderWidth: 0,
        },
      },
      markers: {
        size: 4,
        strokeColors: '#1e1e1e',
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
        categories,
        min: range?.min,
        max: range?.max,
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: { style: { colors: '#a3a3a3', fontSize: '11px' } },
      },
      yaxis: {
        min: 0,
        forceNiceScale: true,
        labels: {
          style: { colors: '#737373', fontSize: '11px' },
          formatter: (val: number) => Math.round(val).toString(),
        },
      },
      annotations: this.buildAnnotations(markerLabel),
      tooltip: {
        shared: true,
        intersect: false,
        custom: renderHabitTooltip,
      },
      legend: { show: false },
      responsive: [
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