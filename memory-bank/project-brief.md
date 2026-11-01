# Project Brief - Gestor Motorista PRO

## Visão Geral do Produto
O **Gestor Motorista** (anteriormente chamado *Uber Lucrativo*) é um aplicativo móvel *offline-first* desenvolvido em React Native e Expo (SDK 58). Ele atua como um assistente financeiro e operacional completo para motoristas e entregadores autônomos de aplicativos (Uber, 99, Indrive, Shopee SPX, Mercado Livre Extra, iFood, Lalamove, etc.), bem como para gestão de veículos de uso particular/passeio.

## Missão
Capacitar o motorista autônomo a gerenciar sua atividade como uma empresa real, proporcionando clareza matemática imediata sobre receitas brutas, custos operacionais por quilômetro rodado, despesas fixas, manutenções preventivas e lucro líquido real (salário de caixa vs. caixa de reserva do veículo).

## Público-Alvo e Persona
- **Motoristas de Aplicativo (Passageiros):** Operam nas plataformas Uber, 99 e InDrive, com foco em maximizar faturamento por hora rodada e selecionar as melhores janelas/turnos.
- **Entregadores Urbanos (Cargas e Encomendas):** Operam em Shopee (SPX), Mercado Livre Extra, Lalamove e iFood, alternando entre motos, carros e utilitários.
- **Motoristas com Veículos Múltiplos ou Híbridos de Uso:** Profissionais que utilizam um veículo para trabalhar e possuem outro carro ou motocicleta para uso pessoal/passeio, ou que necessitam isolar custos operacionais de despesas pessoais no mesmo veículo.

## Problema Principal
A maioria dos motoristas de aplicativo foca exclusivamente na receita bruta informada pelos aplicativos parceiros, sem contabilizar:
1. Desgaste real e custo oculto de manutenção por quilômetro rodado.
2. Mistura de despesas pessoais com despesas operacionais do veículo.
3. Diferenças reais de rentabilidade entre turnos (Manhã, Tarde, Noite, Madrugada) e dias da semana.
4. Perda de histórico por ausência de um mecanismo de backup confiável e independente de conexões de internet.

## Proposta de Valor
- **Multi-veículo com Separação Funcional:** Gestão de frota pessoal com distinção clara entre veículos de **trabalho** (com turnos, corridas, plataformas, lucratividade e tendências) e de **passeio** (com foco em odômetro, consumo e manutenção preventiva adaptativa).
- **Dashboard Dinâmico e Personalizado:** Interface que se adapta automaticamente conforme a finalidade do veículo ativo (`DashboardTrabalho` vs `DashboardPasseio`).
- **Análise de Lucro Real e Separação de Caixa:** Distinção estrita entre `is_personal = 0` (custos operacionais do carro que reduzem o Lucro Operacional) e `is_personal = 1` (retiradas e gastos pessoais que reduzem o Saldo de Caixa).
- **Tendências e Heatmap de Produtividade:** Matriz dia da semana vs. faixa horária que identifica as janelas mais e menos lucrativas (R$/hora).
- **Plano de Manutenção Preventiva Inteligente:** Cronograma adaptativo por tipo de veículo (carro, moto, caminhão) e combustível (Flex, Gasolina, Diesel, Elétrico, Híbrido, GNV) com previsão por KM e tempo.
- **Offline-First com Backup V6:** Persistência em SQLite local rápida e resiliente, com exportação/importação em JSON validado e gerador de dados simulados (mock de 3 veículos por 6 meses) para demonstração e testes.

## Objetivos Estratégicos
- Operação 100% autônoma e funcional sem dependência de servidores de backend ou conectividade ativa.
- Experiência de uso fluida em qualquer dispositivo Android (de aparelhos de entrada/intermediários a modelos topo de linha).
- Total integridade de dados na persistência e restauração de backups.
