import { Alert, Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';

import { permissionLabel, wifiJoinPermission, type JoinPermission, type PermissionAnswer } from './logic/permission';

function sdkInt(): number | null {
  if (Platform.OS !== 'android') return null;
  return typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version);
}

export const requiredJoinPermission = (): JoinPermission | null => wifiJoinPermission(sdkInt());

/** One-button explainer, then the OS dialog (house rule: a sheet before an OS prompt says Continue). */
function explain(p: JoinPermission): Promise<void> {
  return new Promise((resolve) =>
    Alert.alert(
      `${permissionLabel(p)} for the robot’s Wi-Fi`,
      'Android asks for this before an app may join a device’s network. Lázaro uses it only to join Lazaro-xxxx — never for location.',
      [{ text: 'Continue', onPress: () => resolve() }],
      { cancelable: false },
    ),
  );
}

/** Ensures the join permission, asking at the point of use. Not Android → granted. */
export async function ensureJoinPermission(): Promise<{ answer: PermissionAnswer; permission: JoinPermission | null }> {
  const p = requiredJoinPermission();
  if (!p) return { answer: 'granted', permission: null };
  const perm = p as Permission;
  try {
    if (await PermissionsAndroid.check(perm)) return { answer: 'granted', permission: p };
    await explain(p);
    const r = await PermissionsAndroid.request(perm);
    const answer: PermissionAnswer =
      r === PermissionsAndroid.RESULTS.GRANTED
        ? 'granted'
        : r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
          ? 'never_ask_again'
          : 'denied';
    return { answer, permission: p };
  } catch {
    return { answer: 'denied', permission: p };
  }
}

export function openAppSettings() {
  void Linking.openSettings().catch(() => {});
}
