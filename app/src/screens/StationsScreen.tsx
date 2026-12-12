import { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, ErrorBox, Loading, Notice } from '../components/ui';
import { brl, PRODUCT_LABEL, PRODUCT_ORDER, shortDate } from '../format';
import { colors, space } from '../theme';
import type { CityData, ProductCode, Station } from '../types';

export function StationsScreen({ data, loading }: { data: CityData | null; loading: boolean }) {
  const available = useMemo(
    () => PRODUCT_ORDER.filter((p) => data?.stations.some((s) => s.product === p)),
    [data],
  );
  const [product, setProduct] = useState<ProductCode>('gasoline');
  const current = available.includes(product) ? product : available[0];
  const rows = useMemo(
    () => (data?.stations ?? []).filter((s) => s.product === current).sort((a, b) => a.price - b.price),
    [data, current],
  );

  if (!data && loading) return <Loading />;
  if (!data) return <ErrorBox message="Escolha uma cidade primeiro." />;
  if (available.length === 0)
    return <ErrorBox message="A ANP não pesquisou postos nesta cidade nas últimas 6 semanas." />;

  const openMap = (s: Station) => {
    const q = [s.address, s.district, data.city.name, data.city.state].filter(Boolean).join(', ');
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={{ paddingHorizontal: space(4) }}>
        {available.map((p) => (
          <Chip key={p} label={PRODUCT_LABEL[p]} active={p === current} onPress={() => setProduct(p)} />
        ))}
      </ScrollView>
      <FlatList
        data={rows}
        keyExtractor={(s) => `${s.cnpj}-${s.product}`}
        contentContainerStyle={{ padding: space(4) }}
        ListHeaderComponent={
          <Notice>
            Postos visitados pela pesquisa da ANP nas últimas 6 semanas, do mais barato ao mais caro. Confira a data
            de cada preço: ele pode ter mudado.
          </Notice>
        }
        renderItem={({ item, index }) => (
          <Pressable style={styles.row} onPress={() => openMap(item)} accessibilityRole="button" accessibilityHint="Abre o endereço no mapa">
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {index === 0 ? '★ ' : ''}
                {item.name}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {[item.brand, item.district].filter(Boolean).join(' · ')}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>{item.address}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.price}>{brl(item.price)}</Text>
              <Text style={styles.sub}>em {shortDate(item.collected_on)}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexGrow: 0, paddingTop: space(3) },
  row: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: space(3),
    marginBottom: space(2),
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { color: colors.text, fontSize: 15, fontWeight: '600' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  price: { color: colors.accent, fontSize: 18, fontWeight: '700' },
});
