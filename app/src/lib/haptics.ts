import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Every beat of the control loop has a feel: a tap when you press, success when the robot acks,
 * error when it does not. One wrapper so the "haptics off" setting is honoured everywhere.
 */
let enabled = true;
export function setHapticsEnabled(v: boolean) {
  enabled = v;
}
const supported = Platform.OS === 'ios' || Platform.OS === 'android';
function safe(fn: () => Promise<unknown>) {
  if (!enabled || !supported) return;
  void fn().catch(() => {});
}
export const tapFeedback = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const selectionFeedback = () => safe(() => Haptics.selectionAsync());
export const impactHeavy = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
export const warningFeedback = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
export const successFeedback = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const errorFeedback = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
