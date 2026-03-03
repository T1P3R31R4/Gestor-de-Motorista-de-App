import { colors } from '@/constants/AppColors';
import {
  getMaintenanceReminders,
  saveOnboardingAndStart,
} from '@/database/services';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const { width } = Dimensions.get('window');

interface OnboardingProps {
  onComplete: () => void;
}

type LembreteManutencao = { id: number; title: string; last_km: number; interval_km: number; notes: string };

export default function OnboardingScreen({ onComplete }: OnboardingProps) {
  const [abaAtiva, setAbaAtiva] = useState(0);

  const [nome, setNome] = useState('');
  const [modelo, setModelo] = useState('');
  const [placa, setPlaca] = useState('');
  const [ano, setAno] = useState('');
  const [kmAtual, setKmAtual] = useState('');
  const [consumo, setConsumo] = useState('10');

  const [lembretes, setLembretes] = useState<LembreteManutencao[]>([]);
  const [oleoKm, setOleoKm] = useState('');
  const [oleoData, setOleoData] = useState('');
  const [oleoDetalhes, setOleoDetalhes] = useState('');
  const [pneusKm, setPneusKm] = useState('');
  const [pneusData, setPneusData] = useState('');
  const [pneusDetalhes, setPneusDetalhes] = useState('');
  const [correiaKm, setCorreiaKm] = useState('');
  const [correiaData, setCorreiaData] = useState('');
  const [correiaDetalhes, setCorreiaDetalhes] = useState('');

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getMaintenanceReminders().then(setLembretes);
  }, []);

  const handlePular = () => {
    setAbaAtiva(1);
  };

  const handleFinalizar = async () => {
    const kmNum = parseInt(kmAtual, 10) || 0;
    const consumoNum = parseMoney(consumo) || 10;

    setLoading(true);
    try {
      const manutencao: { id: number; lastKm: number; intervalKm: number; notes: string }[] = [];
      const oleo = lembretes.find((l) => l.title.includes('Óleo'));
      const pneus = lembretes.find((l) => l.title.includes('Pneu'));
      const correia = lembretes.find((l) => l.title.includes('Correia'));

      if (oleo && oleoKm) {
        const obs = [oleoData, oleoDetalhes].filter(Boolean).join(' | ');
        manutencao.push({
          id: oleo.id,
          lastKm: parseInt(oleoKm, 10) || 0,
          intervalKm: oleo.interval_km,
          notes: obs || oleo.notes,
        });
      }
      if (pneus && pneusKm) {
        const obs = [pneusData, pneusDetalhes].filter(Boolean).join(' | ');
        manutencao.push({
          id: pneus.id,
          lastKm: parseInt(pneusKm, 10) || 0,
          intervalKm: pneus.interval_km,
          notes: obs || pneus.notes,
        });
      }
      if (correia && correiaKm) {
        const obs = [correiaData, correiaDetalhes].filter(Boolean).join(' | ');
        manutencao.push({
          id: correia.id,
          lastKm: parseInt(correiaKm, 10) || 0,
          intervalKm: correia.interval_km,
          notes: obs || correia.notes,
        });
      }

      await saveOnboardingAndStart({
        driverName: nome || undefined,
        carModel: modelo || undefined,
        carPlate: placa || undefined,
        carYear: ano || undefined,
        kmAtual: kmNum || undefined,
        consumoEstimado: consumoNum || undefined,
        manutencao: manutencao.length ? manutencao : undefined,
      });

      onComplete();
    } catch (error) {
      console.error(error);
      Alert.alert('Erro', 'Não foi possível salvar. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Bem-vindo ao Uber Lucrativo</Text>
        <Text style={styles.subtitle}>Configure seu perfil e veículo</Text>
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, abaAtiva === 0 && styles.tabActive]}
            onPress={() => setAbaAtiva(0)}
          >
            <Text style={[styles.tabText, abaAtiva === 0 && styles.tabTextActive]}>Dados</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, abaAtiva === 1 && styles.tabActive]}
            onPress={() => setAbaAtiva(1)}
          >
            <Text style={[styles.tabText, abaAtiva === 1 && styles.tabTextActive]}>Manutenção</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {abaAtiva === 0 && (
          <View style={styles.slide}>
            <Text style={styles.label}>Seu nome (opcional)</Text>
            <TextInput
              style={styles.input}
              value={nome}
              onChangeText={setNome}
              placeholder="Como podemos te chamar?"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.sectionTitle}>Informações do Veículo</Text>

            <Text style={styles.label}>Modelo</Text>
            <TextInput
              style={styles.input}
              value={modelo}
              onChangeText={setModelo}
              placeholder="Ex: Onix Plus 1.0"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Placa</Text>
            <TextInput
              style={styles.input}
              value={placa}
              onChangeText={(t) => setPlaca(t.toUpperCase())}
              placeholder="ABC-1234"
              placeholderTextColor={colors.muted}
              maxLength={8}
            />

            <Text style={styles.label}>Ano de fabricação</Text>
            <TextInput
              style={styles.input}
              value={ano}
              onChangeText={setAno}
              keyboardType="numeric"
              placeholder="Ex: 2023"
              placeholderTextColor={colors.muted}
              maxLength={4}
            />

            <Text style={styles.label}>Quilometragem atual (Km)</Text>
            <TextInput
              style={styles.input}
              value={kmAtual}
              onChangeText={setKmAtual}
              keyboardType="numeric"
              placeholder="Ex: 45000"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.label}>Consumo médio estimado (Km/L)</Text>
            <TextInput
              style={styles.input}
              value={consumo}
              onChangeText={setConsumo}
              keyboardType="numeric"
              placeholder="Ex: 10.5"
              placeholderTextColor={colors.muted}
            />

            <TouchableOpacity style={styles.btnPular} onPress={handlePular}>
              <Text style={styles.btnPularText}>Pular e ir para Manutenção →</Text>
            </TouchableOpacity>
          </View>
        )}

        {abaAtiva === 1 && (
          <View style={styles.slide}>
            <Text style={styles.sectionTitle}>Última troca de óleo</Text>
            <Text style={styles.label}>Km da troca</Text>
            <TextInput
              style={styles.input}
              value={oleoKm}
              onChangeText={setOleoKm}
              keyboardType="numeric"
              placeholder="Ex: 40000"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Data (opcional)</Text>
            <TextInput
              style={styles.input}
              value={oleoData}
              onChangeText={setOleoData}
              placeholder="Ex: 15/01/2024"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Marca / modelo / obs</Text>
            <TextInput
              style={styles.input}
              value={oleoDetalhes}
              onChangeText={setOleoDetalhes}
              placeholder="Ex: Castrol 5W30"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.sectionTitle}>Rodízio de pneus</Text>
            <Text style={styles.label}>Km do último rodízio</Text>
            <TextInput
              style={styles.input}
              value={pneusKm}
              onChangeText={setPneusKm}
              keyboardType="numeric"
              placeholder="Ex: 40000"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Data (opcional)</Text>
            <TextInput
              style={styles.input}
              value={pneusData}
              onChangeText={setPneusData}
              placeholder="Ex: 15/01/2024"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Detalhes</Text>
            <TextInput
              style={styles.input}
              value={pneusDetalhes}
              onChangeText={setPneusDetalhes}
              placeholder="Obs"
              placeholderTextColor={colors.muted}
            />

            <Text style={styles.sectionTitle}>Correia dentada</Text>
            <Text style={styles.label}>Km da última troca</Text>
            <TextInput
              style={styles.input}
              value={correiaKm}
              onChangeText={setCorreiaKm}
              keyboardType="numeric"
              placeholder="Ex: 30000"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Data (opcional)</Text>
            <TextInput
              style={styles.input}
              value={correiaData}
              onChangeText={setCorreiaData}
              placeholder="Ex: 15/01/2023"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Detalhes</Text>
            <TextInput
              style={styles.input}
              value={correiaDetalhes}
              onChangeText={setCorreiaDetalhes}
              placeholder="Obs"
              placeholderTextColor={colors.muted}
            />
          </View>
        )}

        <TouchableOpacity
          style={styles.btnComecar}
          onPress={handleFinalizar}
          disabled={loading}
        >
          <Ionicons name="checkmark-circle" size={24} color={colors.textOnPrimary} />
          <Text style={styles.btnComecarText}>
            {loading ? 'Salvando...' : 'Começar a utilizar o App'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    padding: 24,
    paddingTop: 48,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: 20,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: colors.inputBackground,
  },
  tabText: {
    color: colors.muted,
    fontWeight: 'bold',
  },
  tabTextActive: {
    color: colors.text,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
  },
  slide: {
    marginBottom: 24,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    marginBottom: 6,
    marginTop: 12,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 24,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  btnPular: {
    marginTop: 24,
    padding: 12,
    alignItems: 'center',
  },
  btnPularText: {
    color: colors.mutedLight,
    fontSize: 14,
  },
  btnComecar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 12,
    gap: 10,
  },
  btnComecarText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: 'bold',
  },
});
