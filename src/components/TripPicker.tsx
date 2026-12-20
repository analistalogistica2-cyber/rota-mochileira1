import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';

import { useTrips } from '@/store/actions';

import { colors, radius } from './theme';
import { Button, Title } from './ui';

/**
 * Escolher a viagem para pôr um lugar no roteiro.
 * Com uma viagem só, nem abre: chama direto. Sem viagem, avisa.
 */
export function useTripChooser(onChoose: (tripId: string, tripName: string) => void) {
  const trips = useTrips();
  return (open: () => void) => {
    if (trips.length === 0) return Alert.alert('Nenhuma viagem', 'Crie uma viagem na aba Viagens primeiro.');
    if (trips.length === 1) return onChoose(trips[0].id, trips[0].name);
    open();
  };
}

export function TripPicker({ visible, onClose, onChoose }: { visible: boolean; onClose: () => void; onChoose: (tripId: string, tripName: string) => void }) {
  const trips = useTrips();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={styles.sheet}>
          <Title>Em qual viagem?</Title>
          {trips.map((t) => (
            <Button
              key={t.id}
              title={t.name}
              variant="ghost"
              onPress={() => {
                onClose();
                onChoose(t.id, t.name);
              }}
            />
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(23,34,59,0.45)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.lg, padding: 18, gap: 10 },
});
