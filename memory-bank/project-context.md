# Project Context - Gestor Motorista PRO

## Fluxos de Usuário Principais

### 1. Onboarding Inicial Simplificado
O fluxo de boas-vindas orienta o usuário no primeiro acesso e inicializa as configurações e o primeiro veículo da base:
- **Passo 1 (Welcome):** Apresentação da proposta do app e opção de restaurar backup existente.
- **Passo 2 (Driver):** Definição do nome do motorista e meta de faturamento mensal.
- **Passo 3 (Vehicle):**
  - Tipo de veículo (`carros`, `motos`, `caminhoes`).
  - Finalidade (`trabalho` vs `passeio`).
  - Marca e Modelo com integração direta à **API da Tabela FIPE** (ou inserção manual em caso de falha de conexão).
  - Placa (com máscara e validação), ano, KM atual e consumo estimado médio.
  - Tipo de combustível (`Flex`, `Gasolina`, `Álcool`, `Diesel`, `GNV`, `Elétrico`, `Híbrido`).
- **Passo 4 Dinâmico (Platforms):** Exibido exclusivamente se a finalidade do veículo for `trabalho`. Permite selecionar as plataformas vinculadas (Uber, 99, Shopee SPX, Mercado Livre Extra, iFood, Lalamove, InDrive, Particulares).
- **Passo Final (Finish):** Gravação atômica via transação SQLite (`saveOnboardingAndStart`), definindo `onboarding_completed = '1'`, gerando o plano de manutenção adaptativo do veículo e redirecionando diretamente para o Dashboard.
*(Nota: O cadastro manual de quilometragem de manutenções no onboarding foi descontinuado; os planos são gerados automaticamente pelo sistema).*

### 2. Operação Diária de Trabalho
1. **Iniciar Turno (`app/iniciar-dia.tsx`):** Registro de data/hora de abertura e odômetro inicial (sincronizado com o veículo ativo).
2. **Registro de Corridas / Ganhos:** Lançamento de faturamento por plataforma ao longo do turno.
3. **Pausas:** Contagem de interrupções/descansos (`total_breaks`).
4. **Fechar Turno (`app/fechar-dia.tsx`):** Registro do odômetro final, cálculo automático da quilometragem percorrida e consolidação dos ganhos.

### 3. Gestão de Abastecimento e Energia (`app/abastecer.tsx`)
- Registro de KM atual, litros (ou kWh para elétricos), preço por unidade e valor total pago.
- Flag de tanque cheio para recálculo de consumo real médio versus consumo estimado do veículo.
- Atualização imediata do KM atual do veículo cadastrado.

### 4. Controle Financeiro e Despesas (`app/(drawer)/despesas.tsx`)
Regra central de classificação:
- **Despesas do Carro (`is_personal = 0`):**
  - Categorias: Combustível, Manutenção, Lavagem, Pedágio, Seguro, IPVA, Financiamento, Estacionamento, Outros.
  - Cor na UI: Vermelho (`colors.danger`).
  - Impacto contábil: Entra em `gastosCarro` e abate diretamente do `Lucro Operacional`.
- **Despesas Pessoais (`is_personal = 1`):**
  - Categorias: Alimentação, Saúde, Lazer, Moradia, Pessoal, etc.
  - Cor na UI: Laranja/Âmbar (`colors.personal`).
  - Impacto contábil: Entra em `gastosPessoais` e abate do `Saldo de Caixa` (salário disponível do motorista).

### 5. Gestão de Frota e Garagem (`app/(drawer)/veiculo.tsx`)
- Listagem de todos os veículos cadastrados no SQLite.
- Cadastro e edição de veículos com seletor FIPE de Marcas/Modelos, máscaras de placa/odômetro e seleção de plataformas de trabalho para veículos comerciais.
- Troca imediata do veículo ativo em tempo real, disparando a atualização do `DataContext` e reconstrução de métricas de todas as telas.
- Exclusão com validação defensiva (impede a exclusão do único veículo cadastrado).

### 6. Telas Analíticas Condicionais
- **Lucratividade (`app/(drawer)/lucratividade.tsx`):** Métricas de faturamento por plataforma, custo por quilômetro rodado (combustível + custo previsto de depreciação/manutenção) e resultado líquido.
- **Tendências (`app/(drawer)/tendencias.tsx`):** Heatmap de rentabilidade horária (R$/hora por dia da semana e período) e recomendações inteligentes de turnos com maior retorno.
- **Regra de Visibilidade no Menu Lateral (Drawer):**
  - Veículo de **Trabalho** ativo: Exibe "Início", "Financeiro", "Lucratividade", "Tendências", "Minha Garagem", "Manutenção", "Despesas" e "Configurações".
  - Veículo de **Passeio** ativo: Oculta automaticamente os itens **"Lucratividade"** e **"Tendências"**, já que métricas de turnos de trabalho não se aplicam ao uso particular.

### 7. Plano de Manutenção Preventiva (`app/(drawer)/manutencao.tsx`)
- Monitoramento em tempo real do desgaste baseado no odômetro atual do veículo versus o último registro (`last_km` e `last_date`).
- Categorização de status: `OK`, `Atenção` (vencendo em breve) e `Vencido` (ultrapassou KM ou intervalo de dias).
- Planos inteligentes e adaptativos por perfil de veículo (`constants/maintenancePlans.ts`).

### 8. Backup e Restauração (`app/(drawer)/configuracoes.tsx`)
- **Exportar Backup:** Gera arquivo JSON estruturado contendo a versão do banco (`BACKUP_VERSION = 6`) e as 9 tabelas do SQLite.
- **Importar Backup:** Valida a integridade do JSON, desliga chaves estrangeiras temporariamente, limpa todas as tabelas na ordem inversa e insere os dados restaurados na ordem de dependência correta.
- **Reset do Aplicativo:**
  - Opção de limpeza total para retornar ao estado de Onboarding inicial.
  - Opção de carregar dados simulados realistas de 3 veículos (Elétrico, Gasolina comercial e Moto) ao longo de 6 meses de histórico.
