// Configuração dinâmica do Expo para builds EAS (Continuous Native Generation).
// A chave de Google Maps fica no ambiente EAS preview, nunca no repositório.
module.exports = ({ config }) => {
  const googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();

  // Falhar explicitamente no servidor se a variável não for fornecida.
  // No desenvolvimento local, o comando expo config pode rodar sem essa chave.
  if (
    process.env.EAS_BUILD === 'true' &&
    process.env.EAS_BUILD_PLATFORM === 'android' &&
    !googleMapsApiKey
  ) {
    throw new Error(
      'GOOGLE_MAPS_API_KEY ausente no ambiente EAS. Verifique a variável no ambiente preview.'
    );
  }

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []).filter(
        (plugin) =>
          plugin !== 'react-native-maps' &&
          !(Array.isArray(plugin) && plugin[0] === 'react-native-maps')
      ),
      [
        'react-native-maps',
        {
          androidGoogleMapsApiKey: googleMapsApiKey,
        },
      ],
    ],
  };
};
