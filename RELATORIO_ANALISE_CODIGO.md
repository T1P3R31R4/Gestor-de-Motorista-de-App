# Relatório de Análise de Código — GestorMotorista

**Data:** 03/03/2025  
**Escopo:** Varredura completa da base de código (React Native + Expo)  
**Objetivo:** Avaliação de bugs, arquitetura, boas práticas e sugestões de evolução

---

## 1. Bugs e Vulnerabilidades

### 1.1 Bugs de Lógica

| Prioridade | Local | Descrição |
|------------|-------|-----------|
| **Alta** | `app/iniciar-dia.tsx` (linhas 14–15) | O `useState(dados.kmAtual.toString())` inicializa o campo de KM apenas na primeira renderização. Se o usuário voltar da tela de configurações ou após um `atualizarDados()`, o valor exibido pode ficar desatualizado porque o estado local não é sincronizado com `dados.kmAtual`. **Solução:** usar `useEffect` para atualizar o estado quando `dados.kmAtual` mudar, ou derivar o valor diretamente. |
| **Alta** | `app/fechar-dia.tsx` | Não há guard para `turnoAbertoId === null`. Se o usuário acessar a rota diretamente (ex.: deep link) sem turno aberto, o `UPDATE` será executado com `WHERE id = null` e o app pode falhar ou salvar dados incorretos. **Solução:** checar `turnoAbertoId` no início e redirecionar com `router.replace('/')` ou exibir mensagem de erro. |
| **Média** | `app/abastecer.tsx` (linha 12) | Mesma questão do iniciar-dia: `kmAtual` é inicializado apenas na montagem. Se o usuário fechar um turno antes e o `dados.kmAtual` for atualizado, o campo pode continuar com KM antigo. |
| **Média** | `contexts/DataContext.tsx` (linha 84) | `MAX(MAX(start_km), MAX(COALESCE(end_km, 0)))` pode retornar `NULL` quando não há turnos, gerando `kmResult[0]?.max_km` = `undefined`, tratado como `0`. O comportamento é aceitável, mas vale documentar. |
| **Baixa** | `app/(drawer)/financeiro.tsx` (linha 216) | Rótulo incorreto: **"Lucro Oficina"** deveria ser **"Lucro Operacional"** (lucro da operação de corridas, não da oficina). |

### 1.2 Tratamento de Entrada Numérica

| Prioridade | Local | Descrição |
|------------|-------|-----------|
| **Média** | Diversos arquivos | Uso recorrente de `parseFloat(valor.replace(',', '.'))` sem validação robusta. Strings vazias, caracteres inválidos ou valores negativos não são tratados adequadamente. Ex.: `fechar-dia.tsx` linha 89 — `ganho.valor` vazio retorna `NaN`. **Solução:** criar um utilitário centralizado, ex.: `utils/parseMoney.ts`, com tratamento de `NaN`, strings vazias e formato brasileiro. |
| **Média** | `app/fechar-dia.tsx` (linha 51) | `parseFloat(curr.valor.replace(',', '.'))` pode falhar se `curr.valor` for `undefined` (ex.: `curr.valor.replace` gera erro). O `|| 0` só cobre `NaN`, não exceção. **Solução:** usar optional chaining: `parseFloat(curr.valor?.replace(',', '.') ?? '0') || 0`. |

### 1.3 Inconsistências de Banco de Dados

| Prioridade | Local | Descrição |
|------------|-------|-----------|
| **Média** | `contexts/DataContext.tsx` — `resetarBancoDeDados` | O texto do Alert em `configuracoes.tsx` menciona "corridas e abastecimentos", mas a função também apaga **despesas** e **rides**. O usuário pode não esperar perda de despesas. Além disso, `maintenance_reminders` e `settings` **não** são resetados, o que pode deixar lembretes com KM desatualizado. |
| **Baixa** | `app/(drawer)/despesas.tsx` (linha 51) | Uso de `strftime("%Y-%m", date)` com aspas duplas no SQL; nos demais arquivos usa-se `'%Y-%m'`. Funciona igual no SQLite, mas padronizar facilita manutenção. |

### 1.4 Risco em Produção

| Prioridade | Local | Descrição |
|------------|-------|-----------|
| **Crítica** | `app/_layout.tsx` (linha 31) | O `seedDatabase()` é chamado em toda inicialização. Em produção, isso pode re popular o banco a cada abertura do app (o seed verifica `shifts` e cancela se já houver dados, mas ainda assim adiciona I/O desnecessário). **Solução:** remover a chamada do fluxo principal e rodar o seed apenas em ambiente de desenvolvimento (ex.: `__DEV__` ou flag de build). |

### 1.5 Segurança e Robustez

- **SQL Injection:** Uso correto de placeholders (`?`) nas queries — risco baixo.
- **Dados sensíveis:** Dados apenas locais; sem credenciais ou dados sensíveis em código.
- **Erros:** A maior parte dos erros é tratada com `console.error` sem feedback ao usuário; o fluxo continua silenciosamente em vários pontos.

---

## 2. Arquitetura e Estado

### 2.1 Gerenciamento de Estado Global

| Aspecto | Avaliação | Observação |
|---------|-----------|------------|
| **Estrutura** | ⚠️ Funcional, mas monolítica | `DataContext` concentra dados do veículo, finanças, turno, configurações e lógica de banco. Cresce de forma descontrolada com novas features. |
| **Fluxo de dados** | ✅ Previsível | SQLite → `atualizarDados()` → `dados` / `turnoAbertoId` → `useData()` nas telas. |
| **Re-renders** | ⚠️ Potencialmente excessivos | Qualquer mudança em `dados` causa re-render em todos os consumidores do contexto. Não há otimização com `useMemo` ou contextos separados. |

**Recomendações:**

1. Dividir o contexto em domínios menores: `VehicleContext`, `ShiftContext`, `FinanceContext`.
2. Usar `useMemo` no `value` do Provider para reduzir re-renders quando `atualizarDados` e demais funções forem referenciadas.
3. Considerar Zustand ou Jotai para estado mais granulado e melhor performance.

### 2.2 Camada de Dados

| Aspecto | Avaliação | Observação |
|---------|-----------|------------|
| **Abstração** | ❌ Inexistente | Cada tela e o `DataContext` abrem o banco com `SQLite.openDatabaseAsync()` e executam queries diretamente. |
| **Duplicação** | ⚠️ Alta | Consultas similares em `DataContext`, `financeiro.tsx`, `despesas.tsx`, `manutencao.tsx`, `veiculo.tsx`. |
| **Manutenção** | ⚠️ Difícil | Alteração em schema ou regra de negócio exige mudanças em vários arquivos. |

**Recomendação:** Criar `database/services.ts` ou `repositories/` com funções como `getShiftsByMonth()`, `getExpenses()`, `insertExpense()`, etc., centralizando acesso ao SQLite.

### 2.3 Banco de Dados

| Aspecto | Avaliação | Observação |
|---------|-----------|------------|
| **Schema** | ✅ Bem estruturado | Tabelas coerentes, uso de `db_version` e migrações. |
| **Escalabilidade** | ✅ Adequada para o caso de uso | Para um app local de motorista, o volume tende a ser baixo. |
| **Índices** | ⚠️ Não verificados | Queries com `strftime('%Y-%m', date)` e filtros por mês podem se beneficiar de índices em `date`, `timestamp`, `shift_id`. |

### 2.4 Hooks

| Hook | Uso | Avaliação |
|------|-----|-----------|
| `useData()` | Acesso ao contexto global | ✅ Simples e direto |
| `useFocusEffect` | Recarregar dados ao focar tela | ✅ Uso correto para financeiro, despesas, manutenção, veículo |
| `useColorScheme`, `useThemeColor` | Tema | ✅ Adequados |

**Sugestão:** Extrair lógicas repetidas em hooks customizados, por exemplo: `useMonthFilter()`, `useDatabase()` (wrapper que retorna instância do banco).

---

## 3. Melhorias e Boas Práticas

### 3.1 Componentização

| Melhoria | Descrição |
|----------|-----------|
| Extrair formulários | Formulários de Iniciar Dia, Abastecer, Fechar Dia e Despesas têm muita duplicação (inputs, botões, estilos). Criar componentes como `FormInput`, `FormCard`, `PrimaryButton`, `SecondaryButton`. |
| Extrair navegador de mês | O bloco de seleção de mês (chevrons + label) aparece em `financeiro` e `despesas` — criar `MonthSelector`. |
| Extrair cards de extrato | O `renderExtratoItem` em financeiro e o `renderItem` em despesas poderiam usar um componente genérico `TransactionCard` com props para ícone, cor e layout. |
| Centralizar modais | O modal de seleção de plataforma (fechar-dia) e o de manutenção compartilham estilos; criar `BaseModal` com header, conteúdo e botões padronizados. |

### 3.2 Padronização de Estilos

| Problema | Solução |
|----------|---------|
| Cores hardcoded | Usar `constants/AppColors.ts` em todo o projeto. Hoje há mistura de `#4CD137`, `#FF4757`, `#FFA502`, `#1E1E1E`, etc., que já existem ou poderiam existir em `AppColors`. |
| Estilos inline | Reduzir `style={{ flex: 1 }}`, `style={{ marginLeft: 12 }}` etc. — mover para `StyleSheet` ou componentes de layout (`Row`, `Column`). |
| Cores divergentes | `AppColors.danger` é `#FF4D4D`, mas em vários lugares usa-se `#FF4757`. Unificar a paleta. |

### 3.3 Formatação e Linting

| Problema | Solução |
|----------|---------|
| Sem Prettier | Não há `.prettierrc` nem formatação automática. Recomendado adicionar Prettier com indentação de 2 espaços. |
| Sem ESLint config explícita | O projeto usa `expo lint`; vale configurar regras mais rígidas (`no-console` em prod, `@typescript-eslint/no-explicit-any`, etc.). |
| Uso de `any` | Em `financeiro.tsx` e `DataContext` há `any` em resultados do banco. Substituir por interfaces tipadas. |

### 3.4 Utilitários Recomendados

```
utils/
  parseMoney.ts      // parseFloat com replace e validação
  formatDate.ts      // formatação de datas em pt-BR
  formatCurrency.ts  // R$ X.XXX,XX
```

### 3.5 Consistência de Indentação

O código usa 2 espaços de forma geral. Pontos de atenção:

- Alguns blocos longos de JSX poderiam ser quebrados em linhas para melhor legibilidade.
- Garantir que `"editor.tabSize": 2` e `"editor.insertSpaces": true` estejam configurados no `.vscode/settings.json` para manter consistência.

---

## 4. Próximos Passos — Funcionalidades de Alto Valor

### 4.1 Integração com Extrato de Apps (Uber / 99)

**Problema:** O motorista precisa digitar manualmente ganhos por app ao fechar o turno, o que gera erros e perda de tempo.

**Solução:** Oferecer upload ou importação do extrato em PDF/CSV das plataformas. Com um parser simples (ou integração futura via API, quando disponível), o app preenche automaticamente as corridas e valores.

**Impacto:** Menos tempo de lançamento, menor chance de erro e maior confiança nos números.

**Complexidade:** Média (parsing de PDF/CSV) a alta (API oficial).

---

### 4.2 Relatório de Lucratividade por Horário e Região

**Problema:** O motorista não sabe em que horários ou dias da semana ele lucra mais.

**Solução:** Usar os dados de turnos e corridas para gerar:

- Melhores horários (manhã, tarde, noite, madrugada).
- Melhores dias da semana.
- Sugestões como: “Você fatura em média 23% mais às sextas à noite” ou “Sábado às 22h é seu horário mais rentável”.

**Impacto:** Ajuda o motorista a otimizar a agenda, aumentando ganho por hora trabalhada.

**Complexidade:** Baixa a média — os dados já existem; basta criar queries e visualizações (gráficos de barras por hora/dia, heatmap, etc.).

---

## 5. Resumo Executivo

| Categoria | Status | Ação Prioritária |
|-----------|--------|------------------|
| Bugs | ⚠️ Atenção | Remover seed em produção; adicionar guard em fechar-dia; corrigir sincronização de KM em iniciar-dia e abastecer. |
| Arquitetura | ⚠️ Melhorável | Criar camada de serviços/repositórios para o banco; considerar divisão do DataContext. |
| Boas Práticas | ⚠️ Melhorável | Adicionar Prettier/ESLint; padronizar cores e componentes; criar utilitários de parsing. |
| Próximos Passos | ✅ Oportunidade | Implementar importação de extratos e relatório de lucratividade por horário. |

---

*Relatório gerado com base em análise estática do código. Recomenda-se validação em ambiente de desenvolvimento antes de aplicar alterações em produção.*
