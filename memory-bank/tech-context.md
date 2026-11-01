# Tech Context - Gestor Motorista PRO

## Stack Tecnológica

- **Linguagem:** TypeScript 6.0+ (Strict mode ativo)
- **Framework Core:** React Native 0.88.0 + React 19.3.0
- **Plataforma:** Expo SDK 58.0.16 (Canal gerenciado)
- **Roteamento:** Expo Router 58.0.24 (File-based navigation)
- **Banco de Dados Local:** `expo-sqlite` 58.0.13 (Async API nativa, suporte a WAL e transações)
- **Safe Area:** `react-native-safe-area-context` 5.10.1
- **Animações e Gestos:** `react-native-reanimated` 4.7.1, `react-native-gesture-handler` 3.3.0
- **Navegação Nativa:** `@react-navigation/drawer` 7.5.0, `@react-navigation/native` 7.1.8
- **Gráficos e Visualizações:** `react-native-gifted-charts` 1.4.74, `react-native-svg` 15.16.0
- **Suporte de Sistema:** `expo-file-system`, `expo-document-picker`, `expo-sharing`, `expo-notifications`, `expo-splash-screen`
- **Observabilidade:** `@sentry/react-native` 8.28.0 com fallback para `utils/logger.ts` local
- **Testes Unitários:** Vitest 3.2.4

## Arquitetura de Dados (Schema SQLite V6)

A versão atual do banco de dados é **Versão 6** (`BACKUP_VERSION = 6`). Todas as 9 tabelas sincronizadas no backup são:

1. **`db_version`**:
   - `id` (INTEGER PRIMARY KEY CHECK (id = 1)), `version` (INTEGER)
2. **`settings`**:
   - `key` (TEXT PRIMARY KEY), `value` (TEXT)
   - Chaves centrais: `driver_name`, `meta_mensal`, `active_vehicle_id`, `onboarding_completed`, `custo_previsto`, `consumo_estimado`, `recommendation_min_turns_window`, `mei_enabled`, `mei_tax_rate`, `backup_last_exported_at`.
3. **`vehicles`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT)
   - `vehicle_type` (TEXT: 'carros' | 'motos' | 'caminhoes')
   - `car_function` (TEXT: 'trabalho' | 'passeio')
   - `car_fuel` (TEXT)
   - `car_model` (TEXT)
   - `car_plate` (TEXT)
   - `car_year` (TEXT)
   - `km_atual` (INTEGER)
   - `consumo_estimado` (REAL)
   - `work_platforms` (TEXT: Array JSON serializado)
   - `created_at` (TEXT)
4. **`shifts`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `veiculo_id` (INTEGER)
   - `start_time` (TEXT), `end_time` (TEXT)
   - `start_km` (INTEGER), `end_km` (INTEGER)
   - `total_breaks` (INTEGER)
5. **`rides`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `shift_id` (INTEGER)
   - `platform` (TEXT), `amount` (REAL), `ride_count` (INTEGER), `timestamp` (TEXT)
6. **`fuel_logs`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `veiculo_id` (INTEGER)
   - `date` (TEXT), `current_km` (INTEGER), `liters` (REAL), `total_paid` (REAL), `price_per_liter` (REAL), `fuel_type` (TEXT), `is_full_tank` (BOOLEAN)
7. **`expenses`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `veiculo_id` (INTEGER)
   - `category` (TEXT), `description` (TEXT), `amount` (REAL), `date` (TEXT), `is_personal` (BOOLEAN)
8. **`maintenance_reminders`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `veiculo_id` (INTEGER)
   - `item_code` (TEXT), `title` (TEXT), `last_km` (INTEGER), `interval_km` (INTEGER), `last_date` (TEXT), `interval_days` (INTEGER), `notes` (TEXT)
9. **`fixed_costs`**:
   - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `name` (TEXT UNIQUE), `annual_amount` (REAL), `enabled` (INTEGER)

## Comandos Operacionais

- **Iniciar Desenvolvimento:** `npm run start` (ou `npx expo start`)
- **Verificação de Tipos TypeScript:** `npx tsc --noEmit`
- **Execução de Testes Unitários:** `npm test` (roda Vitest)
- **Linter:** `npm run lint`
- **Build de Teste Android (EAS Preview):** `npm run release:preview`
- **Build de Produção (EAS Production):** `npm run release:production`

## Restrições de Plataforma e Ambiente

- **Sistema Operacional de Desenvolvimento:** Windows (usar scripts Node ou PowerShell com atenção a quebras de linha CRLF).
- **Ambiente de Destino Principal:** Android (smartphones de variadas resoluções, com suporte a telas menores/médias como 2340x1080 px e compatibilidade com barra de gestos inferior).
- **Offline First:** O aplicativo opera plenamente offline; chamadas externas (ex.: API FIPE) possuem fallback manual automático quando sem conexão de dados.
