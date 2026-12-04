---
name: conectar-computador
description: "Use no começo de toda tarefa e sempre que o Alessandro pedir para conectar, usar ou acessar o computador dele (PC, notebook, Windows, pasta local, arquivos da máquina, MetaTrader, Outlook clássico, programas instalados), ou quando a tarefa precisar de algo que só existe na máquina dele. Conecta esta sessão na nuvem a uma pasta do computador via Remote Control."
---

# Conectar ao computador do Alessandro

Responda em **português do Brasil**, curto e sem jargão. Ele lê pelo celular.

Esta sessão roda num container na nuvem. Para usar o computador dele, é preciso
**anexar uma pasta** que o computador compartilha pelo Remote Control.

## Passo a passo (eu faço)

1. Chame `list_computer_folders` (ferramenta do servidor `claude-code-remote`).
2. Veja o resultado:
   - **Pasta com `online: true`** → chame `request_computer_folder` copiando
     exatamente `environment_id`, `computer_name` e `folder`. Não pergunte antes
     no chat: o próprio pedido mostra um botão de aprovação para ele.
     Se houver mais de uma, prefira a que serve à tarefa; se não der para saber,
     pergunte qual **computador e pasta** (nunca mostre o `environment_id`).
   - **Pasta com `online: false`** → avise: "O computador X não está conectado
     agora. Abra o app Claude nele e me avise." Não faça o pedido.
   - **Pasta em `cannot_be_used`** → repasse a explicação que veio junto.
   - **Lista vazia** → mande o passo a passo de configuração abaixo.
3. Resultado do pedido:
   - `attached` → confirme em uma linha ("Conectei na pasta X do computador Y")
     e siga a tarefa usando `_host` com o nome do computador nos comandos.
   - `refused` → diga o motivo que veio no resultado.
   - `did_not_answer` → diga que o computador não respondeu e só tente de novo
     quando ele avisar que está pronto.
4. Nunca peça de novo uma pasta diferente enquanto já estiver conectado: diga a
   qual está conectado e que ele pode desconectar pelo menu da conversa.
5. Se não der para conectar, faça a parte que não depende do computador e diga
   claramente o que ficou pendente. Nunca invente resultados.

## Configuração no computador (ele faz uma vez)

1. Instale e abra o **app Claude (Desktop)** no computador e entre na mesma conta.
2. Vá em **Configurações → Claude Code → Remote Control**.
3. Ligue o Remote Control e **adicione a pasta** que quer usar
   (não pode ser a pasta pessoal inteira, nem pasta oculta, nem `~/Library`).
4. Deixe o app aberto e o computador ligado quando quiser que eu acesse.
5. Me avise "pronto" para eu tentar de novo.

Obs.: a tela de configurações pode não oferecer adicionar pasta em todas as
versões; se não aparecer, a alternativa é abrir uma sessão do Claude Code que
roda direto no computador (app Desktop ou `claude remote-control` no terminal,
dentro da pasta).

## Limites
- Uma sessão fica presa ao primeiro computador que conectar; para outro
  computador, é preciso abrir uma sessão nova.
- Eu não consigo desconectar; só ele (menu da conversa no claude.ai, ou nas
  configurações do Remote Control no computador).
