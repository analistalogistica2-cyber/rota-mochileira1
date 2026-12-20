import { Alert, Linking } from 'react-native';

import type { SafeLink } from './contact';

/** Abre um contato. Site desconhecido: mostra o endereço e pede confirmação antes. */
export function openContact(link: SafeLink) {
  if (link.trusted) {
    Linking.openURL(link.url).catch(() => Alert.alert('Não abriu', 'Não foi possível abrir esse contato.'));
    return;
  }
  Alert.alert(
    'Abrir site externo?',
    `Você vai sair do app para:\n${link.host}\n\nEsse contato foi cadastrado por outra pessoa. Não passe senha nem pague nada por links que você não conhece.`,
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Abrir', onPress: () => Linking.openURL(link.url).catch(() => undefined) },
    ],
  );
}
