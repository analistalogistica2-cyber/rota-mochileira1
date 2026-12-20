# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Seções por data.

## 2026-12-20

### Added

- Rota multi-cidade: nova parte "Rota" na viagem, com cidades em ordem, noites em cada uma e dia de chegada e saída.
- Mudar as noites de uma cidade empurra (ou puxa) as datas dos passeios seguintes e a data de volta, offline. Ao diminuir noites, o app avisa quando um passeio ficou num dia que passou a ser da próxima cidade.
- Tabela `trip_legs` com RLS e função `set_leg_nights` no Supabase (`supabase/migrations/0005_rota_multi_cidade.sql`).
- Testes: `tests/legs.test.ts` (lógica do app) e `npm run test:db` (migration num Postgres local com PGlite).
