# 🚗 Gestor de Motorista (Uber Lucrativo)

> **Transforme suas corridas em um negócio rentável.**

## 📖 Sobre o Projeto

Este aplicativo foi desenvolvido com um objetivo claro: profissionalizar a gestão financeira de **Motoristas de Aplicativo** (Uber, 99, Indriver).

A maior dor da categoria hoje não é a falta de corridas, mas a falta de clareza sobre os custos. Muitos motoristas trabalham horas a fio sem saber se estão tendo lucro real ou apenas "trocando dinheiro" com o posto de gasolina.

O **Gestor de Motorista** resolve isso entregando métricas de empresas (Custo por Km, Lucro por Hora, Margem Líquida) em uma interface simples e direta.

## 📘 O Método (E-Book & Ferramenta)

Este software não é apenas um "bloco de notas". Ele é a ferramenta prática de uma metodologia que desenvolvi.

Criei um **E-Book Exclusivo** focado em ensinar motoristas a enxergarem sua atividade como uma **Empresa de Transporte**. O App serve para aplicar no dia a dia os conceitos ensinados no livro:
* Precificação correta da corrida.
* Gestão de custos variáveis (Combustível/Manutenção).
* Definição e acompanhamento de Metas Financeiras.

## 🚀 Funcionalidades Atuais

* **Dashboard Executivo:** Visão em tempo real do Caixa, Horas Trabalhadas e Progresso da Meta Mensal.
* **Cálculo de Custo Real:** Algoritmo que cruza o preço do combustível com a média de consumo para gerar o custo exato por Km rodado.
* **Gestão de Abastecimento Inteligente:** Utiliza a lógica de "Tanque Cheio a Tanque Cheio" para calcular a média de consumo (Km/L) com precisão matemática.
* **Relatórios Visuais:** Gráficos interativos (Pie Charts) detalhando a distribuição de receita entre as plataformas (Uber vs 99).
* **Offline First:** Banco de dados local. O app funciona 100% sem internet, garantindo velocidade e privacidade.

## 🛠️ Tecnologias Utilizadas

O projeto foi construído utilizando as tecnologias mais modernas e performáticas do mercado mobile:

* **Linguagem:** [TypeScript](https://www.typescriptlang.org/) (Para robustez e segurança de código)
* **Framework:** [React Native](https://reactnative.dev/) com [Expo](https://expo.dev/)
* **Banco de Dados:** SQLite (Via `expo-sqlite`)
* **Navegação:** Expo Router (File-based routing)
* **Visualização de Dados:** React Native Gifted Charts
* **Gerenciamento de Estado:** React Context API

## 🔎 Telemetria de Erros (Sentry)

O app já possui integração de telemetria pronta via `utils/telemetry.ts`.

Para habilitar o envio de eventos:

1. Copie `.env.example` para `.env`.
2. Preencha `EXPO_PUBLIC_SENTRY_DSN` com o DSN do seu projeto Sentry.

Sem DSN, a telemetria permanece desativada automaticamente.

## 🚀 Release e Rollout

Processo de release com EAS e GitHub Actions:

- Guia completo: `docs/RELEASE.md`

## 🔜 Roadmap (Próximos Passos)

Estamos constantemente evoluindo. As próximas atualizações incluirão:
- [ ] Backup de dados em Nuvem.
- [ ] Exportação de relatórios mensais em PDF/Excel.
- [ ] Módulo de manutenção preventiva do veículo.

## 📱 Contato & Redes Sociais

Quer saber mais sobre o projeto, acompanhar o desenvolvimento ou adquirir o E-Book?

📷 **Siga no Instagram:** [@t1p3r31r4](https://www.instagram.com/t1p3r31r4/)

---
Desenvolvido com 💻 e ☕ por **Tiago Jesus Pereira**.