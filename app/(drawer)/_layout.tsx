import VehicleSelector from '@/components/VehicleSelector';
import { colors } from '@/constants/AppColors';
import { RELEASE_LABEL } from '@/constants/releaseInfo';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
} from '@react-navigation/drawer';
import { Drawer } from 'expo-router/drawer';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

function CustomDrawerContent(props: any) {
  const { veiculoAtivo } = useData();
  const insets = useSafeAreaInsets();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const channel = Updates.channel ?? 'desenvolvimento';
  const activeUpdate = Updates.updateId?.slice(0, 8) ?? 'local';
  const embedded = Updates.isEmbeddedLaunch;
  const isTrabalho = veiculoAtivo?.car_function === 'trabalho';
  const currentRouteName = props.state.routes[props.state.index]?.name;
  const isConfigRoute = Boolean(currentRouteName?.startsWith('config'));

  const [isSettingsExpanded, setIsSettingsExpanded] = useState(isConfigRoute);

  useEffect(() => {
    if (isConfigRoute) {
      setIsSettingsExpanded(true);
    }
  }, [isConfigRoute]);

  const mainItems = [
    {
      name: 'index',
      label: 'Visão Geral',
      icon: 'speedometer-outline' as const,
      visible: true,
    },
    {
      name: 'financeiro',
      label: 'Financeiro',
      icon: 'cash-outline' as const,
      visible: true,
    },
    {
      name: 'lucratividade',
      label: 'Lucratividade',
      icon: 'trending-up-outline' as const,
      visible: isTrabalho,
    },
    {
      name: 'tendencias',
      label: 'Tendências',
      icon: 'analytics-outline' as const,
      visible: isTrabalho,
    },
    {
      name: 'veiculo',
      label: 'Minha Garagem',
      icon: 'car-sport-outline' as const,
      visible: true,
    },
    {
      name: 'deslocamentos',
      label: 'Deslocamentos',
      icon: 'map-outline' as const,
      visible: true,
    },
    {
      name: 'manutencao',
      label: 'Manutenção',
      icon: 'construct-outline' as const,
      visible: true,
    },
    {
      name: 'despesas',
      label: 'Despesas',
      icon: 'wallet-outline' as const,
      visible: true,
    },
  ];

  const configSubItems = [
    {
      name: 'config-conta',
      label: 'Minha Conta',
      icon: 'person-outline' as const,
    },
    {
      name: 'config-rastreamento',
      label: 'Rastreamento',
      icon: 'navigate-circle-outline' as const,
    },
    {
      name: 'config-notificacoes',
      label: 'Notificações e Pendências',
      icon: 'notifications-outline' as const,
    },
    {
      name: 'config-privacidade',
      label: 'Privacidade e Histórico',
      icon: 'lock-closed-outline' as const,
    },
    {
      name: 'config-dados',
      label: 'Backup e Dados',
      icon: 'cloud-outline' as const,
    },
    {
      name: 'config-geral',
      label: 'Geral',
      icon: 'options-outline' as const,
    },
    {
      name: 'config-seguranca',
      label: 'Segurança',
      icon: 'shield-checkmark-outline' as const,
    },
  ];

  return (
    <View style={styles.drawerRoot}>
    <DrawerContentScrollView
      {...props}
      style={styles.drawerScroll}
      contentContainerStyle={styles.drawerContainer}
    >
      {/* Drawer Branding Header */}
      <View style={styles.drawerHeader}>
        <View style={styles.logoBadge}>
          <Ionicons name="speedometer" size={26} color={colors.primary} />
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.appTitle}>Gestor Motorista</Text>
          <Text style={styles.appSubtitle} numberOfLines={1}>
            {veiculoAtivo
              ? `${veiculoAtivo.car_model || 'Veículo'} • ${isTrabalho ? 'Trabalho' : 'Passeio'}`
              : 'Nenhum veículo selecionado'}
          </Text>
        </View>
      </View>

      <View style={styles.itemsList}>
        {/* Itens Principais */}
        {mainItems
          .filter((item) => item.visible)
          .map((item) => {
            const isActive = currentRouteName === item.name;
            return (
              <TouchableOpacity
                key={item.name}
                style={[styles.drawerItem, isActive && styles.drawerItemActive]}
                onPress={() => props.navigation.navigate(item.name)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={item.icon}
                  size={22}
                  color={isActive ? colors.primary : colors.mutedLight}
                  style={styles.drawerItemIcon}
                />
                <Text
                  style={[
                    styles.drawerItemLabel,
                    isActive && styles.drawerItemLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}

        <View style={styles.drawerDivider} />

        {/* Item Accordion: Configurações */}
        <TouchableOpacity
          style={[
            styles.drawerItem,
            styles.accordionHeader,
            isConfigRoute && styles.drawerItemActiveConfig,
          ]}
          onPress={() => setIsSettingsExpanded((prev) => !prev)}
          activeOpacity={0.7}
        >
          <View style={styles.drawerItemLeft}>
            <Ionicons
              name="settings-outline"
              size={22}
              color={isConfigRoute ? colors.primary : colors.mutedLight}
              style={styles.drawerItemIcon}
            />
            <Text
              style={[
                styles.drawerItemLabel,
                isConfigRoute && styles.drawerItemLabelActive,
              ]}
            >
              Configurações
            </Text>
          </View>
          <Ionicons
            name={isSettingsExpanded ? 'chevron-down' : 'chevron-forward'}
            size={18}
            color={isConfigRoute ? colors.primary : colors.mutedLight}
          />
        </TouchableOpacity>

        {/* Submenus Aninhados com Indentação */}
        {isSettingsExpanded && (
          <View style={styles.subItemsContainer}>
            {configSubItems.map((sub) => {
              const isActive = currentRouteName === sub.name;
              return (
                <TouchableOpacity
                  key={sub.name}
                  style={[
                    styles.subDrawerItem,
                    isActive && styles.subDrawerItemActive,
                  ]}
                  onPress={() => props.navigation.navigate(sub.name)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={sub.icon}
                    size={18}
                    color={isActive ? colors.primary : colors.mutedLight}
                    style={styles.subItemIcon}
                  />
                  <Text
                    style={[
                      styles.subItemLabel,
                      isActive && styles.subItemLabelActive,
                    ]}
                  >
                    {sub.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </DrawerContentScrollView>
    <View style={[styles.drawerFooter, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <Text style={styles.releaseTitle}>Gestor Motorista • {RELEASE_LABEL}</Text>
      <Text style={styles.releaseDetail}>v{appVersion} · {channel}</Text>
      <Text style={styles.releaseDetail} selectable>
        {embedded ? 'Build integrada' : 'OTA ativo'} · upd {activeUpdate}
      </Text>
    </View>
    </View>
  );
}

export default function DrawerLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Drawer
        drawerContent={(props) => <CustomDrawerContent {...props} />}
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          drawerStyle: { backgroundColor: colors.background, width: 280 },
          drawerActiveTintColor: colors.primary,
          drawerInactiveTintColor: colors.mutedLight,
          headerTitleStyle: { fontWeight: 'bold' },
          headerTitleContainerStyle: { flexShrink: 1, maxWidth: '58%' },
          headerRightContainerStyle: { flexShrink: 0, paddingRight: 8 },
          headerRight: () => <VehicleSelector />,
        }}
      >
        <Drawer.Screen
          name="index"
          options={{
            drawerLabel: 'Visão Geral',
            headerTitle: 'Painel de Controle',
          }}
        />

        <Drawer.Screen
          name="financeiro"
          options={{
            drawerLabel: 'Financeiro',
            headerTitle: 'Controle Financeiro',
          }}
        />

        <Drawer.Screen
          name="lucratividade"
          options={{
            drawerLabel: 'Lucratividade',
            headerTitle: 'Lucratividade',
          }}
        />

        <Drawer.Screen
          name="tendencias"
          options={{
            drawerLabel: 'Tendências',
            headerTitle: 'Tendências e Insights',
          }}
        />

        <Drawer.Screen
          name="veiculo"
          options={{
            drawerLabel: 'Minha Garagem',
            headerTitle: 'Minha Garagem',
          }}
        />

        <Drawer.Screen
          name="deslocamentos"
          options={{
            drawerLabel: 'Deslocamentos',
            headerTitle: 'Deslocamentos',
          }}
        />

        <Drawer.Screen
          name="manutencao"
          options={{
            drawerLabel: 'Manutenção',
            headerTitle: 'Histórico de Oficina',
          }}
        />

        <Drawer.Screen
          name="despesas"
          options={{
            drawerLabel: 'Despesas',
            headerTitle: 'Minhas Despesas',
          }}
        />

        {/* Central Hub de Configurações (oculto do menu direto, acessível via rota) */}
        <Drawer.Screen
          name="configuracoes"
          options={{
            drawerLabel: 'Configurações',
            headerTitle: 'Configurações',
            drawerItemStyle: { display: 'none' },
          }}
        />

        {/* Sub-telas de Configuração (gerenciadas pelo Accordion customizado) */}
        <Drawer.Screen
          name="config-conta"
          options={{
            drawerLabel: 'Minha Conta',
            headerTitle: 'Minha Conta',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-rastreamento"
          options={{
            drawerLabel: 'Rastreamento',
            headerTitle: 'Rastreamento',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-notificacoes"
          options={{
            drawerLabel: 'Notificações e Pendências',
            headerTitle: 'Notificações e Pendências',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-privacidade"
          options={{
            drawerLabel: 'Privacidade e Histórico',
            headerTitle: 'Privacidade e Histórico',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-dados"
          options={{
            drawerLabel: 'Backup e Dados',
            headerTitle: 'Backup e Dados',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-geral"
          options={{
            drawerLabel: 'Geral',
            headerTitle: 'Configurações Gerais',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="config-seguranca"
          options={{
            drawerLabel: 'Segurança',
            headerTitle: 'Segurança',
            drawerItemStyle: { display: 'none' },
          }}
        />

        <Drawer.Screen
          name="explore"
          options={{
            drawerItemStyle: { display: 'none' },
          }}
        />
      </Drawer>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  drawerRoot: {
    flex: 1,
    backgroundColor: colors.background,
  },
  drawerScroll: {
    flex: 1,
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingHorizontal: 22,
    paddingTop: 12,
    backgroundColor: colors.background,
  },
  releaseTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  releaseDetail: {
    color: colors.mutedLight,
    fontSize: 11,
    marginTop: 3,
  },
  drawerContainer: {
    paddingTop: 12,
    paddingBottom: 24,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  logoBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary + '1A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerInfo: {
    flex: 1,
  },
  appTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: 'bold',
  },
  appSubtitle: {
    color: colors.mutedLight,
    fontSize: 12,
    marginTop: 2,
  },
  itemsList: {
    paddingHorizontal: 10,
    marginTop: 6,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 4,
  },
  drawerItemActive: {
    backgroundColor: colors.primary + '18',
  },
  drawerItemActiveConfig: {
    backgroundColor: colors.surfaceElevated,
  },
  drawerItemIcon: {
    marginRight: 12,
  },
  drawerItemLabel: {
    color: colors.mutedLight,
    fontSize: 15,
    fontWeight: '500',
  },
  drawerItemLabelActive: {
    color: colors.primary,
    fontWeight: 'bold',
  },
  drawerDivider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 10,
    marginHorizontal: 4,
  },
  accordionHeader: {
    justifyContent: 'space-between',
  },
  drawerItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subItemsContainer: {
    paddingLeft: 22,
    paddingRight: 6,
    paddingTop: 2,
    paddingBottom: 6,
  },
  subDrawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginBottom: 3,
  },
  subDrawerItemActive: {
    backgroundColor: colors.primary + '20',
  },
  subItemIcon: {
    marginRight: 10,
  },
  subItemLabel: {
    color: colors.mutedLight,
    fontSize: 14,
    fontWeight: '500',
  },
  subItemLabelActive: {
    color: colors.primary,
    fontWeight: 'bold',
  },
});
