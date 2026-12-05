# Ahead of Time — Hold the Texas grid (track 3, 3-minute pitch)

Every number below comes from ClickHouse or from the pre-registered test (`docs/prereg-texas.md`, note `decisions/prevision-texas`). Do not round them in our favour on stage.

## Before going on stage — check, do not assume

- [ ] The demo screen really calls `/api/grid/day` (at 13:20 no game page did: they used synthetic data).
- [ ] `/api/health` shows `mistral: true` and `langfuse: true` on the demo server.
- [ ] One orchestrator run on a November 2026 day ends with a proposal, and its Langfuse trace opens.
- [ ] In that run the `drafter` and `critic_allocation` steps show `mistral-medium-latest` and the orchestrator `mistral-large-latest`, not `rule` (`rule` means Mistral did not answer and the code decided alone: say so if it happens).
- [ ] The Langfuse tab and the ClickHouse SQL console are already open, logged in.
- [ ] `/jeu/sim-valider.html` is NOT open yet: each opening of that page starts a new agent run. Open it once, in step 3. Keep one already-approved run of the same day in reserve.
- [ ] The demo day has a backup file in `data/grid/` (used if ClickHouse is unreachable).

## Opening — 20 seconds

> Tomorrow at 6 pm, Texas will need a certain amount of electricity. Nobody knows exactly how much. If the operator guesses too low, zones go dark, as in February 2021. If it guesses too high, it pays for plants that run for nothing.
>
> Ahead of Time is a control room for that decision. Timestral forecasts tomorrow's load in the 8 ERCOT zones, a team of Mistral agents turns the forecast into a plan, and a human signs it. You are the human.

## Demo — 2 minutes

Each step names the criterion it earns. Say the name out loud, it is on screen too.

### 1. ClickHouse usage — 20 seconds

Open the day picker, choose a November 2026 day.

> Everything you see is read live from ClickHouse: 49.5 million hourly points — 17 years of ERCOT load, the 2025–2026 EIA feed, wind, solar and weather. Forecasts, agent steps and scores are stored in the same database, and the scores are computed by a SQL view, not by our Python.

Show `/api/grid/stats` or the SQL view `forecast_scores_eia` for two seconds.

### 2. Forecast + prescription — 35 seconds

Show the 8 zones: grey history, Timestral median, q10–q90 band, capacity line.

> Timestral-123M, zero training, sees the load up to midnight and the temperature forecast issued the day before. It gives a median and an 80 % band for each of the next 24 hours. Where the band crosses the capacity line, we have a risk, and a risk needs a decision: which zones get the reserve units.

### 3. Multi-agent orchestration — 30 seconds

Open `/jeu/sim-valider.html` (human validation screen). Opening the page starts the run: no button to click. Measured on the demo server: 9.5 to 15 seconds for a run of 20 November 2026. Keep talking while it runs. The page then shows the proposal zone by zone, the drafter ⇄ critic dialogue, the forecast and the trace link.

> Seven roles. The orchestrator, Mistral Large, plans. The data agent queries ClickHouse. The forecast agent reads Timestral. The critic checks the band against recent days and can reject the forecast. Then two Mistral Medium agents negotiate where the reserve units go, two rounds at most: one drafts, one challenges. The agents argue, the code checks the numbers. Then it stops and waits for a human.

### 4. Observability — 15 seconds

Click the trace link on the validation screen (or switch to the Langfuse tab) and open the trace of the run just launched.

> Every step is traced: prompt, answer, tokens, cost, duration, and the critic's score. This run cost about half a cent.

### 5. Decision and impact — 20 seconds

Back to the validation screen. Click "J'approuve" (or let the room vote first): nothing is applied without that click, and the decision is written to ClickHouse (`agent_runs`, step `human_decision`). Then reveal the real load.

> Here is what actually happened that day. The plan held, or it did not, and the score says by how much. The decision is recorded next to the forecast it was based on.

## The honest numbers — 20 seconds

> We tested on 32 days after Timestral's release, so it cannot have seen them. Per zone, its error is 4.2 %, against 8.9 % for the same-hour-last-week baseline and 6.4 % for yesterday's curve. Its band contains the truth 79.5 % of the time for a target of 80. ERCOT's own forecaster is still better on the state total: 1.1 % against our 2.1 %. We beat it 7 days out of 32.

## Decision impact, measured — say one sentence of it in step 5

From `scripts/eval_orchestrator.py`, 29 days of November 2026, same reserve budget each day:

| Who places the reserve units | Energy not served |
|---|---|
| Nobody (no reserve) | 180,406 MWh |
| Equal split between zones | not quoted here; the agents do 20 % better |
| **The agents (with negotiation)** | **80,854 MWh** (55 % avoided) |
| Greedy rule, no LLM | 72,334 MWh |

> The plan avoids 55 % of the unserved energy and beats an equal split by 20 %. A simple greedy rule does 12 % better than our agents; the two give the same plan 25 days out of 29. The agents are there to explain and justify the decision, the code checks the numbers, the human approves. Cost of the agents for the 29 days: 13 cents.

Do not say the agents beat the rule. They do not.

## Close — 15 seconds

> And February 15th, 2021, the day of the blackout? Our critic rejects the forecast: the band is wrong, and the system says so instead of acting on it. A forecast you can trust is one that tells you when not to trust it. Ahead of Time: forecast, plan, trace, decide.

---

# Likely jury questions

## Could Timestral have seen these days during pretraining?

Not the test days: 1 November to 2 December 2026, after its release on 15 October 2026. The champion configuration was chosen on July–October 2026 and written down before the test (`docs/prereg-texas.md`). The 2019–2021 days in the game are for the story, not for the score.

## You score a holdout released at judging time. Can you run on it?

The rule says: "We also score you on a holdout we only release at judging time." The forecast step takes a date and the series up to the evening before, nothing else: `scripts/forecast_day.py <date>` writes the 24 hourly values with their band to ClickHouse, and the SQL view scores them once the real values are loaded. It needs Timestral installed on the machine that runs it. Check before judging that this command runs on the demo machine; do not promise it otherwise.

## Why use LLM agents if a greedy rule allocates better?

On 29 days the greedy rule leaves 72,334 MWh unserved and the agents 80,854, and they agree 25 days out of 29. The rule gives a number; the agents give a plan a human can read, challenge and sign, with the reasoning traced. The code keeps the last word on the arithmetic.

## Is the weather leaking the future?

No. The covariate is the temperature forecast issued the day before (Open-Meteo previous runs), not the observed temperature. With the observed temperature the error would be 4.10 % instead of 4.15 %.

## Why are you worse than ERCOT?

ERCOT's forecaster is trained on this grid with its own weather models and is only published for the total. Ours is a general model with no training, and it gives all 8 zones plus a calibrated band. The gap on the total is 0.98 point, confidence interval 0.57 to 1.42.

## Is Timestral called from SQL?

Yes for the live path, no for the stored test. `sql/timestral_from_sql.sql`: ClickHouse sends the history and the weather to a Timestral service with the `url()` table function, reads the forecast back and inserts it into `series_forecasts`; the service has no access to the database. The route `/api/grid/forecast-live` uses it (measured once: 192 values from Timestral-123M in 2.3 s). It needs the GPU machine to be up; if it is down the route answers 503 and we say so. The 32-day test figures were produced in Python and written to ClickHouse; reading, joining and scoring are SQL.

## Where does the capacity line come from?

It is a game assumption: 95 % of the zone's peak over the previous 7 days. It is not ERCOT's real installed capacity, and the API labels it as such.

## What happened on 15 February 2021?

The measured load collapsed because of rolling blackouts, so any load forecast looks wrong that day. The critic measured a 10 % band coverage and rejected the forecast. We did not widen the bands to hide it.

## What is not done?

The agents propose; nothing is executed on a real grid. Wind is forecast for the ERCOT total only, and its band is too narrow: see below.

## And wind?

Same 32 test days, ERCOT total wind output, Timestral-123M with the wind forecast issued the day before: error is 20.8 % of production, against 52.6 % for yesterday's curve. The band contains the truth 71 % of the time for a target of 80, so it is too narrow. Recalibrating the band on the previous 28 days brings it to 76.2 % (run `texas-test-eolien-calibre`, same median); that step was added after we saw the test result, so quote 71 % as the pre-registered figure. November was windier than the months used to choose the setup.

---

## Demo fallback

If ClickHouse is unreachable, `/api/grid/day` serves `data/grid/<date>.json` for 2019-08-12, 2020-05-12, 2021-02-15 and eight November 2026 days (3, 6, 10, 13, 17, 20, 24, 27), and the answer carries `"source": "fichier de secours"`. Say out loud that the demo is on the backup file.
