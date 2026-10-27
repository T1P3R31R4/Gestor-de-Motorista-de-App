# 🚗 Gestor Motorista

> **Plataforma universal de gestão veicular, inteligência financeira e suporte preditivo para proprietários de veículos e motoristas profissionais.**

---

## 📖 Sobre o Projeto

O **Gestor Motorista** é um projeto de software desenvolvido como trabalho acadêmico para a disciplina de **Projeto de Desenvolvimento 2 (PD2)** do curso de **Análise e Desenvolvimento de Sistemas (ADS)**.

A proposta evoluiu de um gerenciador restrito para motoristas de aplicativos para uma **plataforma universal de gestão veicular**. O aplicativo atende desde o condutor que utiliza o veículo apenas para passeio, transporte da família ou deslocamento ao trabalho, até motoristas e entregadores profissionais que exercem atividade remunerada com seu(s) veículo(s).

### 🎯 Público-Alvo Ampliado
* **Uso Particular / Passeio:** Proprietários de um ou mais veículos de passeio (carros, motos) que buscam controle de combustível, histórico mecânico e planejamento de custos fixos (IPVA, seguros).
* **Uso Profissional / Remunerado:** Motoristas de aplicativo de transporte de passageiros (Uber, 99, Indriver), entregadores de logística e e-commerce (SPX, Mercado Livre Envios Extra, Shopee, iFood), freteiros e caminhoneiros.

---

## ⚡ Diferenciais & Recursos Avançados

O aplicativo atua como um assistente de gestão inteligente, combinando o conceito **Local-First** com automações e Inteligência Artificial:

- 🟢 **Popup "Semáforo" de Lucratividade:** Avaliação visual em tempo real para chamadas e rotas de trabalho, sinalizando instantaneamente se a corrida/entrega é lucrativa (Verde), mediana (Amarelo) ou inviável (Vermelho).
- 📍 **Rastreamento Automático de Deslocamento:** Registro inteligente de turnos e rotas via GPS, reduzindo a necessidade de digitação manual de quilometragem e horários.
- 📲 **Captura Automática de Ganhos:** Leitura/integração automática de relatórios de faturamento de múltiplas plataformas operacionais (Uber, 99, Indriver, SPX, Mercado Livre Envios Extra, etc.).
- 🤖 **AI Agent Integrado (Ollama Nuvem):** Agente de Inteligência Artificial para interação via chat. Executa/auxilia ações diretas no app (ex: lançamento de despesas por comandos flexíveis) e gera diagnósticos preditivos de manutenção, previsão do tempo e análises financeiras.
- 🔒 **Backup e Restauração Amigável:** Recuperação rápida e intuitiva de histórico via upload de arquivo `.json` local ou sincronização via conta de e-mail (estilo WhatsApp), sem exigência de manipulação de código por parte do usuário.

---

## 🚀 Funcionalidades por Módulo

### 🏢 Módulo de Uso Pessoal (Passeio / Família)
- Cadastro e alternância entre múltiplos veículos.
- Gestão e cálculo de consumo real de combustível ($Km/L$).
- Histórico de manutenção e alertas preventivos baseados no odômetro.
- Simulador de Fundo de Reserva para custos anuais fixos.

### 💼 Módulo Profissional (Atividade Remunerada)
- **Dashboard de BI em Tempo Real:** Métrica de Lucro/Hora, Custo por $Km$, Caixa Atual e Cofre Operacional.
- **Análise Temporal e Tendências:** Comparativo de rentabilidade entre turnos (Dia vs. Noite), mapa de calor financeiro e recomendação das melhores janelas de trabalho no mês.
- **Relatórios Contábeis:** Exportação de balanços operacionais para fins de controle e declaração fiscal.

---

## 🛠️ Arquitetura Tecnológica

O sistema utiliza uma abordagem híbrida para garantir autonomia e velocidade no dispositivo móvel, recorrendo à nuvem apenas para serviços avançados:

- **Ecossistema Mobile:** [TypeScript](https://www.typescriptlang.org/) + [React Native](https://reactnative.dev/) com [Expo](https://expo.dev/) (SDK 57).
- **Armazenamento Local (Offline-First):** SQLite para persistência total do fluxo de caixa e histórico de veículos sem necessidade de conexão com a internet.
- **Backend & AI Service:** API RESTful conectada ao motor LLM (**Ollama**) hospedado em ambiente de servidor (VPS / Docker) para processamento assíncrono dos insights de IA.
- **Telemetria de Erros:** Integração pronta com [Sentry](https://sentry.io/).

---

## 👥 Equipe de Desenvolvimento

Projeto desenvolvido no âmbito acadêmico do curso de Análise e Desenvolvimento de Sistemas (ADS) por:

* 💻 **Tiago Jesus Pereira** — [*Instagram*](https://www.instagram.com/t1p3r31r4/)
* 💻 **Felipe Piske Teles** — [*Instagram*](https://www.instagram.com/felipepteles/)

---

## 📄 Licença e Uso Acadêmico

Este repositório contém o código-fonte e as especificações de engenharia de software desenvolvidos para a disciplina de **Projeto de Desenvolvimento 2 (PD2)**. Todos os direitos reservados aos autores.