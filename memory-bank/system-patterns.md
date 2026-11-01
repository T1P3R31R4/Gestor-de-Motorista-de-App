# System Patterns - Gestor Motorista PRO

## Arquitetura Geral da Aplicação

```
┌─────────────────────────────────────────────────────────────┐
│                   App Navigation (Expo Router)              │
│       _layout.tsx (Theme, Splash, Reset Context, Sentry)     │
│       ├── (drawer)/ (Drawer Navigation + Conditional Items) │
│       │   ├── index.tsx (Dashboard: Trabalho vs Passeio)    │
│       │   ├── financeiro.tsx                                │
│       │   ├── lucratividade.tsx (Condicional: Trabalho)     │
│       │   ├── tendencias.tsx (Condicional: Trabalho)        │
│       │   ├── veiculo.tsx (Garagem / Frota)                 │
│       │   ├── manutencao.tsx                                │
│       │   ├── despesas.tsx                                  │
│       │   └── configuracoes.tsx                             │
│       ├── onboarding.tsx (Fluxo Inicial de Boas-Vindas)     │
│       ├── iniciar-dia.tsx                                   │
│       ├── fechar-dia.tsx                                    │
│       └── abastecer.tsx                                     │
├─────────────────────────────────────────────────────────────┤
│                      Global State Layer                     │
│    DataContext.tsx (Veículo Ativo, Dashboard, Ações CRUD)   │
├─────────────────────────────────────────────────────────────┤
│                    Database Services Layer                  │
│    database/services.ts (Queries, Agregações, Transações)   │
│    database/initialize.ts (Auto-reparo & Migrações V1-V6)   │
│    database/connection.ts (Singleton expo-sqlite)           │
│    database/mockSeedGenerator.ts (Simulação 3 Veículos/6M)  │
├─────────────────────────────────────────────────────────────┤
│                    Engine & Constants                       │
│    constants/AppColors.ts (Dark Theme Design System)        │
│    constants/maintenancePlans.ts (Planos Adaptativos)       │
│    constants/workPlatforms.ts (Plataformas de Trabalho)     │
│    utils/maintenanceForecast.ts (Previsão KM e Tempo)       │
│    utils/backupValidation.ts (Validação de Backup V6)       │
│    utils/masks.ts & parseMoney.ts (Formatação & Parsing)    │
└─────────────────────────────────────────────────────────────┘
```

## Padrões de Gerenciamento de Estado (`DataContext`)
- **Single Source of Truth:** O `DataContext` centraliza as entidades ativas:
  - `dados`: Consolidação de métricas financeiras diárias, semanais e mensais do veículo ativo.
  - `veiculoAtivo`: Entidade `Vehicle` selecionada no momento.
  - `veiculos`: Lista de todos os veículos cadastrados na garagem.
  - `setVeiculoAtivo`: Função que atualiza o registro `active_vehicle_id` na tabela `settings` e automaticamente re-executa `atualizarDados()`.
- **Separação de Contexto de Onboarding:** O `ResetToOnboardingContext` no layout raiz controla a alternância entre o fluxo de Onboarding e a árvore principal da aplicação, garantindo que o ciclo de navegação não retenha pilhas de tela inválidas.

## Padrões de Acesso a Dados e Persistência (SQLite)
1. **Conexão Singleton:** Gerenciada por `database/connection.ts` usando `SQLite.openDatabaseAsync('gestor_motorista.db')`.
2. **Modo WAL e Timeout:** Inicializado com `PRAGMA journal_mode = WAL;` e `PRAGMA busy_timeout = 5000;` para evitar bloqueios (*database locks*) durante escritas e leituras simultâneas.
3. **Escopo de Veículo Obrigatório:** Todas as operações de leitura e gravação em `shifts`, `fuel_logs`, `expenses` e `maintenance_reminders` incluem ou resolvem o `veiculo_id` ativo (`resolveVehicleId(veiculoId)`).
4. **Auto-Reparo de Schema:** Em `database/initialize.ts`, a função `ensureColumnExists` verifica metadados via `PRAGMA table_info` e aplica `ALTER TABLE` sob demanda para colunas introduzidas em revisões anteriores sem corromper dados existentes.
5. **Transações Atômicas:** Operações críticas de escrita (finalização de turno, onboarding, reset de base e importação de backup) executam estritamente dentro de blocos `BEGIN TRANSACTION; ... COMMIT;` com `ROLLBACK;` no bloco de captura de erro.

## Padrões de UI/UX e Responsividade
1. **Tratamento de Áreas Seguras (`useSafeAreaInsets`):**
   - Todas as telas com rolagem e rodapés de ação aplicam margem/padding inferior dinâmico: `paddingBottom: Math.max(insets.bottom, 16) + ...`.
   - Isso impede que botões de ação fixa ou o conteúdo final de listas fiquem encobertos pela barra nativa de navegação por gestos ou botões do Android.
2. **Header Adaptativo e Seletor de Veículos:**
   - O cabeçalho do Drawer integra o título da rota (`headerTitleContainerStyle: { flexShrink: 1, maxWidth: '58%' }`) e o `VehicleSelector` (`headerRightContainerStyle: { flexShrink: 0 }`).
   - O seletor de veículos possui contenção de largura (`maxWidth: 130` / `140`), `numberOfLines={1}` e `fontSize: 12`, garantindo renderização proporcional sem truncar ou sobrepor títulos em telas estreitas como Samsung A30 (1080px).
3. **Menu Lateral Condicional:**
   - No `_layout.tsx` do Drawer, as opções de navegação `lucratividade` e `tendencias` utilizam `drawerItemStyle: isPasseio ? { display: 'none' } : undefined` para desaparecer suavemente quando o usuário estiver visualizando um veículo particular.
4. **Design System:**
   - Paleta escura consistente (`#121214` fundo principal, `#1E1E24` superfícies de cards, `#00E676` verde primário para ações financeiras positivas, `#FF5252` vermelho para despesas e alertas, `#FF9100` âmbar para despesas pessoais e alertas de manutenção).

## Padrões de Validação e Formatação
- **Parsing Monetário Seguro:** `parseMoney(str, fallback)` em `utils/parseMoney.ts` trata moedas no padrão brasileiro (`R$ 1.250,50`) e numérico padrão sem falhar com `NaN`.
- **Máscaras de Entrada:** `maskPlate` (Mercosul e padrão antigo ABC-1234), `maskMileage` (formatação de quilometragem com pontos) e `maskCurrency` em `utils/masks.ts`.
- **Previsão de Manutenção:** `calculateMaintenanceStatus(currentKm, lastKm, intervalKm, lastDate, intervalDays)` em `utils/maintenanceForecast.ts` avalia tanto o critério de odômetro quanto a expiração temporal em dias.
