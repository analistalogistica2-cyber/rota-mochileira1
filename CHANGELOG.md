# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Seções por data.

## 2026-12-20

### Fixed

- Descobrir e hostels perto falhavam com o OpenStreetMap lento (teste no iPhone: um servidor passou de 20 s, outro estava cheio). Agora a busca usa retângulo em vez de raio (bem mais rápida no servidor), chama o próximo servidor se o primeiro não responder em 4 s e aceita a primeira resposta. Entrou o servidor overpass.kumi.systems.
- Se o OpenStreetMap falhar no celular, o Descobrir pede à nova função `discover` do Supabase, que guarda o resultado por 14 dias para todo mundo; para praias, natureza, cultura e passeios ainda tem a reserva da Wikipédia.
- Mapa em branco: se o mapa não carregar, a aba mostra o motivo, "Tentar de novo" e um botão para abrir o app de mapas do celular. O `react-native-maps` agora é carregado de um jeito que não derruba a tela.
- "Como chegar" que não abria: se o Apple Mapas não abrir, o app tenta o Google Maps no navegador e, se nada abrir, avisa.
- Localização não encontrada: quando a permissão foi negada antes, o app explica e abre os Ajustes; também avisa quando o GPS do celular está desligado.
- Hostels perto não achavam nada: o OpenStreetMap recusa pedidos vindos do Supabase (erros 403 e 406 nos logs de 19/12). A busca agora sai direto do celular e só usa o servidor como reserva.
- O app abria vazio no celular que tinha dados salvos pela versão de 19/12: o formato salvo tinha outro número de versão e era descartado. Agora dados de qualquer versão são aceitos e completados.

### Changed

- Visual novo: fundo branco, azul oceano (#0B6BFF) só nos destaques, cantos arredondados e Instrument Sans em tudo. A capa em forma de passagem de ônibus virou um cartão de viagem; saiu a fonte de letreiro Big Shoulders Display.
- A tela de nova viagem agora tem destino com sugestões, calendário de ida e volta com atalhos e modo de data flexível (mês + noites).
- O roteiro passa a ser separado por dia, com horário, tipo de parada, foto e fonte; lugares sem data ficam em "Sem dia".

### Added

- Descobrir no destino por categoria: no roteiro aparece "Descobrir em {destino}" com Praias, Onde comer, Noite, Natureza, Cultura e Passeios. Cada uma lista lugares reais do OpenStreetMap perto do centro (os mais conhecidos com estrela), com dica da categoria, horário, distância, "Ver no mapa" e "+" para pôr no roteiro escolhendo o dia. A lista fica salva para ver sem internet.
- Tela "Testar mapa e buscas" (Perfil → Algo não funciona?): confere internet, `.env`, servidor, OpenStreetMap (direto e pelo servidor), permissão e GPS, e o app de mapas, e deixa enviar o resultado.
- Edge Function `discover` (`supabase/functions/discover`): Overpass pelo servidor com cache de 14 dias por cidade e categoria, limite de 120 buscas por hora por rede.
- "O que conhecer" no destino (com foto) ao criar a viagem e a partir do roteiro.
- "Livre hoje" e diária média de hostel do destino no orçamento.
- Código da Edge Function `trip-destination` e as migrations de 18 e 19/12 (0006 a 0009), recuperados do Supabase.
- Testes de roteiro por dia, datas e orçamento.

- Rota multi-cidade: nova parte "Rota" na viagem, com cidades em ordem, noites em cada uma e dia de chegada e saída.
- Mudar as noites de uma cidade empurra (ou puxa) as datas dos passeios seguintes e a data de volta, offline. Ao diminuir noites, o app avisa quando um passeio ficou num dia que passou a ser da próxima cidade.
- Tabela `trip_legs` com RLS e função `set_leg_nights` no Supabase (`supabase/migrations/0005_rota_multi_cidade.sql`).
- Testes: `tests/legs.test.ts` (lógica do app) e `npm run test:db` (migration num Postgres local com PGlite).
