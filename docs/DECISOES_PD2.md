# Decisões de produto — Gestor Motorista / PD2

**Referência:** alinhamento com o responsável pelo projeto, 14/11/2026.
**Status:** requisitos aprovados; **não** significa que já estejam implementados.

## Escopo obrigatório para a banca do PD2

- Suporte a **transporte de passageiros, entregas e atendimento externo/domiciliar**, além do uso pessoal.
- Rastreamento automático e manual estabilizados, turnos por atividade profissional, histórico e classificação dos deslocamentos.
- **Semáforo de lucratividade** e **captura automática de receitas**: entram no escopo do PD2, condicionados a avaliação das integrações e permissões reais de cada plataforma.
- Cadastro/autenticação, login Google, backend em nuvem e painel administrativo: objetivos declarados para a banca, sujeitos à priorização, segurança e integração. Preferências de plataforma: Supabase e Vercel.
- **Fora do PD2:** gestão de frotas em produto próprio e IA conversacional.

## Regras de turno e detecção (D1–D4)

- A detecção automática pode continuar durante um turno explícito, **mas não deve criar deslocamentos independentes duplicados**: dados associados ao turno ativo.
- Deslocamentos pessoais detectados automaticamente: comportamento configurável — registro silencioso pendente ou uma única pergunta por deslocamento.
- Lembrete diário de pendências: **21h por padrão**, configurável; enviar **no máximo um resumo por dia** e somente com pendências existentes.
- Adaptação ao comportamento: o app poderá **sugerir** outro horário com base na rotina; **nunca alterar automaticamente sem confirmação do usuário**.
- Catálogo de atividades: passageiros (Uber/99/inDrive, táxi, transporte particular), entregas (iFood, entregas próprias, SPX/Shopee, Mercado Livre), fretes/cargas, atendimento domiciliar (eletricista, encanador, instalador, técnico de informática, manutenção), serviços externos e atividade personalizada.
- Usuário poderá cadastrar várias atividades e selecionar uma ao iniciar um turno. Plataforma específica **opcional**.

## Distâncias e hodômetro (D6)

A identificação da origem do hodômetro final foi adiada para depois do PD2. O semáforo de ofertas tem prioridade no PD2.

- Distância GPS é uma **estimativa**, usada para sugerir quilometragem e hodômetro final.
- Usuário confirma ou corrige o valor; preservar **proveniência**: `gps_estimated` (estimativa aceita sem verificação), `user_verified` (usuário declara ter conferido no painel) e `user_adjusted` (valor ajustado sem declaração de conferência).
- Exibir adequadamente estimativa e leitura/valor informado, sem confundi-los com medição direta do odômetro físico.
- Exclusão de registros antigos **não deve retroceder automaticamente o hodômetro atual**.

## Mapas (D7)

- Deslocamento individual: trajeto GPS real em polyline, origem, destino, distância, tempo e paradas significativas.
- Turno: visão consolidada dos **segmentos**, com acesso aos detalhes.
- Área de atuação agregada: **complementar e opcional**, nunca substituto para o trajeto ou fonte para cálculo de distância.
- Não conectar artificialmente lacunas significativas de GPS como se fossem o caminho realmente percorrido.

## Retenção e descarte (D5)

- Permitir descartar viagens detectadas por engano e pendentes; confirmar exclusão de viagens consolidadas; analisar vínculos financeiros/turnos e recalcular indicadores afetados.
- Lixeira: 7 dias por padrão, configurável para exclusão imediata ou 30 dias.
- Pontos GPS brutos: 30 dias após classificação; polyline para mapa: 12 meses por padrão (configurável para 30/90 dias ou 12 meses).
- Pendências: lembrar classificação antes de 90 dias; **não apagar silenciosamente**.
- Registros resumidos de data, veículo, finalidade, distância e hodômetro: manter enquanto necessários ao histórico e à conta. Receita/despesa: conforme necessidades e obrigações aplicáveis.
- Logs técnicos: retenção orientada à finalidade, tipicamente 7–30 dias.
- Disponibilizar consulta, exportação, exclusão de trajetos, recuperação dentro do prazo da lixeira e eliminação de dados pessoais quando cabível. Alcançar backups conforme ciclo de retenção.

## Limites e evidências de implementação

Este documento registra decisões de produto. Requisitos ainda precisam virar histórias, critérios de aceite, migrações SQLite, testes e validação nos aparelhos Android. **Não** usar este documento como prova de que as funções estão prontas.
