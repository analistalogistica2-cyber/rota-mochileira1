# Rota Mochileira

Identidade visual: limpa, no estilo dos apps de viagem de referência. Fundo branco, texto quase preto e uma única cor forte, o azul oceano `#0B6BFF`, só nos destaques (botão principal, item ativo, valores e links). Cantos arredondados, linhas claras, Instrument Sans em toda a interface. Os tokens ficam em `src/components/theme.ts`; texto sobre a etiqueta azul clara usa o azul escuro `#0753C9` para passar no contraste WCAG AA.

App de mochileiros para celular (Expo SDK 58 + React Native + Supabase), feito para testar primeiro no Android.

**O que tem na v1**

- **Viagens em grupo**: crie a viagem, adicione a galera (até quem não tem o app) e convide com um código de 6 letras.
- **Rota multi-cidade**: cidades na ordem da viagem com quantas noites em cada uma (Rio 3 → Paraty 2 → Salvador 4). O app mostra o dia de chegada e de saída de cada cidade; ao mudar as noites de uma cidade, as datas dos passeios seguintes e a data de volta andam junto, até sem internet.
- **Destino e datas**: ao criar a viagem, o destino tem sugestões enquanto você digita (destinos de mochilão primeiro, com apelidos como "jeri" e "floripa"). As datas são escolhidas num calendário de ida e volta, com atalhos (próximo fim de semana, feriadão, 1 semana, 15 dias), ou em modo flexível (só o mês e quantas noites).
- **O que conhecer**: escolhido o destino, o app mostra praias, museus, mirantes e outros lugares com foto; os marcados entram no roteiro como "sem dia". Também dá para abrir pelo roteiro.
- **Descobrir no destino**: no roteiro, "Descobrir em Florianópolis" abre praias, onde comer, noite, natureza, cultura e passeios do lugar (dados do OpenStreetMap, os famosos com estrela), com uma dica por categoria. Um toque no + põe no roteiro já no dia escolhido. Fica salvo para ver offline. A busca tenta o OpenStreetMap direto do celular (vários servidores ao mesmo tempo, o primeiro que responde vale), depois a função `discover` do Supabase (cache de 14 dias compartilhado) e, para praias, natureza, cultura e passeios, a Wikipédia.
- **Roteiro por dia**: cada dia da viagem com as paradas em ordem de horário, tipo da parada (passeio, praia, comer, noite, transporte...), foto e link da fonte; dias vazios aparecem como "dia livre" e os lugares salvos ficam em "Sem dia" até ganhar um dia.
- **Gastos em grupo**: quem pagou, divide entre quem, por categoria; o app calcula o saldo de cada um e **quem paga quanto pra quem** (com o menor número de Pix).
- **Mochila**: checklist compartilhado da viagem, com lista básica de mochileiro em um toque.
- **Mapa real**: Google Maps com o roteiro ligado por linha, hostels/voluntariados, sua posição, e "segure o dedo no mapa" para criar uma parada.
- **Explorar (o que ver por aqui)**: igrejas, fortes, museus, praias, mirantes e natureza perto de você, com foto, história e distância a pé, vindos do Wikidata e da Wikipédia (grátis). Cada lugar abre com galeria de fotos, texto e botões "Pôr no roteiro" e "Como chegar". Também aparecem no mapa (pinos verdes, botão "O que ver"). A última busca e as fichas abertas ficam salvas para consultar sem sinal.
- **Hostels perto de mim**: no Mapa, um toque busca hostels (e pousadas, se quiser) reais ao seu redor, com dados do OpenStreetMap — grátis, sem chave. Mova o mapa e use "Buscar hostels nesta área". Dá para salvar no catálogo, pôr no roteiro, abrir contato e ver avaliações. A última busca fica salva para ver offline.
- **Orçamento**: quanto cada um pode gastar na viagem e por dia. O app soma a sua parte em cada gasto, mostra quanto ainda está **livre hoje** e avisa quando passa do combinado. Com destino escolhido, mostra a **diária média de hostel** da cidade (tabela de referência no Supabase) e quanto dá só de hospedagem.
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
2. No **SQL Editor**, rode os arquivos de `supabase/migrations/` em ordem (0001 a 0009). O 0003 cria a pasta de fotos `trip-files` no Storage; o 0005 cria a rota multi-cidade (`trip_legs`); 0006 a 0009 trazem roteiro por dia, preço de hostel e destino com datas flexíveis.
3. Publique as Edge Functions de `supabase/functions/` (`attractions`, `nearby-hostels` e `trip-destination`).
4. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API).
5. Reinicie com `npx expo start -c`.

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
  ideas.tsx              Explorar o destino (destaques e categorias)
  diagnostico.tsx        teste do mapa e das buscas
src/features/trip/       abas da viagem
src/store/data.ts        banco local + fila de envio (zustand + expo-sqlite)
src/store/actions.ts     leituras e ações (criar viagem, gasto, parada…)
src/lib/sync.ts          motor de sincronização com o Supabase
src/lib/balances.ts      cálculo de saldos e acerto de contas
src/lib/legs.ts          datas de cada cidade da rota e o "empurrar datas"
src/lib/stops.ts         roteiro por dia, tipos de parada e horário
src/lib/dates.ts         calendário, atalhos de data e meses da data flexível
src/lib/budget.ts        "livre hoje" e hospedagem estimada
src/lib/destination.ts   sugestões de destino, lugares para conhecer e diária de hostel
src/lib/discover.ts      praias, comer, noite... no destino (Overpass, direto do celular)
src/components/maps.ts   carrega o mapa sem derrubar a tela
src/features/diagnostics/  checagens da tela de teste
supabase/functions/      Edge Functions (atrações, hostels perto, destino, descobrir)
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

## Mapa ou buscas não funcionam

1. Abra **Perfil → Testar mapa e buscas → Começar teste** e veja o que ficou vermelho.
2. **Arquivo .env**: vermelho quer dizer que o `.env` não está na pasta do projeto (ele não vai para o GitHub). Na pasta do projeto rode `copy .env.example .env` (Windows) ou `cp .env.example .env` e depois `npx expo start -c`. O `.env.example` já tem o endereço e a chave pública do projeto `rota-mochileira`:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://ikinrcqnjxqjkdndxqpe.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_hRyEt0lQQbbHHIOT7HK2TA_jWGXUzk2
   ```
3. **Permissão de localização** negada: Ajustes do iPhone → Expo Go → Localização → "Durante o Uso".
4. **OpenStreetMap direto** vermelho com internet boa: os servidores públicos podem estar cheios. O app usa a reserva pelo servidor (linha "OpenStreetMap pelo servidor"); se as duas ficarem vermelhas, tente de novo em alguns minutos.
5. **Mapa não abriu**: a aba mostra a mensagem de erro. Mande um print dela.

## Comandos úteis

```bash
npm run typecheck   # TypeScript
npx expo lint       # lint
npm test            # acerto de contas, hostels, contatos, rota, roteiro por dia, datas, orçamento e descobrir
npm run test:db     # migration da rota num Postgres local (PGlite)
```

## Próximos passos sugeridos

- Mapas offline dentro do app (MapLibre + pacotes de região) — hoje o app mostra as áreas já abertas e manda a navegação para o Google Maps, que permite baixar regiões.
- Realtime do Supabase no lugar da busca a cada 30 s.
- Fotos nos hostels (Supabase Storage) e avaliações.
- Moeda por viagem (já existe o campo `currency`) e conversão para mochilão fora do Brasil.
