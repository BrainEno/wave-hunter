/**
 * Pure-SVG Editorial Data Visualization Types.
 */

export type ChartTone = 'accent' | 'ok' | 'warn' | 'danger' | 'info' | 'brass' | 'muted';

export interface DonutSegment {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly tone: ChartTone;
}

export interface BarDatum {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly displayValue?: string;
  readonly tone: ChartTone;
}

export interface RadarAxis {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly max: number;
}
