import { requireOptionalNativeModule } from 'expo';

import type { JoinErrorCode, LazaroNetEvents, ServiceType } from './LazaroNet.types';

type EventSubscription = { remove(): void };

export type * from './LazaroNet.types';

/**
 * The one native seam for the robot's network: Bonjour/NSD discovery and joining its AP.
 *
 * `requireOptionalNativeModule` resolves to `null` wherever the module is not linked — web,
 * Expo Go, or a build that has not been prebuilt since the module was added. Every call
 * below is then a no-op (or rejects with `UNSUPPORTED`), so callers only branch on
 * `isAvailable()` to decide whether to offer the in-app "Join robot Wi-Fi" button.
 *
 * The robot's AP is `Lazaro-xxxx` (last two MAC bytes), so joining is by SSID PREFIX:
 * `NEHotspotConfiguration(ssidPrefix:)` on iOS, `WifiNetworkSpecifier.setSsidPattern(PREFIX)`
 * on Android (the system sheet lists every matching robot).
 */
type NativeLazaroNet = {
  addListener<K extends keyof LazaroNetEvents>(event: K, listener: LazaroNetEvents[K]): EventSubscription;
  isAvailable(): boolean;
  startBrowse(types: ServiceType[]): void;
  stopBrowse(): void;
  joinNetwork(ssidPrefix: string, passphrase: string): Promise<string>;
  leaveNetwork(ssidPrefix: string): Promise<void>;
};

const native = requireOptionalNativeModule<NativeLazaroNet>('LazaroNet');

export type JoinError = Error & { code: JoinErrorCode };

const JOIN_CODES: readonly JoinErrorCode[] = ['USER_DENIED', 'UNAVAILABLE', 'UNSUPPORTED', 'INVALID', 'INTERNAL'];

function joinError(code: JoinErrorCode, message: string): JoinError {
  return Object.assign(new Error(message), { code });
}

/** Native rejections carry `code`; anything unrecognised is `INTERNAL`. */
function normaliseJoinError(e: unknown): JoinError {
  const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : '';
  const message = e instanceof Error ? e.message : String(e);
  const known = JOIN_CODES.find((c) => c === code);
  return joinError(known ?? 'INTERNAL', message);
}

const noopSubscription = { remove() {} };

export const LazaroNet = {
  isAvailable(): boolean {
    try {
      return native?.isAvailable() ?? false;
    } catch {
      return false;
    }
  },
  startBrowse(types: ServiceType[]): void {
    native?.startBrowse(types);
  },
  stopBrowse(): void {
    native?.stopBrowse();
  },
  /** Resolves with the SSID actually joined (Android names it; iOS echoes the prefix). */
  async joinNetwork(ssidPrefix: string, passphrase: string): Promise<string> {
    if (!native) throw joinError('UNSUPPORTED', 'Joining a network needs a development build on a phone.');
    try {
      return await native.joinNetwork(ssidPrefix, passphrase);
    } catch (e) {
      throw normaliseJoinError(e);
    }
  },
  async leaveNetwork(ssidPrefix: string): Promise<void> {
    if (!native) return;
    await native.leaveNetwork(ssidPrefix);
  },
  addListener<K extends keyof LazaroNetEvents>(event: K, cb: LazaroNetEvents[K]): EventSubscription {
    if (!native) return noopSubscription;
    return native.addListener(event, cb);
  },
};

export default LazaroNet;
