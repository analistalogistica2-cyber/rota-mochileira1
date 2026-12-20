/**
 * Identidade "Rodoviária": passagem de ônibus e painel de partidas.
 * Papel claro, tinta azul-marinho, amarelo de ônibus de linha, vermelho de carimbo.
 * Sem degradê, sem vidro, sem sombra: linhas finas de tinta e tipografia de letreiro.
 */
export const colors = {
  paper: '#F3F5F2', // fundo (papel da passagem)
  paperDeep: '#E6EAE6', // faixas, campos
  ink: '#17223B', // texto e linhas fortes
  inkSoft: '#3C4860',
  muted: '#5F6A7D',
  line: '#C9D0D6', // linhas finas
  yellow: '#FFC20E', // amarelo ônibus
  yellowDeep: '#E0A800',
  stamp: '#D1342F', // carimbo / dívida / apagar
  forest: '#2E7D5B', // a receber / concluído
  white: '#FFFFFF',
};

export const fonts = {
  // letreiro (títulos, rotas, códigos, valores grandes)
  sign: 'BigShouldersDisplay_800ExtraBold',
  signBlack: 'BigShouldersDisplay_900Black',
  signMedium: 'BigShouldersDisplay_600SemiBold',
  // texto
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
/** Cantos quase retos: papel cortado, não bolha. */
export const radius = { sm: 4, md: 6, lg: 8 };

export const categoryLabels: Record<string, string> = {
  hospedagem: 'Hospedagem',
  transporte: 'Transporte',
  comida: 'Comida',
  passeios: 'Passeios',
  compras: 'Compras',
  outros: 'Outros',
};

/** Tons de tinta para o gráfico de categorias (variações do azul + amarelo + vermelho). */
export const categoryColors: Record<string, string> = {
  hospedagem: '#17223B',
  transporte: '#FFC20E',
  comida: '#D1342F',
  passeios: '#2E7D5B',
  compras: '#7A8AA8',
  outros: '#C9D0D6',
};

/** Siglas de cidades comuns no mochilão, para a passagem. Fora da lista, usa as 3 primeiras letras. */
const CITY_CODES: Record<string, string> = {
  'sao paulo': 'SAO',
  'rio de janeiro': 'RIO',
  rio: 'RIO',
  salvador: 'SSA',
  'belo horizonte': 'BHZ',
  recife: 'REC',
  fortaleza: 'FOR',
  natal: 'NAT',
  'joao pessoa': 'JPA',
  maceio: 'MCZ',
  aracaju: 'AJU',
  florianopolis: 'FLN',
  curitiba: 'CWB',
  'porto seguro': 'BPS',
  'foz do iguacu': 'IGU',
  brasilia: 'BSB',
  paraty: 'PTY',
  ubatuba: 'UBT',
  lencois: 'LEC',
  itacare: 'ITC',
  'morro de sao paulo': 'MSP',
  'jericoacoara': 'JJD',
};

export function cityCode(name: string | null | undefined): string {
  if (!name) return '···';
  const base = name
    .split(/[-,]/)[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (CITY_CODES[base]) return CITY_CODES[base];
  const letters = base.replace(/[^a-z]/g, '');
  return (letters.slice(0, 3) || '···').toUpperCase();
}

/** Estilo de mapa claro e discreto para o Google Maps (Android). */
export const mapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#eef1ee' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#3c4860' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f3f5f2' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#dfe8df' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#ffe7a3' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#e0a800' }] },
  { featureType: 'transit', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9d6e3' }] },
];
