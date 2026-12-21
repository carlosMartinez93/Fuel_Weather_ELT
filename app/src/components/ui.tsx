import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, space } from '../theme';

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.text}>{message}</Text>
      {onRetry && (
        <Pressable style={styles.button} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.buttonText}>Tentar de novo</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(6) },
  text: { color: colors.text, textAlign: 'center', fontSize: 15 },
  button: { marginTop: space(4), backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: space(5), paddingVertical: space(3) },
  buttonText: { color: colors.bg, fontWeight: '700' },
  notice: { backgroundColor: colors.cardAlt, borderRadius: 10, padding: space(3), marginBottom: space(3) },
  noticeText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: space(3), paddingVertical: space(2), marginRight: space(2) },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontSize: 13 },
  chipTextActive: { color: colors.bg, fontWeight: '700' },
});
