import { describe, expect, it } from 'vitest';

import { deniedReason, permissionLabel, wifiJoinPermission } from './permission';

describe('Android AP-join permission', () => {
  it('by API level', () => {
    expect(wifiJoinPermission(null)).toBeNull();
    expect(wifiJoinPermission(28)).toBeNull();
    expect(wifiJoinPermission(29)).toBe('android.permission.ACCESS_FINE_LOCATION');
    expect(wifiJoinPermission(32)).toBe('android.permission.ACCESS_FINE_LOCATION');
    expect(wifiJoinPermission(33)).toBe('android.permission.NEARBY_WIFI_DEVICES');
    expect(wifiJoinPermission(36)).toBe('android.permission.NEARBY_WIFI_DEVICES');
  });

  it('explains a refusal', () => {
    const p = wifiJoinPermission(34)!;
    expect(permissionLabel(p)).toBe('Nearby devices');
    expect(deniedReason(p, 'never_ask_again')).toMatch(/Settings/);
    expect(deniedReason(p, 'denied')).toMatch(/never used for location/);
  });
});
