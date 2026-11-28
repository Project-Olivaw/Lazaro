import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  useFonts as usePlexMono,
} from '@expo-google-fonts/ibm-plex-mono';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  useFonts as usePlexSans,
} from '@expo-google-fonts/ibm-plex-sans';

/** Loads the families named in `theme.fonts`. */
export function useAppFonts(): [boolean, Error | null] {
  const [a, ea] = usePlexSans({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
  });
  const [b, eb] = usePlexMono({ IBMPlexMono_400Regular, IBMPlexMono_500Medium });
  return [a && b, ea ?? eb ?? null];
}
