import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../api';
import { ErrorBox, Loading } from '../components/ui';
import { fold } from '../format';
import { colors, space } from '../theme';
import type { CitySummary } from '../types';

interface Props {
  visible: boolean;
  canClose: boolean;
  onClose: () => void;
  onPick: (city: CitySummary) => void;
}

/** Brazilian state names returned by the device geocoder -> UF. */
const UF_BY_NAME: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF',
  'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS',
  'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI',
  'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR',
  'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

export function CityPicker({ visible, canClose, onClose, onPick }: Props) {
  const [cities, setCities] = useState<CitySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api
      .cities()
      .then((r) => setCities(r.data))
      .catch(() => setError('Não consegui baixar a lista de cidades. Verifique a internet.'));
  };

  useEffect(() => {
    if (visible && !cities) load();
  }, [visible]);

  const filtered = useMemo(() => {
    if (!cities) return [];
    const q = fold(query);
    if (!q) return cities;
    return cities.filter((c) => fold(`${c.name} ${c.state}`).includes(q));
  }, [cities, query]);

  const useMyLocation = async () => {
    if (!cities) return;
    setLocMsg(null);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setLocMsg('Sem permissão de localização. Busque a cidade pelo nome.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      const [place] = await Location.reverseGeocodeAsync(pos.coords);
      const name = fold(place?.city ?? place?.subregion ?? '');
      const region = place?.region ?? '';
      const uf = region.length === 2 ? region.toUpperCase() : UF_BY_NAME[fold(region)];
      const match = cities.find((c) => fold(c.name) === name && (!uf || c.state === uf));
      if (match) onPick(match);
      else setLocMsg('A ANP não pesquisa preços na sua cidade. Escolha a cidade mais próxima da lista.');
    } catch {
      setLocMsg('Não consegui descobrir sua cidade. Busque pelo nome.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={canClose ? onClose : () => undefined}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Escolha a cidade</Text>
          {canClose && (
            <Pressable onPress={onClose} accessibilityRole="button">
              <Text style={styles.close}>Fechar</Text>
            </Pressable>
          )}
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar cidade"
          placeholderTextColor={colors.muted}
          style={styles.search}
          autoCorrect={false}
        />
        <Pressable style={styles.locate} onPress={useMyLocation} disabled={!cities || locating} accessibilityRole="button">
          {locating ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.locateText}>Usar minha localização</Text>}
        </Pressable>
        {locMsg && <Text style={styles.msg}>{locMsg}</Text>}
        {error ? (
          <ErrorBox message={error} onRetry={load} />
        ) : !cities ? (
          <Loading />
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(c) => c.slug}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={30}
            renderItem={({ item }) => (
              <Pressable style={styles.row} onPress={() => onPick(item)} accessibilityRole="button">
                <Text style={styles.city}>
                  {item.name} <Text style={styles.uf}>{item.state}</Text>
                </Text>
                <Text style={styles.uf}>{item.n_stations} postos</Text>
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(4) },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space(3) },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  close: { color: colors.accent, fontSize: 15 },
  search: {
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(3),
    fontSize: 16,
  },
  locate: { backgroundColor: colors.accent, borderRadius: 10, padding: space(3), alignItems: 'center', marginTop: space(3) },
  locateText: { color: colors.bg, fontWeight: '700' },
  msg: { color: colors.muted, marginTop: space(2), fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: colors.border },
  city: { color: colors.text, fontSize: 16 },
  uf: { color: colors.muted, fontSize: 13 },
});
