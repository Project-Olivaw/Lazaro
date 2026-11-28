import { useState } from 'react';
import { View } from 'react-native';

import { useSettings } from '@/features/settings/store';
import { Button } from '@/ui/Button';
import { Press } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useTheme } from '@/ui/ThemeProvider';
import { AP_IP, MDNS_HOST } from '../../robot/logic/types';
import { connect } from '../controller';
import { parseHost } from '../logic/host';

const EXAMPLES = [
  { host: MDNS_HOST, hint: 'home Wi-Fi' },
  { host: AP_IP, hint: 'its own Wi-Fi' },
  { host: 'localhost:8080', hint: 'simulator' },
];

/** Type an address: an IP, `lazaro.local`, or `<mac-ip>:8080` for `lazaro sim-server`. */
export function ManualEntry() {
  const t = useTheme();
  const last = useSettings((s) => s.prefs.lastManualHost);
  const setPref = useSettings((s) => s.setPref);
  const [text, setText] = useState(last);
  const [error, setError] = useState<string | null>(null);

  const go = (input: string) => {
    const r = parseHost(input);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    setText(r.host);
    setPref('lastManualHost', r.host);
    connect({ host: r.host });
  };

  return (
    <View style={{ gap: t.spacing.sm }}>
      <TextField
        label="Address"
        value={text}
        onChangeText={(v) => {
          setText(v);
          if (error) setError(null);
        }}
        placeholder="192.168.1.40 · lazaro.local · 192.168.1.12:8080"
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={() => go(text)}
        error={error}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
        {EXAMPLES.map((e) => (
          <Press
            key={e.host}
            accessibilityRole="button"
            accessibilityLabel={`Use ${e.host} (${e.hint})`}
            onPress={() => {
              setText(e.host);
              setError(null);
            }}
            style={{
              paddingHorizontal: t.spacing.sm,
              paddingVertical: t.spacing.xs,
              borderRadius: t.radii.pill,
              borderWidth: t.sizes.line,
              borderColor: t.colors.border,
              backgroundColor: t.colors.surfaceAlt,
            }}
          >
            <Text variant="mono" color="textMuted">
              {e.host} · {e.hint}
            </Text>
          </Press>
        ))}
      </View>
      <Button label="Connect" onPress={() => go(text)} disabled={!text.trim()} />
    </View>
  );
}
