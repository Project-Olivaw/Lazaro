const { withEntitlementsPlist } = require('expo/config-plugins');

/**
 * Adds the Hotspot Configuration capability to the iOS app.
 *
 * `NEHotspotConfigurationManager.apply` (used by `modules/lazaro-net` to join the
 * robot's `Lazaro-xxxx` access point with one system prompt) fails with
 * "internal error" unless the binary carries
 * `com.apple.developer.networking.HotspotConfiguration = true`.
 *
 * This is NOT the restricted NEHotspotHelper entitlement: any paid Apple Developer
 * team can enable it, and automatic signing adds it to the provisioning profile.
 * A free (Personal Team) account cannot, and the build will fail to sign with it;
 * the app then still works through the manual Settings → Wi-Fi path.
 *
 * It is a plugin because `ios/` is build output: an entitlement ticked in Xcode
 * survives exactly until the next `expo prebuild`.
 */
module.exports = function withHotspotEntitlement(config) {
  return withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.networking.HotspotConfiguration'] = true;
    return cfg;
  });
};
