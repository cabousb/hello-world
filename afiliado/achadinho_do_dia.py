"""Escolhe os 2 achadinhos do dia (saida/busca.json + afiliado/pauta_do_dia.json) e gera
vídeo 1080x1920 + capa + legenda + 1º comentário dentro das regras do projeto:

- gancho de até 4 palavras nos 2 primeiros segundos;
- desconto só em % (nunca preço em R$);
- sem voz; chamada final "Toque no produto";
- pelo menos 1 dos 2 produtos é do grupo "calor" (verão);
- não repete produto postado nos últimos 14 dias (historico_postados.json).

Uso: python -m afiliado.achadinho_do_dia --busca saida/busca.json --saida saida
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import shutil
import tempfile
import unicodedata
from datetime import date, timedelta
from pathlib import Path

from PIL import Image, ImageDraw

from .modelos import Produto
from .video import (ALTURA, AMARELO, BRANCO, FPS, LARANJA, LARGURA, PRETO, _colar_produto,
                    _ffmpeg, _fundo, _rodar, _texto_centralizado, carregar_imagem)

log = logging.getLogger("afiliado.achadinho")


def _slug(texto: str) -> str:
    texto = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^\w-]+", "-", texto.lower()).strip("-")[:40]


def _vendas(n: int) -> str:
    if n >= 1000:
        return f"+{n // 1000} mil vendidos"
    return f"+{n} vendidos"


def _nome_curto(nome: str, palavras: int = 5) -> str:
    limpo = re.sub(r"[\[\(].*?[\]\)]", "", nome)
    return " ".join(limpo.split()[:palavras])


def _seta(d: ImageDraw.ImageDraw, cx: int, y: int, tam: int = 90) -> None:
    d.polygon([(cx - tam, y), (cx + tam, y), (cx, y + tam)], fill=AMARELO, outline=PRETO, width=5)


def cenas(item: dict, img: Image.Image, gancho: str, tema: str) -> list[tuple[Image.Image, float]]:
    base = _fundo(img)
    out = []
    # 1) gancho (2 s) — texto grande, cabe na miniatura
    c = base.copy(); d = ImageDraw.Draw(c)
    _colar_produto(c, img, ALTURA // 2 + 160, lado=820)
    _texto_centralizado(d, 230, gancho, 120, cor=PRETO, faixa=AMARELO, largura_max=14)
    out.append((c, 2.5))
    # 2) produto + tema da campanha
    c = base.copy(); d = ImageDraw.Draw(c)
    _colar_produto(c, img, ALTURA // 2 - 60, lado=900)
    _texto_centralizado(d, 140, _nome_curto(item["productName"]), 72, largura_max=20)
    if tema:
        _texto_centralizado(d, ALTURA - 360, tema, 80, cor=BRANCO, faixa=LARANJA)
    out.append((c, 3.0))
    # 3) desconto em % + prova social
    c = base.copy(); d = ImageDraw.Draw(c)
    _colar_produto(c, img, ALTURA // 2 + 200, lado=700)
    y = 200
    if item.get("priceDiscountRate", 0) >= 5:
        y = _texto_centralizado(d, y, f"-{int(item['priceDiscountRate'])}% OFF", 170, cor=PRETO,
                                faixa=AMARELO)
    estrelas = f"★ {item['ratingStar']:.1f}".replace(".", ",") if item.get("ratingStar") else ""
    _texto_centralizado(d, y + 30, f"{estrelas}  {_vendas(int(item['sales']))}".strip(), 70)
    out.append((c, 3.5))
    # 4) chamada final
    c = base.copy(); d = ImageDraw.Draw(c)
    _colar_produto(c, img, ALTURA // 2 - 180, lado=760)
    y = _texto_centralizado(d, ALTURA - 620, "Toque no produto", 110, cor=BRANCO, faixa=LARANJA)
    _seta(d, LARGURA // 2, y + 20)
    out.append((c, 4.0))
    return out


def gerar_video(lista: list[tuple[Image.Image, float]], destino: Path) -> None:
    ff = _ffmpeg()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        clipes = []
        for i, (cena, seg) in enumerate(lista):
            png, mp4 = tmp / f"c{i}.png", tmp / f"c{i}.mp4"
            cena.convert("RGB").save(png)
            q = int(seg * FPS)
            filtro = (f"scale={LARGURA * 2}:{ALTURA * 2},zoompan=z='min(zoom+0.0009,1.08)':d={q}"
                      f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={LARGURA}x{ALTURA}:fps={FPS},"
                      "format=yuv420p")
            _rodar([ff, "-y", "-loop", "1", "-i", str(png), "-vf", filtro, "-frames:v", str(q),
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", str(mp4)])
            clipes.append(mp4)
        lista_txt = tmp / "l.txt"
        lista_txt.write_text("".join(f"file '{c.as_posix()}'\n" for c in clipes), encoding="utf-8")
        mudo = tmp / "mudo.mp4"
        _rodar([ff, "-y", "-f", "concat", "-safe", "0", "-i", str(lista_txt), "-c", "copy", str(mudo)])
        # trilha silenciosa: alguns apps recusam vídeo sem faixa de áudio; a música entra no app
        _rodar([ff, "-y", "-i", str(mudo), "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", str(destino)])


def tema_do_dia(hoje: date) -> str:
    d = hoje.day if hoje.month == 12 else 0
    if 1 <= d <= 12:
        return "Preço de 12.12"
    if 13 <= d <= 21:
        return "Chega antes do Natal"
    if 22 <= d <= 24:
        return "Ainda dá tempo"
    if 26 <= d <= 31:
        return "Pro Ano Novo"
    return ""


def escolher(busca: dict, pauta: dict, recentes: set[str]) -> list[tuple[dict, dict]]:
    escolhidos: list[tuple[dict, dict]] = []
    def melhor(entradas):
        cands = []
        for e in entradas:
            for it in busca["palavras"].get(e["palavra"], []):
                if it["itemId"] in recentes or any(it["itemId"] == x["itemId"] for x, _ in escolhidos):
                    continue
                if any(t.lower() in it["productName"].lower() for t in pauta.get("evitar", [])):
                    continue
                cands.append((it, e))
        return max(cands, key=lambda c: c[0]["pontuacao"], default=None)
    calor = [e for e in pauta["palavras"] if e.get("grupo") == "calor"]
    outros = [e for e in pauta["palavras"] if e.get("grupo") != "calor"]
    for grupo in (calor, outros):
        m = melhor(grupo)
        if m:
            escolhidos.append(m)
    while len(escolhidos) < 2:
        m = melhor(pauta["palavras"])
        if not m:
            break
        escolhidos.append(m)
    return escolhidos


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--busca", type=Path, default=Path("saida/busca.json"))
    ap.add_argument("--pauta", type=Path, default=Path("afiliado/pauta_do_dia.json"))
    ap.add_argument("--historico", type=Path, default=Path("historico_postados.json"))
    ap.add_argument("--saida", type=Path, default=Path("saida"))
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    busca = json.loads(args.busca.read_text(encoding="utf-8"))
    pauta = json.loads(args.pauta.read_text(encoding="utf-8"))
    hoje = date.today()
    hist = json.loads(args.historico.read_text(encoding="utf-8")) if args.historico.is_file() else {}
    limite = (hoje - timedelta(days=14)).isoformat()
    hist = {k: v for k, v in hist.items() if v != hoje.isoformat()}  # rodar de novo no mesmo dia refaz a escolha
    recentes = {k for k, v in hist.items() if v >= limite}

    pasta_dia = args.saida / hoje.isoformat()
    pasta_dia.mkdir(parents=True, exist_ok=True)
    resumo = [f"# Achadinhos de {hoje:%d/%m/%Y}\n"]
    for n, (item, entrada) in enumerate(escolher(busca, pauta, recentes), 1):
        pasta = pasta_dia / f"{n:02d}-{_slug(item['productName'])}"
        pasta.mkdir(parents=True, exist_ok=True)
        gancho = entrada["ganchos"][0]
        assert len(gancho.split()) <= 4, f"gancho com mais de 4 palavras: {gancho}"
        legenda = entrada["legenda"]
        if len(legenda) > 145:
            log.warning("Legenda com %d caracteres (limite 145)", len(legenda))
        link = item.get("shortLink") or item["offerLink"]
        p = Produto(id=item["itemId"], nome=item["productName"], preco=item["priceMin"],
                    taxa_comissao=item["commissionRate"], vendas=item["sales"],
                    avaliacao=item["ratingStar"], imagem_url=item["imageUrl"], link_afiliado=link)
        img = carregar_imagem(p)
        lista = cenas(item, img, gancho, tema_do_dia(hoje))
        gerar_video(lista, pasta / "video.mp4")
        lista[0][0].convert("RGB").save(pasta / "capa.jpg", quality=90)
        (pasta / "legenda.txt").write_text(legenda, encoding="utf-8")
        (pasta / "comentario.txt").write_text(entrada.get("comentario", ""), encoding="utf-8")
        (pasta / "produto.json").write_text(json.dumps(item, ensure_ascii=False, indent=2),
                                            encoding="utf-8")
        hist[item["itemId"]] = hoje.isoformat()
        resumo.append(
            f"## {n}. {item['productName']}\n"
            f"- Loja: {item.get('shopName') or '-'} | nota {item['ratingStar']} | "
            f"{item['sales']} vendas | desconto {item['priceDiscountRate']}%\n"
            f"- Comissão: {item['commissionRate'] * 100:.1f}% (~R$ {item['commission']:.2f} por venda)\n"
            f"- Gancho: {gancho} | outros: {', '.join(entrada['ganchos'][1:])}\n"
            f"- Legenda ({len(legenda)} car.): {legenda}\n"
            f"- 1º comentário: {entrada.get('comentario', '')}\n"
            f"- Link de afiliado: {link}\n- Palavra-chave: {entrada['palavra']}\n")
        log.info("Gerado: %s", pasta)
    (pasta_dia / "resumo.md").write_text("\n".join(resumo), encoding="utf-8")
    args.historico.write_text(json.dumps(hist, ensure_ascii=False, indent=2), encoding="utf-8")
    shutil.copy(args.busca, pasta_dia / "busca.json")
    return 0 if len(resumo) > 1 else 1


if __name__ == "__main__":
    raise SystemExit(main())
