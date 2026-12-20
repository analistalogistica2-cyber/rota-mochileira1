export type DateMode = 'fixed' | 'flexible';

export type Trip = {
  id: string;
  name: string;
  start_date: string | null; // YYYY-MM-DD
  end_date: string | null;
  /** Destino principal escolhido na busca (com sugestões). */
  destination_name: string | null;
  destination_lat: number | null;
  destination_lng: number | null;
  /** 'flexible' = ainda sem data: só o mês (flex_month, dia 1) e quantas noites. */
  date_mode: DateMode;
  flex_month: string | null;
  flex_nights: number | null;
  currency: string;
  invite_code: string;
  owner_id: string | null; // null enquanto o usuário não tem conta (modo local)
  budget_total: number | null;
  budget_daily: number | null;
  updated_at: string;
};

export type Member = {
  id: string;
  trip_id: string;
  user_id: string | null; // LOCAL_USER = "eu" antes de logar; null = participante sem conta
  name: string;
  updated_at: string;
};

export type StopKind = 'passeio' | 'comer' | 'museu' | 'praia' | 'natureza' | 'transporte' | 'hospedagem' | 'noite' | 'outro';

export type Stop = {
  id: string;
  trip_id: string;
  title: string;
  city: string | null;
  /** null = lugar salvo "sem dia" */
  date: string | null;
  /** HH:MM, opcional */
  time: string | null;
  kind: StopKind;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  /** Foto e fonte (Wikipédia, OpenStreetMap...) quando a parada veio das sugestões. Só https. */
  photo_url: string | null;
  source_url: string | null;
  source_label: string | null;
  position: number;
  done: boolean;
  updated_at: string;
};

/** Uma cidade da rota multi-cidade. As datas saem da data de ida + noites das cidades anteriores (src/lib/legs.ts). */
export type TripLeg = {
  id: string;
  trip_id: string;
  city: string;
  lat: number | null;
  lng: number | null;
  nights: number;
  position: number;
  created_at: string;
  updated_at: string;
};

export type ExpenseCategory = 'hospedagem' | 'transporte' | 'comida' | 'passeios' | 'compras' | 'outros';

export type Expense = {
  id: string;
  trip_id: string;
  description: string;
  amount: number;
  category: ExpenseCategory;
  paid_by: string; // member id
  split_between: string[]; // member ids
  date: string;
  updated_at: string;
};

export type PackingItem = {
  id: string;
  trip_id: string;
  name: string;
  category: string;
  checked: boolean;
  updated_at: string;
};

export type PlaceType = 'hostel' | 'voluntariado';

export type Place = {
  id: string;
  type: PlaceType;
  name: string;
  city: string;
  price: number | null;
  contact: string | null;
  description: string | null;
  lat: number | null;
  lng: number | null;
  created_by: string | null;
  updated_at: string;
};

export type DocumentKind = 'passagem' | 'reserva' | 'documento' | 'outro';

export type TripDocument = {
  id: string;
  trip_id: string;
  owner_id: string | null;
  kind: DocumentKind;
  title: string;
  date: string | null;
  notes: string | null;
  photo: string | null; // chave no Storage (e nome do arquivo local)
  private: boolean;
  updated_at: string;
};

export type JournalEntry = {
  id: string;
  trip_id: string;
  author_id: string | null; // member id
  stop_id: string | null;
  date: string;
  text: string | null;
  photos: string[];
  updated_at: string;
};

export type PollOption = { id: string; text: string };

export type Poll = {
  id: string;
  trip_id: string;
  question: string;
  options: PollOption[];
  created_by: string | null; // member id
  closed: boolean;
  updated_at: string;
};

export type PollVote = {
  id: string;
  poll_id: string;
  trip_id: string;
  member_id: string;
  option_id: string;
  updated_at: string;
};

export type Tables = {
  trips: Trip;
  trip_members: Member;
  trip_legs: TripLeg;
  stops: Stop;
  expenses: Expense;
  packing_items: PackingItem;
  places: Place;
  documents: TripDocument;
  journal_entries: JournalEntry;
  polls: Poll;
  poll_votes: PollVote;
};

export type TableName = keyof Tables;

export const TABLES: TableName[] = [
  'trips',
  'trip_members',
  'trip_legs',
  'stops',
  'expenses',
  'packing_items',
  'places',
  'documents',
  'journal_entries',
  'polls',
  'poll_votes',
];

/** Marca o "eu" nos participantes antes de existir uma conta. Trocado pelo id real ao logar. */
export const LOCAL_USER = '__local_user__';

/** Partes da viagem, cada uma com sua tela. */
export type Section = 'rota' | 'roteiro' | 'gastos' | 'diario' | 'votacao' | 'carteira' | 'mochila' | 'grupo';
