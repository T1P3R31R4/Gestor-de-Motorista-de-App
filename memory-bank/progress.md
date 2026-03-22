# Progress

## Estado atual
- Banco SQLite estabilizado com auto-reparo de schema e dados base.
- Persistencia do onboarding convertida para transacao atomica.
- Conexao de banco consolidada via singleton (`database/connection.ts`).
- Fluxo de despesas simplificado conforme regra de negocio atual.
- Qualidade local validada com `lint`, `tsc --noEmit` e `test`.

## Entregas recentes
- Hardening de persistencia e inicializacao do banco.
- Melhorias de observabilidade de erro (mensagens mais detalhadas em pontos criticos).
- Tela de configuracoes com carregamento robusto em foco.
- Tela de manutencao com fallback defensivo para lembretes vazios.
- Ajuste da tela de despesas para remover custos fixos e incluir categoria `Financiamento`.
- Guia de release com checklist de regressao de onboarding/persistencia.

## Riscos monitorados
- Diferencas de comportamento entre dispositivos Android antigos e novos.
- Possiveis locks em SQLite em cenarios de uso rapido (mitigado com `busy_timeout`).
- Necessidade de smoke test em preview antes de promover para production.

## Proximos passos recomendados
1. Rodar smoke test Android no build preview:
   - onboarding completo
   - iniciar/fechar turno
   - abastecer
   - despesas (carro x pessoal)
   - manutencao
2. Confirmar sem regressao em upgrade de versao.
3. Publicar para testers apos checklist `docs/RELEASE.md`.
