import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export type FeedbackEvent = 'tap' | 'goal' | 'whistle' | 'card' | 'woodwork' | 'success' | 'warning';

/**
 * Tactile matchday and UI feedback powered by expo-haptics.
 * Respects the user's match feedback toggle and safely no-ops on web.
 */
export function triggerFeedback(kind: FeedbackEvent, enabled = true): void {
  if (!enabled || Platform.OS === 'web') return;
  switch (kind) {
    case 'goal':
    case 'success':
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      break;
    case 'card':
    case 'warning':
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      break;
    case 'woodwork':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      break;
    case 'whistle':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      break;
    case 'tap':
    default:
      void Haptics.selectionAsync().catch(() => {});
      break;
  }
}
