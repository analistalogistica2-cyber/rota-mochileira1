/**
 * Visual limpo de app de viagem: fundo branco, texto quase preto e uma cor forte
 * (azul oceano) só nos destaques: botão principal, item ativo, valores e links.
 * Cantos arredondados, linhas claras, sem degradê, sem vidro, sem neon.
 */
export const colors = {
  paper: '#FFFFFF', // fundo
  paperDeep: '#F3F4F6', // faixas, campos, toque
  ink: '#111827', // texto principal
  inkSoft: '#374151',
  muted: '#6B7280',
  line: '#E5E7EB', // bordas e divisórias
  accent: '#0B6BFF', // azul oceano: o único destaque
  accentDeep: '#0753C9', // azul pressionado
  accentSoft: '#E8F0FF', // fundo de etiqueta azul (texto em cima: accentDeep, por contraste)
  onAccent: '#FFFFFF', // texto sobre o azul
  stamp: '#DC2626', // dívida / apagar / alerta
  forest: '#047857', // a receber / concluído
  white: '#FFFFFF',
};

export const fonts = {
  // títulos e números (antes era a fonte de letreiro; agora a mesma família do texto, em negrito)
  sign: 'InstrumentSans_700Bold',
  signBlack: 'InstrumentSans_700Bold',
  signMedium: 'InstrumentSans_600SemiBold',
  // texto
  regular: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semibold: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

export const categoryLabels: Record<string, string> = {
  hospedagem: 'Hospedagem',
  transporte: 'Transporte',
  comida: 'Comida',
  passeios: 'Passeios',
  compras: 'Compras',
  outros: 'Outros',
};

/** Tons de tinta para o gráfico de categorias (variações do azul + amarelo + vermelho). */
/** Cores do gráfico de categorias: tons de azul + neutros, para o azul seguir sendo o destaque. */
export const categoryColors: Record<string, string> = {
  hospedagem: '#0B6BFF',
  transporte: '#5B9BFF',
  comida: '#0A3D91',
  passeios: '#9CC2FF',
  compras: '#6B7280',
  outros: '#D1D5DB',
};

/** Siglas de cidades comuns no mochilão (usadas na rota multi-cidade). Fora da lista, usa as 3 primeiras letras. */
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
  { elementType: 'geometry', stylers: [{ color: '#f3f4f6' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#374151' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#e3efe5' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#dbe8ff' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#9cc2ff' }] },
  { featureType: 'transit', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#cfe0f5' }] },
];
