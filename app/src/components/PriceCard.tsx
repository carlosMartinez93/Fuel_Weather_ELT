import { StyleSheet, Text, View } from 'react-native';
import { brl, pct, PRODUCT_LABEL, PRODUCT_UNIT, shortDate } from '../format';
import { colors, space } from '../theme';
import type { ProductCode, ProductData } from '../types';
import { Sparkline } from './Sparkline';

export function PriceCard({ product, data }: { product: ProductCode; data: ProductData }) {
  const change = data.change_vs_prev_week;
  const changeColor = change == null || Math.abs(change) < 0.001 ? colors.muted : change > 0 ? colors.up : colors.down;
  return (
    <View style={styles.card}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{PRODUCT_LABEL[product]}</Text>
        <Text style={styles.price}>
          {brl(data.latest.median)}
          <Text style={styles.unit}>{PRODUCT_UNIT[product]}</Text>
        </Text>
        <Text style={styles.range}>
          Faixa típica {brl(data.latest.p10)} a {brl(data.latest.p90)}
        </Text>
        <Text style={styles.meta}>
          Semana de {shortDate(data.latest.week)} · {data.latest.n} postos
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.change, { color: changeColor }]}>{pct(change)}</Text>
        <Text style={styles.meta}>vs. semana anterior</Text>
        <Sparkline series={data.series} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: space(4),
    marginBottom: space(3),
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase' },
  price: { color: colors.text, fontSize: 30, fontWeight: '700', marginTop: space(1) },
  unit: { color: colors.muted, fontSize: 14, fontWeight: '400' },
  range: { color: colors.text, fontSize: 13, marginTop: space(1) },
  meta: { color: colors.muted, fontSize: 11, marginTop: 2 },
  right: { alignItems: 'flex-end', justifyContent: 'space-between', marginLeft: space(2) },
  change: { fontSize: 16, fontWeight: '700' },
});
