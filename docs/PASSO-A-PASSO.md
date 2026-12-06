# 💸 Giro: passo a passo

Guia simples para instalar e usar o Giro e continuar o desenvolvimento dele.

---

## 1. Links importantes

| O quê | Link |
|---|---|
| **App (computador e celular)** | https://alessandromiranda-dev.github.io/hello-world/ |
| **App Android (APK)** | https://github.com/alessandromiranda-dev/hello-world/releases/download/android-latest/giro.apk |
| Código do app | https://github.com/alessandromiranda-dev/hello-world |

---

> ⚠️ **O endereço mudou (dez/2026).** Sua conta do GitHub passou de `cabousb` para `alessandromiranda-dev`, e o link do site mudou junto. Se você instalou o Giro pelo link antigo (`cabousb.github.io`):
> 1. Abra o app antigo e faça **Backup → Exportar backup**. Guarde o arquivo.
> 2. Instale o Giro pelo **link novo** acima.
> 3. No app novo, use **Backup → Importar** com o arquivo salvo.
> 4. Depois disso, pode remover o app antigo.
>
> O **APK do Android não muda**: continue atualizando pelo link do APK.

---

## 2. Como instalar

### 💻 No computador (Windows, Mac ou Linux)
1. Abra o **Google Chrome** ou o **Microsoft Edge**.
2. Entre em **https://alessandromiranda-dev.github.io/hello-world/**
3. Clique no botão **Instalar**, no topo do app. Se ele não aparecer, clique no ícone de **monitor com setinha** no canto direito da barra de endereço.
4. Clique em **Instalar** na janelinha que aparecer.
5. O Giro aparece no menu Iniciar e na área de trabalho. Daí em diante, abra pelo ícone.

### 📱 No Android: opção 1, pelo Chrome (mais simples)
1. Abra o link do app no **Chrome**.
2. Toque em **Instalar** no topo, ou no menu **⋮ → Instalar app**.

### 📱 No Android: opção 2, o APK (app "de verdade")
1. No celular, abra o link do **APK** (tabela acima). O arquivo `giro.apk` será baixado.
2. Abra o arquivo, pela notificação do download ou em **Arquivos → Downloads**.
3. Na primeira vez, o Android pede **"Permitir desta fonte"**. Ative essa opção e volte.
4. Toque em **Instalar**. Se aparecer um aviso do Play Protect, toque em **Instalar mesmo assim**. É normal para apps instalados fora da loja.
5. **Para atualizar:** baixe o APK de novo e instale por cima. Os dados continuam.

### 📱 No iPhone ou iPad
1. Abra o link do app no **Safari**. No Chrome do iPhone isso não funciona.
2. Toque em **Compartilhar** (o quadrado com a seta ↑).
3. Toque em **Adicionar à Tela de Início** e depois em **Adicionar**.

---

## 3. Como usar no dia a dia

1. **Lançamentos:** toque no **+** (no centro, embaixo, no celular) e registre cada entrada e cada saída. Marque **recorrente** no que se repete todo mês, como salário, aluguel e assinaturas. No mês seguinte, use a faixa **"lançar os recorrentes do mês passado"**.
2. **Importar extrato:** para não digitar tudo, traga as movimentações do banco.
   1. No app ou site do seu banco, exporte o extrato em **OFX** (melhor) ou **CSV**.
   2. No Giro, vá em **Lançamentos → Importar** (ou **Mais → Importar extrato**) e escolha o arquivo.
   3. Confira a lista. O app sugere as categorias e já desmarca o que repetiria e o pagamento da fatura do cartão.
   4. Toque em **Importar**. O arquivo é lido no próprio aparelho e não vai para a internet.
3. **Início:** mostra quanto sobrou no mês, as dicas do que fazer agora e onde você mais gasta.
4. **Dívidas:** cadastre cada dívida com o saldo, os **juros ao mês** (está no contrato ou na fatura) e a parcela mínima. O app mostra **qual pagar primeiro** e em quantos meses você fica livre delas.
   - **Avalanche:** paga primeiro a de maior juros. É o que economiza mais.
   - **Bola de neve:** paga primeiro a de menor saldo. Dá motivação.
   - Cartão rotativo e cheque especial vêm sempre primeiro.
   - **Importar extrato:** em vez de digitar tudo, baixe o extrato no app do banco (formato **OFX**, ou **CSV**) e toque em **Lançamentos → Importar extrato**. Confira a lista, ajuste a categoria se precisar e toque em **Importar**. O que já foi lançado e o pagamento da fatura do cartão vêm desmarcados.
5. **Sobras:** diz onde colocar o dinheiro que sobra. A ordem é: quitar dívida cara → montar a reserva de emergência → investir. Informe ali quanto você já tem guardado.
6. **Metas:** crie objetivos (viagem, celular novo...) com valor e prazo. O app diz quanto guardar por mês.
7. **Investir:** é uma trilha de 4 níveis (reserva → renda fixa → fundos imobiliários → ações). Cada nível só libera quando a base está em dia e você acerta o quiz do nível anterior. Mostra as taxas do dia (Selic, CDI, IPCA).
8. **SPC/Serasa:**
   1. Consulte seu CPF de graça nos sites oficiais que aparecem na tela.
   2. Registre cada pendência no app. Ele avisa quando passa de **5 anos** (aí você tem direito de pedir a exclusão) e lembra você de consultar de novo a cada 30 dias.
9. **Guia jurídico:** escolha a sua situação. O app mostra seus direitos, onde reclamar e **gera uma carta de reclamação** pronta para copiar.
   > É informativo e não substitui advogado ou Defensoria Pública.
10. **Aparência:** no menu (ou em **Mais**, no celular), escolha Claro, Escuro ou Automático.

---

## 4. Backup e troca de aparelho (importante!)

- Seus dados ficam **só no aparelho**. Nada vai para a internet.
- **Cada aparelho e cada forma de instalar tem os próprios dados.** O app do computador, o do celular pelo Chrome e o APK são bancos diferentes.
- Para **não perder nada**, entre de vez em quando em **Backup → Exportar backup** e guarde o arquivo `.json`, por exemplo no Google Drive.
- **Para passar os dados de um aparelho para outro:**
  1. No aparelho antigo, use **Exportar**.
  2. Mande o arquivo para o aparelho novo (WhatsApp, Drive, e-mail).
  3. No aparelho novo, use **Backup → Importar**. Atenção: importar **substitui** o que estiver lá.

---

## 5. O que foi feito até agora (linha do tempo)

Várias conversas com o Claude construíram o app nesta ordem:

| # | O que entrou |
|---|---|
| PR #1 | App criado: lançamentos, painel, dívidas, sobras, SPC/Serasa, guia jurídico e backup. Virou PWA instalável e foi publicado no GitHub Pages. |
| PR #2 | Dependências atualizadas e alertas de segurança zerados. |
| PR #3 | App mais rápido para abrir (as telas carregam só quando são usadas). |
| PR #4 | Visual novo, no estilo de apps de banco: abas embaixo, botão + e lançamento rápido. |
| PR #5 | Modo escuro. |
| PR #6 | Metas de economia. |
| PR #7 | Trilha de investimentos com travas, quiz e taxas do dia. O app também passou a se atualizar sozinho quando volta para a tela. |
| PR #8 | App Android (APK) gerado automaticamente a cada atualização. |
| PR #9 | Skill do projeto (`giro-financas`) e este passo a passo. |
| PR #10 | Guia para recriar o app do zero e scripts que testam tudo no navegador. |
| PR #11 | **Importar extrato do banco** (OFX e CSV), lido no próprio aparelho. |
| PRs #12 a #26 | Dois apps de estudo de trading no mesmo site: o Radar de Confluências e a Arena de Estratégias. Foram **descontinuados e removidos no PR #29**. |
| PR #27 | Novos alertas de segurança do GitHub resolvidos (dependência `tar`). |
| PR #29 | Remoção do Radar e da Arena. O site voltou a ter só o Giro. |
| Último PR | Este passo a passo e a skill atualizados para continuar num **Projeto do Claude Code**. |

**Toda vez que algo novo entra na `master`, o site e o APK se atualizam sozinhos em poucos minutos.**

---

## 6. Como pedir mudanças novas ao Claude

1. Abra uma conversa nova no **Claude Code** com o repositório **alessandromiranda-dev/hello-world**.
2. Peça o que quiser, por exemplo: *"adiciona um gráfico de gastos por semana no Giro"*.
3. O Claude carrega sozinho a skill **giro-financas** (em `.claude/skills/giro-financas/`), que tem todo o histórico e as regras do app. Você não precisa explicar tudo de novo.
4. Antes de publicar, ele roda o **verificador**, que testa o app inteiro no navegador (celular e computador, claro e escuro). Para rodar você mesmo, na pasta do projeto:
   ```bash
   bash .claude/skills/giro-financas/scripts/verificar.sh
   ```
   No fim aparece **"Tudo certo."** ou o que falhou.
5. Quando ele terminar, peça: *"abre o PR e faz o merge"*. A publicação é automática.

**Fora do Claude Code (claude.ai):** se você enviou o arquivo `giro-financas.skill` em **claude.ai → Configurações → Skills**, as conversas normais do Claude também conhecem o Giro.

**Ideias que ficaram para depois:**
- Conectar direto nos bancos (Open Finance) por uma empresa intermediária, como a Pluggy. É pago e precisa de um servidor.
- Publicar na Play Store.
- Testar o APK num celular de verdade.

---

## 7. Recriar do zero (para estudar)

Quer aprender fazendo? O guia **[recriar-do-zero.md](../.claude/skills/giro-financas/references/recriar-do-zero.md)** refaz o Giro em etapas, na mesma ordem em que ele foi construído. Cada etapa traz os comandos, os arquivos do projeto para ler e um exercício.

| Etapa | O que você aprende |
|---|---|
| 0. Preparar | Instalar Node 22, Git e VS Code |
| 1. A base | React + TypeScript com Vite, regras de negócio testadas (Vitest), banco no navegador (Dexie/IndexedDB) |
| 2. PWA e publicação | Service worker, manifest, publicar sozinho com GitHub Actions no GitHub Pages |
| 3. Segurança | `npm audit`, atualizar versões grandes, `overrides` |
| 4. Abrir mais rápido | Code splitting com `React.lazy` |
| 5. Visual | Layout de celular, componentes reutilizáveis, ícones, campos de dinheiro em reais |
| 6. Modo escuro | Cores por variáveis CSS e tema sem piscar |
| 7. Metas | Migração de banco sem perder dados e testes com banco falso |
| 8. Investir | Buscar dados na internet (CORS), cache offline, travas e quiz |
| 9. App Android | Capacitor, assinatura do APK e geração automática |
| 10. Documentar | Como funciona uma skill do Claude |

**Dica de estudo:** faça uma etapa por vez num projeto novo, compare com o código do Giro e só depois passe para a próxima.

---

## 8. Continuar num Projeto do Claude Code

Para seguir com o Giro num projeto só dele, sem depender das conversas antigas:

1. Abra **claude.ai/code** e crie um **projeto novo**, com o nome **Giro**.
2. Ligue o projeto ao repositório **`alessandromiranda-dev/hello-world`**.
3. Nas **instruções do projeto**, cole este texto:

   ```
   Este projeto é o Giro, meu app de finanças pessoais (repositório alessandromiranda-dev/hello-world, branch principal master).
   Antes de qualquer tarefa, use a skill giro-financas (.claude/skills/giro-financas): ela tem o histórico, as regras do app e como testar e publicar.
   Fale comigo em português, com respostas curtas e sem jargão: eu leio pelo celular.
   Pode fazer as coisas por mim. Abra PR para a master e só faça o merge quando eu pedir.
   Antes de abrir PR, rode o verificador da skill (scripts/verificar.sh).
   ```

4. Para a primeira conversa no projeto, mande algo como:
   *"Lê a skill giro-financas e me diz se está tudo funcionando (site e APK)."*
5. A skill carrega sozinha em toda conversa do projeto, porque está salva no repositório. Para que as conversas normais do Claude (fora do Code) também conheçam o Giro, salve o arquivo **`giro-financas.skill`** na sua conta: toque em **"Salvar skill"** no cartão do arquivo, ou envie em **claude.ai → Configurações → Capacidades → Skills**.

**Tudo está guardado no GitHub.** Pode apagar as conversas antigas: o código, a skill e este passo a passo estão na `master`.
