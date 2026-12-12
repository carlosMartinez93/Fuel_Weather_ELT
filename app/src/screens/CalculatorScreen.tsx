import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Notice } from '../components/ui';
import { brl } from '../format';
import { compareFuels, parseDecimal } from '../logic';
import { CarSettings, storage } from '../storage';
import { colors, space } from '../theme';
import type { CityData } from '../types';

function toInput(n: number | undefined): string {
  return n == null ? '' : n.toFixed(2).replace('.', ',');
}

export function CalculatorScreen({ data }: { data: CityData | null }) {
  const [gasPrice, setGasPrice] = useState('');
  const [ethPrice, setEthPrice] = useState('');
  const [car, setCar] = useState<CarSettings | null>(null);

  // Prefill with this week's city medians; the user can type the price at their pump.
  useEffect(() => {
    setGasPrice(toInput(data?.products.gasoline?.latest.median));
    setEthPrice(toInput(data?.products.ethanol?.latest.median));
  }, [data?.city.slug, data?.products.gasoline?.latest.median, data?.products.ethanol?.latest.median]);

  useEffect(() => {
    storage.getCar().then(setCar);
  }, []);

  const updateCar = (patch: Partial<CarSettings>) => {
    if (!car) return;
    const next = { ...car, ...patch };
    setCar(next);
    storage.setCar(next);
  };

  const result = useMemo(() => {
    if (!car) return null;
    return compareFuels({
      gasolinePrice: parseDecimal(gasPrice),
      ethanolPrice: parseDecimal(ethPrice),
      gasolineKmPerL: parseDecimal(car.gasolineKmPerL),
      ethanolKmPerL: parseDecimal(car.ethanolKmPerL),
      kmPerMonth: parseDecimal(car.kmPerMonth),
    });
  }, [gasPrice, ethPrice, car]);

  const verdict =
    result?.best === 'ethanol' ? 'Etanol compensa' : result?.best === 'gasoline' ? 'Gasolina compensa' : 'Empate';

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.section}>Preço na bomba (R$/L)</Text>
        <View style={styles.row}>
          <Field label="Gasolina" value={gasPrice} onChange={setGasPrice} />
          <Field label="Etanol" value={ethPrice} onChange={setEthPrice} />
        </View>
        <Text style={styles.hint}>Começa com a mediana da sua cidade nesta semana. Troque pelo preço do posto.</Text>

        <Text style={styles.section}>Seu carro (km por litro)</Text>
        {car && (
          <>
            <View style={styles.row}>
              <Field label="Com gasolina" value={car.gasolineKmPerL} onChange={(v) => updateCar({ gasolineKmPerL: v })} />
              <Field label="Com etanol" value={car.ethanolKmPerL} onChange={(v) => updateCar({ ethanolKmPerL: v })} />
            </View>
            <View style={styles.row}>
              <Field label="Km por mês" value={car.kmPerMonth} onChange={(v) => updateCar({ kmPerMonth: v })} />
              <View style={{ flex: 1 }} />
            </View>
          </>
        )}

        {result ? (
          <View style={styles.result}>
            <Text style={styles.verdict}>{verdict}</Text>
            <Text style={styles.line}>
              Gasolina: {brl(result.gasolineCostPerKm, 3)} por km · Etanol: {brl(result.ethanolCostPerKm, 3)} por km
            </Text>
            {result.best !== 'tie' && result.monthlySaving > 0 && (
              <Text style={styles.line}>Economia de cerca de {brl(result.monthlySaving)} por mês.</Text>
            )}
            <Text style={styles.line}>
              No seu carro, o etanol compensa abaixo de {(result.breakEvenRatio * 100).toFixed(0)}% do preço da gasolina.
              Hoje está em {(result.priceRatio * 100).toFixed(0)}%.
            </Text>
          </View>
        ) : (
          <Notice>Preencha os preços e o consumo com números maiores que zero.</Notice>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        style={styles.input}
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space(4) },
  section: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: space(3), marginBottom: space(2) },
  row: { flexDirection: 'row', gap: space(3), marginBottom: space(2) },
  field: { flex: 1 },
  label: { color: colors.muted, fontSize: 12, marginBottom: space(1) },
  input: {
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space(3),
    paddingVertical: space(3),
    fontSize: 18,
  },
  hint: { color: colors.muted, fontSize: 12 },
  result: { backgroundColor: colors.card, borderRadius: 14, padding: space(4), marginTop: space(4), borderWidth: 1, borderColor: colors.accent },
  verdict: { color: colors.accent, fontSize: 24, fontWeight: '800', marginBottom: space(2) },
  line: { color: colors.text, fontSize: 14, marginTop: space(1), lineHeight: 20 },
});
