import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api } from './src/api';
import { APP_NAME } from './src/config';
import { AboutScreen } from './src/screens/AboutScreen';
import { CalculatorScreen } from './src/screens/CalculatorScreen';
import { CityPicker } from './src/screens/CityPicker';
import { HomeScreen } from './src/screens/HomeScreen';
import { StationsScreen } from './src/screens/StationsScreen';
import { storage } from './src/storage';
import { colors, space } from './src/theme';
import type { CityData, CitySummary } from './src/types';

type Tab = 'home' | 'calc' | 'stations' | 'about';
const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Preços' },
  { key: 'calc', label: 'Etanol x Gasolina' },
  { key: 'stations', label: 'Postos' },
  { key: 'about', label: 'Sobre' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [slug, setSlug] = useState<string | null>(null);
  const [booted, setBooted] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [data, setData] = useState<CityData | null>(null);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    storage.getCitySlug().then((s) => {
      setSlug(s);
      setPickerOpen(!s);
      setBooted(true);
    });
  }, []);

  const load = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api.city(slug);
      setData(r.data);
      setOffline(r.offline);
    } catch {
      setError('Não consegui carregar os preços. Verifique a internet e tente de novo.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const pick = (city: CitySummary) => {
    setPickerOpen(false);
    if (city.slug !== slug) {
      setData(null);
      setSlug(city.slug);
      storage.setCitySlug(city.slug);
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <Text style={styles.brand}>{APP_NAME}</Text>
          <Pressable onPress={() => setPickerOpen(true)} accessibilityRole="button" accessibilityHint="Trocar de cidade">
            <Text style={styles.city} numberOfLines={1}>
              {data ? `${data.city.name} · ${data.city.state}` : 'Escolher cidade'} ▾
            </Text>
          </Pressable>
        </View>

        <View style={{ flex: 1 }}>
          {booted && tab === 'home' && (
            <HomeScreen data={data} loading={loading} error={error} offline={offline} onRefresh={load} />
          )}
          {tab === 'calc' && <CalculatorScreen data={data} />}
          {tab === 'stations' && <StationsScreen data={data} loading={loading} />}
          {tab === 'about' && <AboutScreen cityName={data?.city.name ?? null} />}
        </View>

        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.key }}
            >
              <Text style={[styles.tabText, tab === t.key && styles.tabActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        <CityPicker visible={pickerOpen} canClose={!!slug} onClose={() => setPickerOpen(false)} onPick={pick} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: space(4), paddingTop: space(2), paddingBottom: space(3), borderBottomWidth: 1, borderBottomColor: colors.border },
  brand: { color: colors.accent, fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  city: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 2 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  tab: { flex: 1, alignItems: 'center', paddingVertical: space(3) },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  tabActive: { color: colors.accent },
});
