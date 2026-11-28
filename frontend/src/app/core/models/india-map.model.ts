export interface StateLabelDef {
  text: string;
  fullName: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  isSmall: boolean;
  hasLeaderLine: boolean;
  leaderTarget?: [number, number] | null;
}

export interface StateMapFeature {
  code: string;
  name: string;
  slug: string;
  type: string;
  region: string;
  d: string;
  centroid: [number, number];
  label: StateLabelDef;
}

export interface IndiaMapDataset {
  viewBox: string;
  width: number;
  height: number;
  outlinePath: string;
  states: StateMapFeature[];
}

export type MetricType = 'revenue' | 'orders' | 'customers' | 'profit' | 'units';
