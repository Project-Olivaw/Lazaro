const { withAndroidManifest } = require('expo/config-plugins');

/**
 * The two Android permissions whose manifest ATTRIBUTES matter, which
 * `android.permissions` in app.json cannot express:
 *
 * - `NEARBY_WIFI_DEVICES` with `usesPermissionFlags="neverForLocation"` (API 33+).
 *   `WifiNetworkSpecifier` needs it to join `Lazaro-xxxx`; the flag is our
 *   promise that we never derive location from Wi-Fi scans, which is what keeps
 *   Android 13+ from also demanding location.
 * - `ACCESS_FINE_LOCATION` with `maxSdkVersion="32"`. Android 10–12 tie Wi-Fi
 *   network requests to location; from 13 on, the permission above replaces it,
 *   so newer phones are never asked for location at all.
 *
 * Any other copy of either permission (a library's, or app.json's) is replaced, so
 * the regenerated manifest always carries exactly these attributes.
 */
const WANTED = [
  {
    name: 'android.permission.NEARBY_WIFI_DEVICES',
    attrs: { 'android:usesPermissionFlags': 'neverForLocation' },
  },
  {
    name: 'android.permission.ACCESS_FINE_LOCATION',
    attrs: { 'android:maxSdkVersion': '32' },
  },
];

module.exports = function withNetworkPermissions(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const list = (manifest['uses-permission'] = manifest['uses-permission'] || []);
    for (const { name, attrs } of WANTED) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].$ && list[i].$['android:name'] === name) list.splice(i, 1);
      }
      list.push({ $: { 'android:name': name, ...attrs, 'tools:replace': Object.keys(attrs).join(',') } });
    }
    return cfg;
  });
};
