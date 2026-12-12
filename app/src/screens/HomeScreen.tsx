import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import { PriceCard } from '../components/PriceCard';
import { ErrorBox, Loading, Notice } from '../components/ui';
import { daysAgo, PRODUCT_ORDER, shortDate } from '../format';
import { colors, space } from '../theme';
import type { CityData } from '../types';

interface Props {
  data: CityData | null;
  loading: boolean;
  error: string | null;
  offline: boolean;
  onRefresh: () => void;
}

export function HomeScreen({ data, loading, error, offline, onRefresh }: Props) {
  if (!data && loading) return <Loading />;
  if (!data) return <ErrorBox message={error ?? 'Sem dados para esta cidade.'} onRetry={onRefresh} />;

  const age = daysAgo(data.city.last_collected_on);
  const products = PRODUCT_ORDER.filter((p) => data.products[p]);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      {offline && <Notice>Sem internet. Mostrando os últimos dados salvos no aparelho.</Notice>}
      <Notice>
        Preços da pesquisa semanal da ANP, que visita uma amostra de postos. Última coleta em{' '}
        {shortDate(data.city.last_collected_on, true)}
        {age != null ? ` (há ${age} dias)` : ''}. Não é o preço em tempo real da bomba.
      </Notice>
      {products.length === 0 && <Text style={styles.empty}>Nenhum combustível com dados recentes.</Text>}
      {products.map((p) => (
        <PriceCard key={p} product={p} data={data.products[p]!} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(4) },
  empty: { color: colors.muted, textAlign: 'center', marginTop: space(8) },
});
