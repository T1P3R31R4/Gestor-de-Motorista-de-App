import { StyleSheet, Text, View } from 'react-native';

export default function Manutencao() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Em Breve: Nova Funcionalidade</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121212', justifyContent: 'center', alignItems: 'center' },
  text: { color: '#fff', fontSize: 20 }
});