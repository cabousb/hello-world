# Afiliado Shopee — instruções para o Claude Code

Projeto do Alessandro: achar todo dia os 2 melhores achadinhos da Shopee pela Open API oficial e gerar
vídeos para ele postar à mão no Shopee Vídeo. Fale em português do Brasil e execute as tarefas (ele não quer só instruções).

## Onde está cada coisa
- Branch de código: `claude/affiliate-sales-shopee-mercado-livre-ybz6hz` (repositório público `cabousb/hello-world`;
  o privado `cabousb/afiliado-shopee` ainda não foi criado).
- `afiliado/pauta_do_dia.json`: palavras-chave do dia, grupo ("calor" = prioridade), ganchos, legenda, comentário, termos a evitar.
- `afiliado/buscar_palavras.py`: busca na API (2 ordens por palavra, nova tentativa no "System Error 10000", pontuação única, links curtos).
- `afiliado/achadinho_do_dia.py`: escolhe 2 (1 de calor + melhor do resto, sem repetir 14 dias) e gera vídeo, capa, legenda e comentário.
- `.github/workflows/afiliado-busca-api.yml`: roda no push da pauta e publica em `afiliado-saida/AAAA-MM-DD`.
- Secrets `SHOPEE_APP_ID` e `SHOPEE_SECRET`: só no GitHub Actions do hello-world (nunca imprimir, nunca pôr no código).

## Rodar o dia
1. Editar `afiliado/pauta_do_dia.json` (data de hoje), commit e push.
2. `gh run list --workflow "Afiliado Shopee busca API" --limit 1` e `gh run watch <id> --exit-status`.
3. `git fetch origin afiliado-saida` e `git archive origin/afiliado-saida AAAA-MM-DD | tar -x`.
4. Conferir se legenda/gancho combinam com o produto escolhido e olhar quadros do vídeo; se não, ajustar a pauta e rodar de novo.
Local (com `.env` contendo as chaves): `python -m afiliado.buscar_palavras` e `python -m afiliado.achadinho_do_dia`.

## Regras do vídeo e da conta
Gancho até 4 palavras; desconto só em % (nunca R$); sem voz; legenda até 145 caracteres terminando em "Toque no produto 👇" + 2–3 hashtags,
genérica o bastante para qualquer modelo da busca; sem promessas não verificáveis. Postagem sempre manual (nada de automação de upload).
Não usar o portal affiliate.shopee.com.br de forma automatizada (bloqueia com "verificação de tráfego").
