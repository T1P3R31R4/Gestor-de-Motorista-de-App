import DashboardCard from '@/components/DashboardCard';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import {
  getMaintenanceReminders,
  MaintenanceReminder,
} from '@/database/services';
import { computeMaintenanceForecast } from '@/utils/maintenanceForecast';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const HORAS_DIA_LIMITE = 12;

function formatHoursToHuman(totalHours: number): string {
  if (!Number.isFinite(totalHours) || totalHours <= 0) return '0h 00m';
  const h = Math.floor(totalHours);
  const m = Math.round((totalHours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

// ============================================================
// Dashboard de PASSEIO (veículo particular)
// ============================================================
function DashboardPasseio() {
  const router = useRouter();
  const { dados, veiculoAtivo, atualizarDados } = useData();
  const [alertasManutencao, setAlertasManutencao] = useState<MaintenanceReminder[]>([]);

  useFocusEffect(
    useCallback(() => {
      void atualizarDados();
      getMaintenanceReminders(veiculoAtivo?.id)
        .then((reminders) => {
          const kmAtual = dados.kmAtual || veiculoAtivo?.km_atual || 0;
          const proximas = reminders.filter((r) => {
            const forecast = computeMaintenanceForecast({
              lastKm: r.last_km,
              intervalKm: r.interval_km,
              kmAtual,
              lastDate: r.last_date,
              intervalDays: r.interval_days ?? 0,
            });
            return (
              (forecast.remainingKm !== null && forecast.remainingKm <= 2000) ||
              (forecast.remainingDays !== null && forecast.remainingDays <= 30) ||
              forecast.status !== 'ok'
            );
          });
          setAlertasManutencao(proximas);
        })
        .catch(() => {});
    }, [atualizarDados, dados.kmAtual, veiculoAtivo])
  );

  const custoMes = (dados.gastosCarro + dados.gastosPessoais).toFixed(2);
  const insets = useSafeAreaInsets();

  return (
    <ScrollView style={stylesPasseio.container} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
      <StatusBar barStyle="light-content" />

      <View style={stylesPasseio.header}>
        <Text style={stylesPasseio.greeting}>
          {veiculoAtivo?.car_model ?? 'Meu Veículo'}
        </Text>
        <Text style={stylesPasseio.sub}>Dashboard de Passeio</Text>
      </View>

      {/* Saúde do veículo */}
      <View style={stylesPasseio.card}>
        <View style={stylesPasseio.cardHeader}>
          <Ionicons name="heart-outline" size={20} color={colors.primary} />
          <Text style={stylesPasseio.cardTitle}>Saúde do Veículo</Text>
        </View>
        <View style={stylesPasseio.statRow}>
          <View style={stylesPasseio.statItem}>
            <Ionicons name="speedometer-outline" size={22} color={colors.textSecondary} />
            <Text style={stylesPasseio.statLabel}>Odômetro</Text>
            <Text style={stylesPasseio.statValue}>
              {(dados.kmAtual || veiculoAtivo?.km_atual || 0).toLocaleString('pt-BR')} km
            </Text>
          </View>
          <View style={stylesPasseio.statItem}>
            <Ionicons name="flask-outline" size={22} color={colors.textSecondary} />
            <Text style={stylesPasseio.statLabel}>Consumo</Text>
            <Text style={stylesPasseio.statValue}>
              {dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} Km/L
            </Text>
          </View>
        </View>
      </View>

      {/* Alertas de manutenção */}
      {alertasManutencao.length > 0 && (
        <View style={[stylesPasseio.card, { borderColor: colors.warning, borderWidth: 1 }]}>
          <View style={stylesPasseio.cardHeader}>
            <Ionicons name="warning-outline" size={20} color={colors.warning} />
            <Text style={[stylesPasseio.cardTitle, { color: colors.warning }]}>Manutenções Próximas</Text>
          </View>
          {alertasManutencao.slice(0, 3).map((r) => (
            <Text key={r.id} style={stylesPasseio.alertItem}>
              • {r.title}
            </Text>
          ))}
          <TouchableOpacity onPress={() => router.push('/manutencao')} style={stylesPasseio.linkBtn}>
            <Text style={stylesPasseio.linkText}>Ver manutenções →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Gastos do mês */}
      <View style={stylesPasseio.card}>
        <View style={stylesPasseio.cardHeader}>
          <Ionicons name="wallet-outline" size={20} color={colors.danger} />
          <Text style={stylesPasseio.cardTitle}>Gastos do Mês</Text>
        </View>
        <View style={stylesPasseio.grid}>
          <DashboardCard title="Combustível" value={dados.gastosCarro.toFixed(2)} unit="R$" alertColor={colors.warning} />
          <DashboardCard title="Despesas" value={dados.gastosPessoais.toFixed(2)} unit="R$" alertColor={colors.danger} />
          <DashboardCard
            title="Total Mês"
            value={custoMes}
            unit="R$"
            alertColor={dados.gastosCarro + dados.gastosPessoais > 0 ? colors.danger : colors.muted}
          />
          <DashboardCard title="Custo/Km" value={dados.custoPrevisto.toFixed(2)} unit="R$/km" alertColor={colors.primary} />
        </View>
      </View>

      {/* Ações rápidas */}
      <View style={stylesPasseio.actionsRow}>
        <TouchableOpacity
          style={[stylesPasseio.actionBtn, { backgroundColor: colors.warning }]}
          onPress={() => router.push('/abastecer')}
        >
          <Ionicons name="color-fill" size={22} color={colors.textOnPrimary} />
          <Text style={stylesPasseio.actionBtnText}>ABASTECER</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[stylesPasseio.actionBtn, { backgroundColor: colors.accentBlue }]}
          onPress={() => router.push('/despesas')}
        >
          <Ionicons name="wallet" size={22} color={colors.text} />
          <Text style={[stylesPasseio.actionBtnText, { color: colors.text }]}>DESPESAS</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const stylesPasseio = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 20 },
  header: { marginTop: 8, marginBottom: 16 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: 'bold' },
  sub: { color: colors.textSecondary, fontSize: 14 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
  statRow: { flexDirection: 'row', justifyContent: 'space-around' },
  statItem: { alignItems: 'center', gap: 4 },
  statLabel: { color: colors.muted, fontSize: 12 },
  statValue: { color: colors.primary, fontSize: 16, fontWeight: 'bold' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  alertItem: { color: colors.warning, fontSize: 14, marginVertical: 2 },
  linkBtn: { marginTop: 8 },
  linkText: { color: colors.primary, fontWeight: 'bold', fontSize: 13 },
  actionsRow: { flexDirection: 'row', gap: 12 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  actionBtnText: { color: colors.textOnPrimary, fontWeight: 'bold', fontSize: 15 },
});

// ============================================================
// Dashboard de TRABALHO (motorista de app)
// ============================================================
function DashboardTrabalho() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dados, getCustoPorKm, turnoAbertoId, atualizarDados } = useData();
  const [nomeMotorista, setNomeMotorista] = useState('');

  useFocusEffect(
    useCallback(() => {
      import('@/database/services').then(({ getAllSettings }) => {
        getAllSettings().then((s) => setNomeMotorista(s['driver_name'] || ''));
      });
      void atualizarDados();
    }, [atualizarDados])
  );

  const custoKm = getCustoPorKm ? getCustoPorKm() : '0.00';
  const progressoMeta = dados.metaMensal > 0 ? dados.faturamento / dados.metaMensal : 0;
  const porcentagemMeta = Math.min(100, Math.round(progressoMeta * 100));
  const horasHoje = Math.max(dados.horasTrabalhadasHojeDecimal || 0, 0);
  const horasHojePct = (horasHoje / HORAS_DIA_LIMITE) * 100;
  const horasHojePctClamped = Math.min(100, Math.round(horasHojePct));
  const horasExcedidas = Math.max(horasHoje - HORAS_DIA_LIMITE, 0);
  const barraHorasColor = horasExcedidas > 0 ? colors.danger : colors.primary;

  const getCorCusto = () => {
    const valor = parseFloat(custoKm);
    if (valor > 1.0) return colors.danger;
    if (valor > 0.7) return colors.warning;
    return colors.primary;
  };

  const corLucroOp = dados.lucroOperacional >= 0 ? colors.primary : colors.danger;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(insets.bottom, 16) + 16 }}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>{nomeMotorista ? `Ola, ${nomeMotorista}` : 'Uber Lucrativo'}</Text>
            <Text style={styles.subGreeting}>Visao Geral do Negocio</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/configuracoes')}>
            <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.goalContainer}>
          <View style={styles.goalRow}>
            <Text style={styles.goalText}>Meta: R$ {dados.metaMensal}</Text>
            <Text style={[styles.goalText, { color: colors.primary }]}>{porcentagemMeta}%</Text>
          </View>
          <View style={styles.progressBarBackground}>
            <View style={[styles.progressBarFill, { width: `${porcentagemMeta}%` }]} />
          </View>

          <View style={styles.goalRowHours}>
            <Text style={styles.goalText}>Horas trabalhadas hoje: {dados.horasTrabalhadasHoje}</Text>
            {horasExcedidas > 0 ? (
              <Text style={[styles.goalText, { color: colors.danger }]}>+{formatHoursToHuman(horasExcedidas)}</Text>
            ) : (
              <Text style={[styles.goalText, { color: colors.primary }]}>{horasHojePctClamped}%</Text>
            )}
          </View>
          <Text style={styles.hoursSuggestion}>Sugestao: trabalhar no maximo 12h por dia.</Text>
          <View style={styles.progressBarBackground}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${Math.min(100, horasHojePct)}%`, backgroundColor: barraHorasColor },
              ]}
            />
          </View>
        </View>
      </View>

      <View style={styles.mainContent}>
        <View style={styles.grid}>
          <DashboardCard
            title="Caixa Atual (Mao)"
            value={dados.saldoCaixa?.toFixed(2)}
            unit="R$"
            alertColor={dados.saldoCaixa >= 0 ? colors.text : colors.danger}
          />
          <DashboardCard
            title="Cofre (Lucro Operacional)"
            value={dados.lucroOperacional?.toFixed(2)}
            unit="R$"
            alertColor={corLucroOp}
          />
          <DashboardCard
            title="Faturamento Bruto"
            value={dados.faturamento?.toFixed(2)}
            unit="R$"
            alertColor={colors.primary}
          />
          <DashboardCard
            title="Gastos Totais (Car+Pes)"
            value={(dados.gastosCarro + dados.gastosPessoais)?.toFixed(2)}
            unit="R$"
            alertColor={colors.danger}
          />
          <DashboardCard title="Custo por Km" value={custoKm} unit="R$" alertColor={getCorCusto()} />
          <DashboardCard
            title="Consumo Medio"
            value={`${dados.consumoMedio > 0 ? dados.consumoMedio : dados.consumoEstimado} Km/L`}
            unit={dados.consumoMedio > 0 ? '' : '(Est.)'}
          />
        </View>
      </View>

      <View style={styles.actionsContainer}>
        {!turnoAbertoId ? (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionPrimary]}
            onPress={() => router.push('/iniciar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="car-sport" size={24} color={colors.textOnPrimary} style={styles.actionIcon} />
            <Text style={styles.actionButtonText}>INICIAR TURNO</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.actionButton, styles.actionDanger]}
            onPress={() => router.push('/fechar-dia')}
            activeOpacity={0.7}
          >
            <Ionicons name="stop-circle-outline" size={24} color={colors.text} style={styles.actionIcon} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextLight]}>FINALIZAR TURNO</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.warning }]}
            onPress={() => router.push('/abastecer')}
            activeOpacity={0.7}
          >
            <Ionicons name="color-fill" size={20} color={colors.textOnPrimary} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall]}>ABASTECER</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.secondaryButton, { backgroundColor: colors.accentBlue }]}
            onPress={() => router.push('/despesas')}
            activeOpacity={0.7}
          >
            <Ionicons name="wallet" size={20} color={colors.text} style={styles.actionIconSmall} />
            <Text style={[styles.actionButtonText, styles.actionButtonTextSmall, styles.actionButtonTextLight]}>
              DESPESAS
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

// ============================================================
// Exportação principal
// ============================================================
export default function HomeScreen() {
  const { veiculoAtivo } = useData();

  if (veiculoAtivo?.car_function === 'passeio') {
    return <DashboardPasseio />;
  }
  return <DashboardTrabalho />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: 20 },
  header: { marginTop: 18, marginBottom: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { color: colors.text, fontSize: 28, fontWeight: 'bold' },
  subGreeting: { color: colors.textSecondary, fontSize: 16 },
  goalContainer: { marginTop: 10 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  goalRowHours: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  goalText: { color: colors.textSecondary, fontSize: 12, fontWeight: 'bold' },
  hoursSuggestion: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  progressBarBackground: { height: 8, backgroundColor: colors.inputBackground, borderRadius: 4, marginTop: 5 },
  progressBarFill: { height: 8, backgroundColor: colors.primary, borderRadius: 4 },
  mainContent: { flex: 1, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionsContainer: { marginTop: 8, marginBottom: 8, gap: 15 },
  actionsRow: { flexDirection: 'row', gap: 15 },
  actionButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 5,
  },
  actionPrimary: { backgroundColor: colors.primary },
  actionDanger: { backgroundColor: colors.danger },
  actionIcon: { marginRight: 10 },
  actionIconSmall: { marginRight: 8 },
  secondaryButton: { flex: 1, padding: 15 },
  actionButtonText: { color: colors.textOnPrimary, fontSize: 18, fontWeight: 'bold', textTransform: 'uppercase' },
  actionButtonTextSmall: { fontSize: 16 },
  actionButtonTextLight: { color: colors.text },
});
