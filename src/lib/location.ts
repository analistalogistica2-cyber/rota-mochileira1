import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

export type Coords = { latitude: number; longitude: number };

/** Pede permissão e devolve a posição atual (usa a última conhecida se o GPS demorar). */
export async function getMyLocation(): Promise<Coords | null> {
  const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    // negada antes: o iPhone não pergunta de novo, só nos Ajustes
    Alert.alert(
      'Localização desligada',
      canAskAgain
        ? 'Permita o acesso à localização para usar sua posição atual.'
        : 'Ative em Ajustes > Expo Go (ou Rota Mochileira) > Localização > "Durante o Uso".',
      canAskAgain ? undefined : [{ text: 'Agora não', style: 'cancel' }, { text: 'Abrir Ajustes', onPress: () => Linking.openSettings() }],
    );
    return null;
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    Alert.alert('GPS desligado', 'Ative os Serviços de Localização em Ajustes > Privacidade e Segurança.');
    return null;
  }
  const last = await Location.getLastKnownPositionAsync();
  try {
    const current = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
    ]);
    const pos = current ?? last;
    return pos ? { latitude: pos.coords.latitude, longitude: pos.coords.longitude } : null;
  } catch {
    return last ? { latitude: last.coords.latitude, longitude: last.coords.longitude } : null;
  }
}

/** Nome da cidade a partir das coordenadas (precisa de internet; falha em silêncio). */
export async function cityFromCoords(c: Coords): Promise<string | null> {
  try {
    const [addr] = await Location.reverseGeocodeAsync(c);
    if (!addr) return null;
    const city = addr.city ?? addr.subregion ?? addr.district;
    return [city, addr.region].filter(Boolean).join(' - ') || null;
  } catch {
    return null;
  }
}

/** Coordenadas a partir de um texto (ex.: "Lençóis, BA"); precisa de internet. */
export async function coordsFromText(text: string): Promise<Coords | null> {
  try {
    const [hit] = await Location.geocodeAsync(text);
    return hit ? { latitude: hit.latitude, longitude: hit.longitude } : null;
  } catch {
    return null;
  }
}
