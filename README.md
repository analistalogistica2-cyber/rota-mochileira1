# Rota Mochileira

Identidade visual: passagem de ônibus de rodoviária e painel de partidas. Papel claro, tinta azul-marinho, amarelo de ônibus de linha e vermelho de carimbo; títulos em Big Shoulders Display e texto em Instrument Sans. Cada viagem aparece como uma passagem (origem e destino em sigla, picote, canhoto com passageiros).

App de mochileiros para celular (Expo SDK 58 + React Native + Supabase), feito para testar primeiro no Android.

**O que tem na v1**

- **Viagens em grupo**: crie a viagem, adicione a galera (até quem não tem o app) e convide com um código de 6 letras.
- **Rota multi-cidade**: cidades na ordem da viagem com quantas noites em cada uma (Rio 3 → Paraty 2 → Salvador 4). O app mostra o dia de chegada e de saída de cada cidade; ao mudar as noites de uma cidade, as datas dos passeios seguintes e a data de volta andam junto, até sem internet.
- **Roteiro**: paradas em ordem, com data, cidade, anotações, "feito", reordenar e botão que abre a navegação no Google Maps.
- **Gastos em grupo**: quem pagou, divide entre quem, por categoria; o app calcula o saldo de cada um e **quem paga quanto pra quem** (com o menor número de Pix).
- **Mochila**: checklist compartilhado da viagem, com lista básica de mochileiro em um toque.
- **Mapa real**: Google Maps com o roteiro ligado por linha, hostels/voluntariados, sua posição, e "segure o dedo no mapa" para criar uma parada.
- **Explorar (o que ver por aqui)**: igrejas, fortes, museus, praias, mirantes e natureza perto de você, com foto, história e distância a pé, vindos do Wikidata e da Wikipédia (grátis). Cada lugar abre com galeria de fotos, texto e botões "Pôr no roteiro" e "Como chegar". Também aparecem no mapa (pinos verdes, botão "O que ver"). A última busca e as fichas abertas ficam salvas para consultar sem sinal.
- **Hostels perto de mim**: no Mapa, um toque busca hostels (e pousadas, se quiser) reais ao seu redor, com dados do OpenStreetMap — grátis, sem chave. Mova o mapa e use "Buscar hostels nesta área". Dá para salvar no catálogo, pôr no roteiro, abrir contato e ver avaliações. A última busca fica salva para ver offline.
- **Orçamento**: quanto cada um pode gastar na viagem e por dia. O app soma a sua parte em cada gasto e avisa quando passa do combinado.
- **Carteira**: fotos de passagens, reservas e documentos, guardadas no celular para abrir sem sinal no embarque. Documento pessoal pode ficar "só eu vejo".
- **Diário**: o que rolou em cada dia, com até 12 fotos por registro, ligado às paradas do roteiro. As fotos abrem em tela cheia e dá para compartilhar.
- **Votação**: enquetes do grupo ("onde passar o réveillon?"), um voto por pessoa, dá para trocar o voto até encerrar.
- **Hostels e voluntariado**: catálogo colaborativo (diária, contato WhatsApp/Instagram/site, o que é a troca), busca por cidade e "+ Roteiro".
- **Offline de verdade**: tudo é salvo primeiro no celular (SQLite). As alterações entram numa fila e sobem sozinhas quando a internet volta; o grupo recebe as novidades a cada 30 s.

Sem Supabase configurado, o app roda em **modo local** (tudo no celular, sem login). Quando você entrar numa conta, as viagens que já existem no celular vão junto.

---

## 1. Rodar no celular (Android)

```bash
npm install
npx expo start
```

Abra o **Expo Go** no Android e leia o QR code. Mapa, localização e banco local funcionam no Expo Go, sem chave do Google.

## 2. Ligar o Supabase (login + grupo online)

1. Crie um projeto em supabase.com.
2. No **SQL Editor**, rode os arquivos de `supabase/migrations/` em ordem (0001 a 0005). O 0003 cria a pasta de fotos `trip-files` no Storage; o 0005 cria a rota multi-cidade (`trip_legs`).

> O projeto `rota-mochileira` no Supabase tem migrations de 19/12 que não estão nesta pasta (roteiro por dia, preço médio de hostel, destino e datas flexíveis). O código dessas funções se perdeu; as colunas continuam no banco e não atrapalham o app.
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API).
4. Reinicie com `npx expo start -c`.

> Por padrão o Supabase exige confirmar o e-mail ao criar conta. Para testar mais rápido: Authentication → Providers → Email → desligue "Confirm email".

## 3. Gerar o APK / publicar

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build -p android --profile preview   # APK para instalar direto
```

Para o mapa funcionar fora do Expo Go, crie uma chave no Google Cloud (ative **Maps SDK for Android**), coloque em `GOOGLE_MAPS_ANDROID_KEY` no `.env` (e nas variáveis de ambiente do projeto no expo.dev) — o `app.config.js` adiciona o plugin do `react-native-maps` sozinho. Restrinja a chave ao pacote `com.rotamochileira.app` + SHA-1 da build.

---

## Estrutura

```
src/app/                 telas (Expo Router)
  (tabs)/explorar.tsx    Explorar (atrações perto)
  attraction.tsx         ficha da atração (fotos, história)
  (tabs)/index.tsx       Viagens
  (tabs)/mapa.tsx        Mapa
  (tabs)/lugares.tsx     Hostels e voluntariado
  (tabs)/perfil.tsx      Conta, sincronização, dicas offline
  trip/[id]/index.tsx    painel da viagem
  trip/[id]/[section].tsx  cada parte da viagem (Rota, Roteiro, Gastos, Diário...)
  new-trip, join-trip, stop-form, expense-form, place-form, login  (modais)
src/features/trip/       abas da viagem
src/store/data.ts        banco local + fila de envio (zustand + expo-sqlite)
src/store/actions.ts     leituras e ações (criar viagem, gasto, parada…)
src/lib/sync.ts          motor de sincronização com o Supabase
src/lib/balances.ts      cálculo de saldos e acerto de contas
src/lib/legs.ts          datas de cada cidade da rota e o "empurrar datas"
supabase/migrations/     tabelas + segurança (RLS) + funções de convite
tests/                   testes da lógica (npm test)
tests/db/                testes das migrations num Postgres local (npm run test:db)
```

## Como a sincronização funciona

- Cada registro recebe um UUID no próprio celular, então dá pra criar tudo offline.
- Toda alteração atualiza a tela na hora e vai para a fila (`outbox`). Várias edições no mesmo item viram um envio só.
- Com internet e logado: envia a fila em ordem → baixa as viagens em que você participa → junta com o que ainda não subiu.
- Conflito: vale a última alteração que chegou ao servidor.
- Rota: mudar as noites de uma cidade gera envios na fila para a cidade, para cada passeio que mudou de data e para a data de volta. A mesma regra existe no banco como `set_leg_nights` (útil para um painel web ou outro cliente); o app usa a versão de `src/lib/legs.ts` para funcionar offline.
- Segurança: só quem é da viagem lê e edita os dados dela (RLS). Só o dono apaga a viagem; os outros podem "sair".

## Segurança

- **Banco (RLS)**: cada pessoa só vê as viagens em que está. Só o dono apaga a viagem, troca o código de convite (painel da viagem → "Gerar código novo") e tira do grupo quem tem conta. Ninguém consegue se passar pelo dono nem ligar a conta de outra pessoa a um participante.
- **Convite**: no máximo 20 tentativas de código por hora por conta (evita adivinhar códigos).
- **Hostels da comunidade**: botão "Denunciar este lugar"; com 3 denúncias ele some para todos. Cada conta cadastra até 30 lugares por dia. Contatos só abrem como WhatsApp, Instagram ou site https, e site desconhecido pede confirmação mostrando o endereço.
- **Buscas** (hostels e atrações): limite por rede (120 e 300 por hora) nas funções do Supabase.
- **Login**: a sessão fica no Keychain do iPhone (expo-secure-store), não no armazenamento comum. Senha nova com 8+ caracteres, letras e números.
- **Textos**: tamanho máximo em todos os campos (no app e no banco).
- **Falta fazer no painel do Supabase** (não dá por código): Authentication → Sign In / Providers → Email → ligar *Leaked password protection* (recusa senhas vazadas) e pôr *Minimum password length* = 8.
- A chave `sb_publishable_...` do `.env` é pública por natureza (vai dentro do app); quem protege os dados é o RLS. Nunca coloque a chave `service_role`/`secret` no app.

## Comandos úteis

```bash
npm run typecheck   # TypeScript
npx expo lint       # lint
npm test            # acerto de contas, hostels, contatos e rota
npm run test:db     # migration da rota num Postgres local (PGlite)
```

## Próximos passos sugeridos

- Mapas offline dentro do app (MapLibre + pacotes de região) — hoje o app mostra as áreas já abertas e manda a navegação para o Google Maps, que permite baixar regiões.
- Realtime do Supabase no lugar da busca a cada 30 s.
- Fotos nos hostels (Supabase Storage) e avaliações.
- Moeda por viagem (já existe o campo `currency`) e conversão para mochilão fora do Brasil.
