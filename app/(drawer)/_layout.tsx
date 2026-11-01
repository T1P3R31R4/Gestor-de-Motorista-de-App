import VehicleSelector from '@/components/VehicleSelector';
import { colors } from '@/constants/AppColors';
import { useData } from '@/contexts/DataContext';
import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function DrawerLayout() {
  const { veiculoAtivo } = useData();
  const isTrabalho = veiculoAtivo?.car_function === 'trabalho';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Drawer
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          drawerStyle: { backgroundColor: colors.background },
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
            drawerIcon: ({ color, size }) => (
              <Ionicons name="speedometer-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="financeiro"
          options={{
            drawerLabel: 'Financeiro',
            headerTitle: 'Controle Financeiro',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="cash-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="lucratividade"
          options={{
            drawerLabel: 'Lucratividade',
            headerTitle: 'Lucratividade',
            drawerItemStyle: isTrabalho ? undefined : { display: 'none' },
            drawerIcon: ({ color, size }) => (
              <Ionicons name="trending-up-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="tendencias"
          options={{
            drawerLabel: 'Tendencias',
            headerTitle: 'Tendencias e Insights',
            drawerItemStyle: isTrabalho ? undefined : { display: 'none' },
            drawerIcon: ({ color, size }) => (
              <Ionicons name="analytics-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="veiculo"
          options={{
            drawerLabel: 'Minha Garagem',
            headerTitle: 'Minha Garagem',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="car-sport-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="manutencao"
          options={{
            drawerLabel: 'Manutenção',
            headerTitle: 'Histórico de Oficina',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="construct-outline" size={size} color={String(color)} />
            ),
          }}
        />
        <Drawer.Screen
          name="despesas"
          options={{
            drawerLabel: 'Despesas',
            headerTitle: 'Minhas Despesas',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="wallet-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="configuracoes"
          options={{
            drawerLabel: 'Configurações',
            headerTitle: 'Configurações',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="settings-outline" size={size} color={String(color)} />
            ),
          }}
        />

        <Drawer.Screen
          name="explore"
          options={{
            drawerItemStyle: { display: 'none' }
          }}
        />
      </Drawer>
    </GestureHandlerRootView>
  );
}
