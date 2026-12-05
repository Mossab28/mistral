# Candidats démo — annonces pendant la séance

Les horaires ci-dessous sont donnés en heure de Paris (CET) puis en UTC, pour
rester raccord avec `news.csv`. Les mouvements sont calculés sur le close de la
dernière bougie `NVDA_5m.csv` au plus tard à l'heure de l'annonce, vers le close
de la première bougie disponible au moins 30 minutes plus tard. Les cinq cas sont
tous publiés entre 09:30 et 15:30 ET, donc au moins trente minutes avant 16:00 ET.

| Événement | Heure et preuve | Mouvement observé sur 30 min |
| --- | --- | --- |
| Vente sectorielle IA | 17:39:27 CET (16:39:27Z), [Yahoo Finance](https://finance.yahoo.com/markets/stocks/articles/ai-selloff-getting-worse-nvidia-163927045.html) : horodatage de publication dans l’URL `163927045`; `verified=false` dans le CSV car l’URL ne remplace pas un horodatage primaire. | 187,32 $ (bougie 16:35Z) → 185,03 $ (17:10Z), **−1,22 %**. |
| Recul post-résultats / AI trade | 15:45 CET (14:45Z), [flux Yahoo Finance](https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html) : entrée datée « Fri, November 20, 2026 at 2:45 PM UTC ». | 140,62 $ (14:45Z) → 139,13 $ (15:15Z), **−1,06 %**. |
| Pertes accélérées des semi-conducteurs | 18:10 CET (17:10Z), [même flux Yahoo Finance](https://finance.yahoo.com/markets/live/stock-market-today-friday-november-19-dow-sp-500-nasdaq-anthropic-nvidia-141644188.html) : entrée datée « 5:10 PM UTC ». | 135,29 $ (17:10Z) → 135,31 $ (17:40Z), **+0,01 %**; utile comme contre-exemple à un signal d’actualité. |
| Témoignage de Jensen Huang au Sénat | 16:00 CET (15:00Z), [CBS News](https://www.cbsnews.com/live-updates/jensen-huang-nvidia-testimony-senate-banking-china-ai-chips/) annonçait le direct à 10:00 ET; l’heure de début est confirmée par l’audience publique. | 149,09 $ (15:00Z) → 148,71 $ (15:30Z), **−0,25 %**. |
| Rapport Semafor : retard attendu du 10-Q | 15:34:30 CET (14:34:30Z), [Yahoo Finance](https://finance.yahoo.com/news/nvidia-expected-delay-10-q-143430230.html), identifiant de publication `143430230`; heure utilisable mais `verified=false`, puis l’[NT 10-Q EDGAR](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm) a confirmé le retard après clôture. | 140,94 $ (14:30Z) → 137,86 $ (15:05Z), **−2,19 %**. C’est le meilleur candidat live. |

## Lecture pour la démo

Le retard du 10-Q est le scénario principal : diffusion peu après l’ouverture,
chute nette au cours des six bougies suivantes et confirmation réglementaire
ultérieure, sans fuite d’information dans l’instant de prévision. Les deux
événements du 20 novembre servent à montrer que le moteur ne doit pas interpréter
toute dépêche sectorielle comme un pic durable.
