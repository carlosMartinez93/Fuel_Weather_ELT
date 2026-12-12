import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const REMINDER_ID = 'weekly-prices';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Local weekly reminder (Friday 10:00). The MVP has no server, so there are no
 * push tokens to store: the reminder just invites the user to open the week's prices.
 */
export async function enableWeeklyReminder(cityName: string): Promise<boolean> {
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('weekly', {
      name: 'Resumo semanal',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'Preços da semana',
      body: `Veja se a gasolina e o etanol subiram ou caíram em ${cityName}.`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 6, // 1 = Sunday ... 6 = Friday
      hour: 10,
      minute: 0,
      channelId: 'weekly',
    },
  });
  return true;
}

export async function disableWeeklyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
}
