# Project Context

## Fluxos criticos
1. Onboarding inicial (5 passos)
- Coleta nome, meta, dados do veiculo, km atual, consumo e manutencao.
- Finalizacao grava settings + manutencao + flag de onboarding.

2. Operacao diaria
- Iniciar turno (km inicial).
- Fechar turno com corridas.
- Registrar abastecimento.
- Registrar despesas.

3. Analise financeira
- Dashboard: faturamento, gastos de carro, gastos pessoais, lucro operacional, saldo de caixa.
- Financeiro: extrato e relatorios.

## Regra de negocio central (despesas)
- `is_personal = 0` => despesa do veiculo:
  - Cor na UI: vermelho (`colors.danger`).
  - Impacto: entra em `gastosCarro` e reduz `lucroOperacional`.
- `is_personal = 1` => despesa pessoal:
  - Cor na UI: amarelo/laranja (`colors.personal`).
  - Impacto: entra em `gastosPessoais` e reduz `saldoCaixa` (salario).

## Ajustes recentes de produto
- Tela Despesas:
  - Removido card de custos anuais/fixos.
  - Categorias horizontais incluem `Financiamento`.
- Manutencao:
  - Carregamento com tratamento de erro e fallback de dados base.

## Premissas operacionais
- App deve funcionar sem internet para operacao principal.
- Falhas de banco devem ser visiveis no UI (sem falso sucesso).
- Build Android e canal principal para testes internos.
