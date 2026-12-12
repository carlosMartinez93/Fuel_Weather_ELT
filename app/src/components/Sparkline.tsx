import Svg, { Polyline, Polygon } from 'react-native-svg';
import { colors } from '../theme';
import type { WeekPoint } from '../types';

interface Props {
  series: WeekPoint[];
  width?: number;
  height?: number;
}

/** Median line over a p10-p90 band, for the last weeks. */
export function Sparkline({ series, width = 120, height = 36 }: Props) {
  if (series.length < 2) return null;
  const lo = Math.min(...series.map((p) => p.p10));
  const hi = Math.max(...series.map((p) => p.p90));
  const span = hi - lo || 1;
  const x = (i: number) => (i / (series.length - 1)) * (width - 4) + 2;
  const y = (v: number) => height - 2 - ((v - lo) / span) * (height - 4);
  const line = series.map((p, i) => `${x(i)},${y(p.median)}`).join(' ');
  const band = [
    ...series.map((p, i) => `${x(i)},${y(p.p90)}`),
    ...series.map((p, i) => `${x(i)},${y(p.p10)}`).reverse(),
  ].join(' ');
  return (
    <Svg width={width} height={height} accessibilityLabel="Tendência do preço nas últimas semanas">
      <Polygon points={band} fill={colors.accent} fillOpacity={0.15} />
      <Polyline points={line} fill="none" stroke={colors.accent} strokeWidth={2} />
    </Svg>
  );
}
