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
| Reuters : enquête SEC centrée sur la comptabilité | 20:16 CET (19:16Z), [dépêche Reuters republiée par Investing.com](https://www.investing.com/news/economy-news/exclusiveus-secs-nvidias-probe-is-examining-potential-accounting-issues-sources-say-5042460) : publiée à 14:16 ET; la source indique que le titre a prolongé ses pertes après la publication. | 131,60 $ (19:15Z) → 128,66 $ (19:50Z), **−2,23 %**. Candidat live prioritaire. |
| Témoignage de Jensen Huang au Sénat | 16:00 CET (15:00Z), [CBS News](https://www.cbsnews.com/live-updates/jensen-huang-nvidia-testimony-senate-banking-china-ai-chips/) annonçait le direct à 10:00 ET; l’heure de début est confirmée par l’audience publique. | 149,09 $ (15:00Z) → 148,71 $ (15:30Z), **−0,25 %**. |
| Rapport Semafor : retard attendu du 10-Q | 15:20 CET (14:20Z), [chronologie de reprises](https://zlio.com/story/100433-nvidia-likely-to-delay-quarterly-financial-report-shares-fall.html) : Reuters apparaît à 14:20Z, avant l’ouverture; Yahoo n’est qu’une reprise à 14:34:30Z. `verified=false` tant que l’horodatage primaire Semafor n’est pas accessible. L’[NT 10-Q EDGAR](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm) a confirmé le retard après clôture. | Gap d’ouverture 150 $ → 140,94 $ (bougie 14:30Z), puis 137,86 $ à 15:05Z; à utiliser avec le caveat sur la source initiale. |

## Lecture pour la démo

Le scénario principal est désormais la dépêche Reuters du 20 novembre : publiée
à 14:16 ET, suivie d’une chute de 2,23 % sur la fenêtre de trente minutes. Le
retard du 10-Q reste très démonstratif, mais l’heure de la première publication
Semafor pré-ouverture doit être sourcée avant de l’utiliser comme événement live.

## Ouverture du 12 novembre — à traiter comme un gap, pas un signal intraday

L’[8-K EDGAR](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000082/nvda-20261111.htm)
sur la démission de Huang a été accepté à **14:52:41 CET (13:52:41Z)**, donc avant
l’ouverture américaine. La première bougie est à 14:30Z et l’amplitude observée
à 14:35Z est d’environ 208 bps : c’est un excellent exemple de gap d’ouverture,
mais pas un candidat « annonce pendant séance ».
