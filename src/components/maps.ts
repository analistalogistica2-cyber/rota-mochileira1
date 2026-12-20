/**
 * Carrega o react-native-maps sem derrubar o app: se o módulo nativo faltar ou não bater
 * com o Expo Go, a aba Mapa mostra o erro (ErrorBoundary) em vez de ficar em branco.
 * Um `import` normal falharia antes de qualquer tela poder mostrar o motivo.
 */
type MapsModule = typeof import('react-native-maps');

let maps: MapsModule | null = null;
let mapsLoadError: string | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  maps = require('react-native-maps') as MapsModule;
  if (!maps?.default) throw new Error('react-native-maps não exportou o MapView');
} catch (e) {
  maps = null;
  mapsLoadError = e instanceof Error ? e.message : String(e);
}

export { maps, mapsLoadError };
