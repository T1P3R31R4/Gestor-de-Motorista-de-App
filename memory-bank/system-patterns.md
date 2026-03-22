# System Patterns

## Arquitetura geral
- App Expo + React Native com roteamento por arquivos (Expo Router).
- Estado global por React Context (`DataContext`).
- Persistencia local via SQLite (`expo-sqlite`) em camada de servicos.

## Padrao de acesso a dados
- `database/services.ts` concentra queries e regras de agregacao.
- `database/initialize.ts` garante schema e migracoes.
- `database/connection.ts` oferece singleton da conexao SQLite.

## Padroes de resiliencia
- Onboarding salva em transacao (`BEGIN/COMMIT/ROLLBACK`).
- Auto-heal de colunas criticas com `PRAGMA table_info` + `ALTER TABLE`.
- Seed defensivo de dados base (settings e lembretes de manutencao).
- Tratamento de erro em telas para evitar falso sucesso.

## Padroes de UI/UX relevantes
- Despesas:
  - Categoria + tipo pessoal/veiculo no cadastro.
  - Cor por tipo no extrato e historico.
- Manutencao:
  - Lista baseada em lembretes com barra de progresso por km.
- Configuracoes e Veiculo:
  - Recarregam dados no foco da tela para evitar estado desatualizado.

## Convencoes de codigo
- TypeScript estrito para tipagem de dominio.
- Logs centralizados em `utils/logger.ts`.
- Validacoes monetarias via `utils/parseMoney.ts`.
