import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import { Drawer } from 'expo-router/drawer';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function DrawerLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Drawer
        screenOptions={{
          headerStyle: { backgroundColor: '#1E1E1E' }, // Cor do topo
          headerTintColor: '#fff', // Cor do texto do topo e do ícone hamburguer
          drawerStyle: { backgroundColor: '#121212' }, // Cor de fundo do menu lateral
          drawerActiveTintColor: colors.primary, // Cor do item selecionado (Verde)
          drawerInactiveTintColor: '#888', // Cor dos itens não selecionados
          headerTitleStyle: { fontWeight: 'bold' },
        }}
      >
        <Drawer.Screen
          name="index"
          options={{
            drawerLabel: 'Visão Geral',
            headerTitle: 'Painel de Controle',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="speedometer-outline" size={size} color={color} />
            ),
          }}
        />

        <Drawer.Screen
          name="financeiro"
          options={{
            drawerLabel: 'Financeiro',
            headerTitle: 'Controle Financeiro',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="cash-outline" size={size} color={color} />
            ),
          }}
        />

        <Drawer.Screen
          name="veiculo"
          options={{
            drawerLabel: 'Meu Veículo',
            headerTitle: 'Dados do Carro',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="car-sport-outline" size={size} color={color} />
            ),
          }}
        />

        <Drawer.Screen
          name="manutencao"
          options={{
            drawerLabel: 'Manutenção',
            headerTitle: 'Histórico de Oficina',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="construct-outline" size={size} color={color} />
            ),
          }}
        />
        <Drawer.Screen
          name="despesas"
          options={{
            drawerLabel: 'Despesas',
            headerTitle: 'Minhas Despesas',
            drawerIcon: ({ color, size }) => (
              <Ionicons name="wallet-outline" size={size} color={color} />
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