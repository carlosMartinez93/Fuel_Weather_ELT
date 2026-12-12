import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { api } from '../api';
import { APP_NAME } from '../config';
import { shortDate } from '../format';
import { disableWeeklyReminder, enableWeeklyReminder } from '../notifications';
import { storage } from '../storage';
import { colors, space } from '../theme';
import type { Meta } from '../types';

const REPO_URL = 'https://github.com/carlosMartinez93/Fuel_Weather_ELT';
const PRIVACY_URL = 'https://carlosmartinez93.github.io/Fuel_Weather_ELT/privacy.html';

export function AboutScreen({ cityName }: { cityName: string | null }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [reminder, setReminder] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.meta().then((r) => setMeta(r.data)).catch(() => undefined);
    storage.getReminder().then(setReminder);
  }, []);

  const toggle = async (on: boolean) => {
    setMsg(null);
    if (on) {
      const ok = await enableWeeklyReminder(cityName ?? 'sua cidade');
      if (!ok) {
        setMsg('Permita notificações nas configurações do Android para receber o lembrete.');
        return;
      }
    } else {
      await disableWeeklyReminder();
    }
    setReminder(on);
    storage.setReminder(on);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h}>Lembrete semanal</Text>
            <Text style={styles.p}>Toda sexta às 10h, para ver se o preço subiu ou caiu.</Text>
          </View>
          <Switch value={reminder} onValueChange={toggle} trackColor={{ true: colors.accent }} />
        </View>
        {msg && <Text style={styles.warn}>{msg}</Text>}
      </View>

      <Text style={styles.h}>De onde vêm os preços</Text>
      <Text style={styles.p}>
        Do Levantamento de Preços de Combustíveis da ANP, uma pesquisa semanal feita em uma amostra de postos de cerca
        de 460 cidades. Por isso o app mostra a tendência da cidade e o último preço coletado em cada posto, e não o
        preço em tempo real.
      </Text>
      <Text style={styles.p}>
        Os dados passam por um pipeline aberto (BigQuery e dbt, com testes de qualidade) e são publicados como arquivos
        estáticos duas vezes por semana.
      </Text>
      {meta && (
        <Text style={styles.small}>
          Última coleta disponível: {shortDate(meta.latest_collection, true)} · {meta.n_cities} cidades · atualizado em{' '}
          {shortDate(meta.generated_at, true)}
        </Text>
      )}

      <Text style={styles.h}>Privacidade</Text>
      <Text style={styles.p}>
        Sem cadastro e sem anúncios. A localização, se você permitir, é usada só no aparelho para achar a sua cidade e
        não é enviada a nenhum servidor.
      </Text>

      <Text style={styles.link} onPress={() => Linking.openURL(PRIVACY_URL)}>Política de privacidade</Text>
      <Text style={styles.link} onPress={() => Linking.openURL(REPO_URL)}>Código e pipeline de dados (GitHub)</Text>

      <Text style={styles.small}>
        {APP_NAME} não é um app da ANP nem tem ligação com ela. Os preços podem ter mudado desde a coleta.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(4) },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: space(4), marginBottom: space(4) },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  h: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: space(3), marginBottom: space(1) },
  p: { color: colors.text, fontSize: 14, lineHeight: 21, marginBottom: space(2) },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: space(2) },
  warn: { color: colors.up, fontSize: 13, marginTop: space(2) },
  link: { color: colors.accent, fontSize: 15, marginTop: space(3) },
});
