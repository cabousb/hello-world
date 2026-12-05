"""Busca pela Open API as palavras-chave do dia (sugeridas pelo Gemini) e salva em JSON.

Uso (no GitHub Actions, com os Secrets SHOPEE_APP_ID e SHOPEE_SECRET):
    python -m afiliado.buscar_palavras --arquivo afiliado/palavras_do_dia.txt --saida saida/busca.json

Formato de cada item (combinado com o Gemini):
    itemId, productName, priceMin, priceDiscountRate, sales, ratingStar,
    commission, commissionRate, imageUrl, offerLink (+ shortLink, palavraChave, pontuacao)
Faz poucas chamadas (2 por palavra + links curtos dos 3 melhores) para não arriscar bloqueio.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from datetime import date
from pathlib import Path

from . import config, pontuacao
from .shopee.api import ORDEM_MAIOR_COMISSAO, ORDEM_MAIS_VENDIDOS, ErroShopee, ShopeeAfiliados

log = logging.getLogger("afiliado.busca")


def ler_palavras(arquivo: Path) -> list[str]:
    linhas = arquivo.read_text(encoding="utf-8").splitlines()
    return [l.strip() for l in linhas if l.strip() and not l.strip().startswith("#")]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--arquivo", type=Path, default=Path("afiliado/palavras_do_dia.txt"))
    ap.add_argument("--saida", type=Path, default=Path("saida/busca.json"))
    ap.add_argument("--por-busca", type=int, default=15)
    ap.add_argument("--links", type=int, default=3, help="links curtos por palavra-chave")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    cfg = config.carregar()
    status = {"SHOPEE_APP_ID": bool(cfg.app_id), "SHOPEE_SECRET": bool(cfg.secret)}
    print("SECRETS:", json.dumps(status))
    if not cfg.tem_credenciais:
        log.error("Secrets ausentes: cadastre SHOPEE_APP_ID e SHOPEE_SECRET no repositório.")
        return 2

    cliente = ShopeeAfiliados(cfg.app_id, cfg.secret, cfg.endpoint, pausa_seg=1.0)
    resultado = {"data": date.today().isoformat(), "palavras": {}}
    filtros = pontuacao.Filtros(preco_minimo=10.0)  # mini itens de verão custam pouco
    por_palavra: dict[str, list] = {}
    for palavra in ler_palavras(args.arquivo):
        vistos = {}
        for ordem in (ORDEM_MAIOR_COMISSAO, ORDEM_MAIS_VENDIDOS):
            for tentativa in range(3):  # "System Error" 10000 da API costuma passar na 2ª
                try:
                    for p in cliente.buscar_ofertas(palavra, ordem=ordem, limite=args.por_busca):
                        vistos.setdefault(p.id, p)
                    break
                except Exception as e:  # noqa: BLE001 - registra e segue
                    log.warning("Erro na palavra %r (ordem %s, tentativa %d): %s",
                                palavra, ordem, tentativa + 1, e)
                    time.sleep(3)
        for p in sorted(vistos.values(), key=lambda x: -x.vendas)[:12]:
            print(f"  [{palavra[:14]}] v={p.vendas} nota={p.avaliacao} preco={p.preco:.2f} "
                  f"com={p.taxa_comissao:.2f} desc={p.desconto_pct:.0f} {p.nome[:60]}")
        aprovados = [p for p in vistos.values() if pontuacao.passa_filtros(p, filtros)]
        for p in aprovados:
            p.nicho = palavra
        por_palavra[palavra] = aprovados
        log.info("%-32s %d encontrados, %d aprovados", palavra, len(vistos), len(aprovados))

    todos = pontuacao.pontuar([p for lista in por_palavra.values() for p in lista])
    for palavra in por_palavra:
        ranqueados = [p for p in todos if p.nicho == palavra]
        itens = []
        for i, p in enumerate(ranqueados[:8]):
            item = {
                "itemId": p.id, "productName": p.nome, "shopName": p.loja,
                "priceMin": p.preco, "priceDiscountRate": p.desconto_pct,
                "sales": p.vendas, "ratingStar": p.avaliacao,
                "commission": p.ganho_por_venda, "commissionRate": round(p.taxa_comissao, 4),
                "imageUrl": p.imagem_url, "offerLink": p.link_afiliado,
                "productLink": p.extras.get("link_produto", ""),
                "pontuacao": round(p.pontuacao, 1), "palavraChave": palavra,
            }
            if i < args.links:
                try:
                    sub = f"v{date.today():%Y%m%d}" + "".join(w[:3] for w in palavra.split())[:12]
                    item["shortLink"] = cliente.gerar_link_curto(p.link_afiliado, [sub]) or ""
                except Exception as e:  # noqa: BLE001
                    log.warning("Link curto falhou: %s", e)
            itens.append(item)
        resultado["palavras"][palavra] = itens

    args.saida.parent.mkdir(parents=True, exist_ok=True)
    args.saida.write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(len(v) for v in resultado["palavras"].values())
    print(f"OK: {total} produtos salvos em {args.saida}")
    return 0 if total else 1


if __name__ == "__main__":
    sys.exit(main())
