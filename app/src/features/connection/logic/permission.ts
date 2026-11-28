/**
 * The runtime permission joining the robot's AP needs on Android (`WifiNetworkSpecifier`):
 * `NEARBY_WIFI_DEVICES` from API 33 (declared `neverForLocation`), fine location on API 29–32,
 * nothing below 29 (the module refuses: needs Android 10+) or on iOS (NEHotspotConfiguration
 * shows its own prompt). Manifest attributes come from `plugins/withNetworkPermissions.js`.
 */

export type JoinPermission = 'android.permission.NEARBY_WIFI_DEVICES' | 'android.permission.ACCESS_FINE_LOCATION';
export type PermissionAnswer = 'granted' | 'denied' | 'never_ask_again';

export function wifiJoinPermission(sdk: number | null): JoinPermission | null {
  if (sdk === null || !Number.isFinite(sdk) || sdk < 29) return null;
  return sdk >= 33 ? 'android.permission.NEARBY_WIFI_DEVICES' : 'android.permission.ACCESS_FINE_LOCATION';
}

export function permissionLabel(p: JoinPermission): string {
  return p === 'android.permission.NEARBY_WIFI_DEVICES' ? 'Nearby devices' : 'Location';
}

/** What a refusal means for the join, in words. */
export function deniedReason(p: JoinPermission, answer: Exclude<PermissionAnswer, 'granted'>): string {
  const name = permissionLabel(p);
  return answer === 'never_ask_again'
    ? `${name} is off for Lázaro, so it can’t join the robot’s Wi-Fi. Turn it on in Settings → Apps → Lázaro → Permissions.`
    : `Lázaro needs ${name} to join the robot’s Wi-Fi (it is never used for location).`;
}
