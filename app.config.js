// Lê o app.json e adiciona a chave do Google Maps só se ela existir no .env.
// No Expo Go o mapa funciona sem chave; ela só é necessária para gerar o APK/AAB (eas build).
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (!key) return config;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', { androidGoogleMapsApiKey: key }]],
  };
};
