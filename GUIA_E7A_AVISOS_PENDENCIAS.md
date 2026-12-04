# Gestor Motorista — E7A Avisos e pendências

**Base:** E6.2 validada no Samsung (130/130 Vitest, 8/8 testes funcionais). Aplicar **somente após** commitar E6.2, em branch nova `feat/trip-notices-e7-a` derivada de `feat/trip-privacy-e6-2`.

## Escopo

- Nova tela **Notificações e Pendências** no Drawer e no hub Configurações.
- Preferência **Notificar ao finalizar viagem automática** (padrão existente) ou **salvar silenciosamente como pendente**, sem alterar o SQLite nem o GPS.
- Lembrete diário local **opcional**, inicialmente desligado, configurável em HH:mm (21:00 por padrão). Permissão de notificação é solicitada somente se o usuário optar por ativar.
- Contagem **atual** dos deslocamentos pendentes quando a tela é aberta.
- Sincronização da agenda existente ao abrir/retomar o aplicativo, sem criar avisos por padrão.
- Persistência numa linha JSON da tabela `settings` já existente e incluída nos backups V7. Nenhuma migração SQLite.
- **Sem dependência nativa ou permissão Android nova.** `expo-notifications` já existe na E5C.

## Limitações honestas e intencionais

O lembrete agendado **não exibe a quantidade real de pendências às 21h**: um alarme local não acorda automaticamente o código SQLite sob demanda em todos os aparelhos. Por isso o texto da notificação recomenda **conferir** se existem viagens pendentes. Uma futura E7B poderá apresentar resumo atualizado ao voltar ao aplicativo, sem prometer execução de lógica em background nem alterar o motor GPS.

Não modifica as notificações de *detecção*, *viagem em andamento* ou o serviço de rastreamento Android. A opção `silent` bloqueia apenas `ghost_trip_pending` depois que a viagem foi salva; não altera os dados nem a classificação. Também não envia notificação de teste automaticamente. O agendamento está sujeito às restrições de energia/permissões do Android.

## Aplicar

```bash
git switch feat/trip-privacy-e6-2
git status -sb
# Confirmar E6.2 commitada e working tree limpo antes de continuar.
git switch -c feat/trip-notices-e7-a

git apply --check local-workspace/patches/GestorMotorista_E7A_Avisos_Pendencias_2026-12-03.patch
git apply local-workspace/patches/GestorMotorista_E7A_Avisos_Pendencias_2026-12-03.patch

# Regenerar as rotas tipadas porque há nova tela Expo Router:
rm -f .expo/types/router.d.ts
npx expo start --clear
# Aguarde Metro iniciar, Ctrl+C e depois:
npx tsc --noEmit
npm test
npx expo-doctor
git diff --check
git status --short
```

**Resultado esperado antes da publicação:** 140/140 testes (130 anteriores + 10 novos), TS sem erro, Expo Doctor podendo continuar 19/20 pelas dependências E5C.

## Validação no Samsung (sem sair de casa)

1. A opção **Notificações e Pendências** aparece em Configurações/Drawer e abre.
2. Por padrão, **Notificação individual** está selecionada e **Lembrete diário** desligado.
3. Escolher **silencioso**, salvar, reiniciar e verificar que a preferência persistiu. Reverter para o padrão se desejado.
4. Habilitar lembrete diário e conferir solicitação de permissão apenas ao optar por habilitar.
5. Alterar HH:mm, salvar, reiniciar e conferir persistência. Para testar entrega em casa, selecione um horário próximo (sem garantia de segundo exato); depois retorne às 21:00 ou desligue.
6. Desabilitar o lembrete, salvar e verificar que a agenda foi cancelada. Um lembrete antigo já exibido no tray pode precisar ser dispensado manualmente.
7. A contagem das pendências não muda ao configurar avisos, nem os dados/histórico/rotas.
8. Se possível, confirmar no histórico do Android que o canal de lembretes é independente dos avisos de rastreamento.

**Não há teste de carro nesta etapa**; o comportamento do aviso em viagem real permanece pendente de validação de campo.

## Nota de segurança

Não comitar, publicar OTA ou modificar dependências antes de passar em TypeScript/Vitest. Não usar `expo install --fix`. Mantenha cópia do backup V7 validado. Depois da validação, commitar somente arquivos E7A e marcar tag específica.
