"""Point d'entrée pour le modèle des organisateurs (starter kit « forecast depuis SQL », autre checkpoint…).

Activer avec FORECAST_ENGINE=custom. Il suffit de respecter la signature ci-dessous ; voir ahead/engines.py.
Exemple fourni : appel du starter kit via une fonction SQL ClickHouse — à adapter au nom réel de la fonction.
"""
from __future__ import annotations

import numpy as np

NAME = "custom"
LEVELS = (0.1, 0.5, 0.9)


def quantiles(context, h: int, past=None, known=None):
    """context (B, L) -> (q (B, h, Q), levels). Remplacer le corps par l'appel réel."""
    raise NotImplementedError(
        "Brancher ici le modèle du hackathon. Exemple ClickHouse :\n"
        "  from .data import ch_client\n"
        "  rows = ch_client().query('SELECT <fonction_forecast>({ctx:Array(Float64)}, {h:UInt8})',\n"
        "                           parameters={'ctx': list(map(float, context[0])), 'h': h}).result_rows\n"
        "  puis renvoyer np.asarray(...)[None] de forme (1, h, 3) et LEVELS")


def _shape_check(q: np.ndarray, b: int, h: int) -> None:
    assert q.shape[:2] == (b, h), f"attendu (B={b}, h={h}, Q), reçu {q.shape}"
