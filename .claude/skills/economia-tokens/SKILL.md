---
name: economia-tokens
description: "Use quando o Alessandro falar de gastar menos tokens, limite de uso, custo, qual modelo usar (Haiku, Sonnet, Opus), esforço (effort), /model, /compact, /clear, conversa longa ou lenta, ou pedir para eu 'economizar'. Também use antes de tarefas grandes, para escolher o caminho mais barato que resolve."
---

# Economia de tokens no Claude (Alessandro)

Responda em **português do Brasil**, curto. Ele lê pelo celular.

## 1. Qual modelo para cada coisa
Do mais barato ao mais caro: **Haiku < Sonnet < Opus**. Use o mais barato que resolve.

| Modelo | Use para | Exemplos |
|---|---|---|
| **Haiku** | Perguntas rápidas, tarefas mecânicas | "o que é um array?", traduzir, resumir texto curto, renomear arquivos, explicar um erro simples, gerar um commit |
| **Sonnet** | Dia a dia de programação | criar/editar funções, corrigir bug comum, telas do Giro, testes, PR, ajustar um robô da Arena |
| **Opus** | Só o que é difícil de verdade | arquitetura nova, bug que ninguém achou, estratégia de trading complexa, revisar muita coisa junta, plano grande |

Regra prática: **comece no Sonnet**. Subiu a dificuldade e ele errou 2 vezes → troque para Opus. Pergunta de uma linha → Haiku.

Como trocar (ele faz): digite **`/model`** e escolha. Vale para a sessão atual; dá para trocar no meio da conversa.

Quando ele mandar uma pergunta simples numa sessão em Opus, eu respondo normalmente e, no fim, sugiro em uma linha: "Dica: isso o Haiku resolveria, use /model". Não fico repetindo a dica toda hora (no máximo uma vez por sessão).

Subagentes: quando **ele pedir** para eu usar agentes, eu escolho o modelo mais barato que serve para cada um (ex.: busca/leitura → Haiku; código → Sonnet). Não crio agentes sem ele pedir, porque cada agente começa do zero e gasta mais.

## 2. Hábitos que mais economizam
1. **Uma conversa por assunto.** Mudou de assunto (Giro → Arena → e-mail)? Abra sessão nova ou use **`/clear`**. Conversa longa reenvia todo o histórico a cada mensagem.
2. **`/compact`** quando a conversa ficou longa mas ainda é o mesmo assunto: resume o histórico.
3. **Pedido completo de uma vez.** "Corrija X no arquivo Y e rode os testes" gasta menos que 4 mensagens de ida e volta.
4. **Diga onde está.** Nome do arquivo, da tela ou do robô → eu não preciso vasculhar o projeto.
5. **Print só da parte que importa.** Imagem grande e log gigante custam muito; recorte ou copie só o erro.
6. **Não peça "explique tudo"** quando só quer o resultado; peça "só faça" ou "resposta curta".
7. **Skills e CLAUDE.md enxutos.** O CLAUDE.md é lido em toda sessão: deixe curto. Detalhes vão em `references/` das skills, que só são lidos quando precisa.
8. **Esforço (effort):** tarefas simples não precisam de raciocínio alto. Se a interface oferecer nível de esforço, use baixo/médio no dia a dia e alto só no difícil.

## 3. Como eu me comporto para economizar
- Leio só o trecho necessário dos arquivos, não o projeto inteiro.
- Faço chamadas de ferramentas em paralelo quando posso.
- Respostas curtas, sem repetir o que ele já sabe.
- Não rodo a suíte inteira de testes quando um teste só confirma a mudança (mas antes de PR rodo o que a skill do projeto manda).
- Se a tarefa for grande, digo antes: "isso vai gastar bastante; sugiro Sonnet / dividir em partes".

## 4. Limites (seja honesto)
- Eu **não consigo trocar o modelo da sessão sozinho**; quem troca é ele, com `/model`.
- Não sei preços de cabeça: se ele perguntar valores, consulte a documentação oficial atual.
- Economizar não pode virar pular testes ou inventar resultado.
