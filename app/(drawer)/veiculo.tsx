import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
    getVehicleSettings,
    updateVehicleSettings
} from '@/database/services';
import { logger } from '@/utils/logger';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function VeiculoScreen() {
  const { dados, atualizarDados } = useData();
  const [modelo, setModelo] = useState('');
  const [placa, setPlaca] = useState('');
  const [ano, setAno] = useState('');
  const [loading, setLoading] = useState(false);

  const carregarDadosVeiculo = async () => {
    try {
      const settings = await getVehicleSettings();
      if (settings.car_model) setModelo(settings.car_model);
      if (settings.car_plate) setPlaca(settings.car_plate);
      if (settings.car_year) setAno(settings.car_year);
    } catch (error) {
      logger.error({ context: 'Veiculo.carregarDadosVeiculo', message: 'Falha ao carregar dados do veículo.', error });
    }
  };

  useFocusEffect(
    useCallback(() => {
      carregarDadosVeiculo();
    }, [])
  );

  const handleSalvar = async () => {
    setLoading(true);
    try {
      await updateVehicleSettings(modelo, placa, ano);
      await atualizarDados();
      Alert.alert("Sucesso", "Dados do veículo atualizados! 🚘");
    } catch (error) {
      logger.error({ context: 'Veiculo.handleSalvar', message: 'Falha ao salvar dados do veículo.', error });
      Alert.alert("Erro", "Falha ao salvar dados.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>

        <View style={styles.header}>
          <Text style={styles.title}>Meu Veículo</Text>
          <Text style={styles.subtitle}>Mantenha o cadastro atualizado</Text>
        </View>

        {/* Card Visual do Carro */}
        <View style={styles.carCard}>
          <Ionicons name="car-sport" size={80} color={colors.primary} />
          <View style={styles.carInfo}>
            <Text style={styles.carName}>{modelo || "Defina o Modelo"}</Text>
            <Text style={styles.carPlate}>{placa || "AAA-0000"}</Text>
          </View>
        </View>

        {/* Estatísticas Rápidas */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Ionicons name="speedometer-outline" size={24} color={colors.textSecondary} />
            <Text style={styles.statLabel}>Odômetro</Text>
            <Text style={styles.statValue}>{dados.kmAtual} Km</Text>
          </View>
          <View style={styles.statBox}>
            <Ionicons name="flask-outline" size={24} color={colors.textSecondary} />
            <Text style={styles.statLabel}>Consumo Médio</Text>
            <Text style={styles.statValue}>
              {dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} Km/L
            </Text>
          </View>
        </View>

        {/* Formulário */}
        <View style={styles.form}>
          <Text style={styles.label}>Modelo do Carro</Text>
          <TextInput
            style={styles.input}
            value={modelo}
            onChangeText={setModelo}
            placeholder="Ex: Onix Plus 1.0 Turbo"
            placeholderTextColor={colors.muted}
          />

          <Text style={styles.label}>Placa</Text>
          <TextInput
            style={styles.input}
            value={placa}
            onChangeText={(t) => setPlaca(t.toUpperCase())}
            placeholder="Ex: ABC-1234"
            placeholderTextColor={colors.muted}
            maxLength={8}
          />

          <Text style={styles.label}>Ano de Fabricação</Text>
          <TextInput
            style={styles.input}
            value={ano}
            onChangeText={setAno}
            keyboardType="numeric"
            placeholder="Ex: 2023"
            placeholderTextColor={colors.muted}
            maxLength={4}
          />

          <TouchableOpacity style={styles.button} onPress={handleSalvar} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? "SALVANDO..." : "SALVAR ALTERAÇÕES"}</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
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
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  carCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  carInfo: {
    marginLeft: 20,
  },
  carName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: 'bold',
  },
  carPlate: {
    color: colors.textSecondary,
    fontSize: 16,
    marginTop: 5,
    letterSpacing: 1,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  statBox: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  statLabel: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 5,
  },
  statValue: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 2,
  },
  form: {
    gap: 15,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    marginLeft: 5,
  },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 8,
    padding: 15,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
});