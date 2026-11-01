import BaseModal from '@/components/BaseModal';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import type { MaintenanceReminder } from '@/database/services';
import {
    getMaintenanceReminders,
    insertExpense,
    updateMaintenanceReminder
} from '@/database/services';
import { logger } from '@/utils/logger';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

type Lembrete = MaintenanceReminder;

export default function ManutencaoScreen() {
  const insets = useSafeAreaInsets();
  const { dados, atualizarDados } = useData();
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Lembrete | null>(null);
  const [custo, setCusto] = useState('');
  const [kmRealizado, setKmRealizado] = useState('');
  const [intervaloNovo, setIntervaloNovo] = useState('');
  const [detalhes, setDetalhes] = useState('');

  const carregarLembretes = async () => {
    try {
      const result = await getMaintenanceReminders();
      setLembretes(result);
    } catch (error) {
      logger.error({ context: 'Manutencao.carregarLembretes', message: 'Falha ao carregar lembretes de manutencao.', error });
      Alert.alert('Erro', 'Nao foi possivel carregar os lembretes de manutencao.');
      setLembretes([]);
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarLembretes();
      if (dados.kmAtual) setKmRealizado(dados.kmAtual.toString());
    }, [dados.kmAtual])
  );

  const abrirModal = (item: Lembrete) => {
    setSelectedItem(item);
    setCusto('');
    setKmRealizado(dados.kmAtual.toString());
    setIntervaloNovo(item.interval_km.toString());
    setDetalhes(item.notes || '');
    setModalVisible(true);
  };

  const confirmarManutencao = async () => {
    if (!selectedItem || !custo || !kmRealizado || !intervaloNovo) {
      Alert.alert("Erro", "Preencha todos os campos obrigatórios.");
      return;
    }

    setLoading(true);
    try {
      const kmNum = parseInt(kmRealizado, 10);
      const custoNum = parseMoney(custo);
      const intervaloNum = parseInt(intervaloNovo, 10);

      await updateMaintenanceReminder(selectedItem.id, kmNum, intervaloNum, detalhes);

      await insertExpense(
        'Manutenção',
        `Manutenção: ${selectedItem.title} (${detalhes})`,
        custoNum,
        new Date().toISOString(),
        false
      );

      Alert.alert("Sucesso! 🔧", "Manutenção registrada!");
      setModalVisible(false);
      await carregarLembretes();
      await atualizarDados();
    } catch (error) {
      logger.error({ context: 'Manutencao.confirmarManutencao', message: 'Falha ao registrar manutenção.', error });
      Alert.alert("Erro", "Falha ao registrar.");
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: { item: Lembrete }) => {
    const proximaTroca = item.last_km + item.interval_km;
    const faltaKm = proximaTroca - dados.kmAtual;
    const progresso = Math.min(100, Math.max(0, ((dados.kmAtual - item.last_km) / item.interval_km) * 100));

    let corBarra = colors.primary;
    let statusText = 'Em dia';

    if (faltaKm <= 0) {
      corBarra = colors.danger;
      statusText = `VENCIDO há ${Math.abs(faltaKm)} Km!`;
    } else if (faltaKm < 1000) {
      corBarra = colors.warning;
      statusText = `Atenção: Faltam ${faltaKm} Km`;
    } else {
      statusText = `Faltam ${faltaKm} Km`;
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderContent}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            {item.notes ? (
              <Text style={styles.cardDetail}>Usando: {item.notes}</Text>
            ) : null}
          </View>
          <TouchableOpacity style={styles.btnAction} onPress={() => abrirModal(item)}>
            <Text style={styles.btnActionText}>REALIZAR</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.progressBg}>
          <View style={[styles.progressFill, { width: `${progresso}%`, backgroundColor: corBarra }]} />
        </View>

        <View style={styles.cardFooter}>
          <Text style={[styles.statusText, { color: corBarra }]}>{statusText}</Text>
          <Text style={styles.metaText}>Próx: {proximaTroca} Km</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Oficina Inteligente</Text>
        <Text style={styles.subtitle}>Controle preventivo do veículo</Text>
      </View>

      <View style={styles.infoBox}>
        <Ionicons name="speedometer-outline" size={24} color={colors.textSecondary} />
        <Text style={styles.infoText}>
          Km Atual: <Text style={styles.infoTextBold}>{dados.kmAtual}</Text>
        </Text>
      </View>

      <FlatList
        data={lembretes}
        keyExtractor={item => item.id.toString()}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
      />

      <BaseModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Registrar Manutenção"
        subtitle={selectedItem?.title}
        position="center"
      >
        <Text style={styles.label}>Valor Pago (R$)</Text>
        <TextInput
          style={styles.input}
          value={custo}
          onChangeText={setCusto}
          keyboardType="numeric"
          placeholder="0,00"
          placeholderTextColor={colors.muted}
          autoFocus
        />

        <Text style={styles.label}>Km no momento da troca</Text>
        <TextInput
          style={styles.input}
          value={kmRealizado}
          onChangeText={setKmRealizado}
          keyboardType="numeric"
        />

        <Text style={styles.label}>Durabilidade (Km da peça/óleo novo)</Text>
        <Text style={styles.helperText}>Ex: Óleo sintético dura 10000, Mineral dura 5000</Text>
        <TextInput
          style={styles.input}
          value={intervaloNovo}
          onChangeText={setIntervaloNovo}
          keyboardType="numeric"
        />

        <Text style={styles.label}>Marca / Modelo / Obs</Text>
        <TextInput
          style={styles.input}
          value={detalhes}
          onChangeText={setDetalhes}
          placeholder="Ex: Óleo 5W30 Shell"
          placeholderTextColor={colors.muted}
        />

        <TouchableOpacity
          style={styles.btnConfirm}
          onPress={confirmarManutencao}
          disabled={loading}
        >
          <Text style={styles.btnConfirmText}>
            {loading ? "SALVANDO..." : "CONFIRMAR TROCA"}
          </Text>
        </TouchableOpacity>
      </BaseModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  header: {
    marginTop: 10,
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  infoText: {
    color: colors.textSecondary,
    marginLeft: 10,
    fontSize: 16,
  },
  infoTextBold: {
    color: colors.text,
    fontWeight: 'bold',
  },
  card: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: 12,
    marginBottom: 15,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 15,
  },
  cardHeaderContent: {
    flex: 1,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
  },
  cardDetail: {
    color: colors.primary,
    fontSize: 12,
    marginTop: 4,
    fontStyle: 'italic',
  },
  btnAction: {
    backgroundColor: colors.inputBackground,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  btnActionText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  progressBg: {
    height: 8,
    backgroundColor: colors.inputBackground,
    borderRadius: 4,
    marginBottom: 10,
  },
  progressFill: {
    height: 8,
    borderRadius: 4,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusText: {
    fontWeight: 'bold',
    fontSize: 14,
  },
  metaText: {
    color: colors.muted,
    fontSize: 12,
  },
  listContent: {
    paddingBottom: 20,
  },
  label: {
    color: colors.textSecondary,
    marginBottom: 5,
    marginTop: 15,
    fontWeight: 'bold',
  },
  helperText: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 5,
  },
  input: {
    backgroundColor: colors.inputBackground,
    color: colors.text,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  btnConfirm: {
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 30,
  },
  btnConfirmText: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
    fontSize: 16,
  },
});
