# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Seções por data.

## 2026-12-20

### Fixed

- O app abria vazio no celular que tinha dados salvos pela versão de 19/12: o formato salvo tinha outro número de versão e era descartado. Agora dados de qualquer versão são aceitos e completados.

### Changed

- Visual novo: fundo branco, azul oceano (#0B6BFF) só nos destaques, cantos arredondados e Instrument Sans em tudo. A capa em forma de passagem de ônibus virou um cartão de viagem; saiu a fonte de letreiro Big Shoulders Display.
- A tela de nova viagem agora tem destino com sugestões, calendário de ida e volta com atalhos e modo de data flexível (mês + noites).
- O roteiro passa a ser separado por dia, com horário, tipo de parada, foto e fonte; lugares sem data ficam em "Sem dia".

### Added

- "O que conhecer" no destino (com foto) ao criar a viagem e a partir do roteiro.
- "Livre hoje" e diária média de hostel do destino no orçamento.
- Código da Edge Function `trip-destination` e as migrations de 18 e 19/12 (0006 a 0009), recuperados do Supabase.
- Testes de roteiro por dia, datas e orçamento.

- Rota multi-cidade: nova parte "Rota" na viagem, com cidades em ordem, noites em cada uma e dia de chegada e saída.
- Mudar as noites de uma cidade empurra (ou puxa) as datas dos passeios seguintes e a data de volta, offline. Ao diminuir noites, o app avisa quando um passeio ficou num dia que passou a ser da próxima cidade.
- Tabela `trip_legs` com RLS e função `set_leg_nights` no Supabase (`supabase/migrations/0005_rota_multi_cidade.sql`).
- Testes: `tests/legs.test.ts` (lógica do app) e `npm run test:db` (migration num Postgres local com PGlite).
