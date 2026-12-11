export interface BarChartItem {
  label: string;
  sublabel?: string;
  value: number;
  secondaryValue?: number;
  formattedValue?: string;
  sharePct?: number;
  color?: string;
}

export interface TrendPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  formattedValue?: string;
}
