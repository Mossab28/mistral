# Ahead of Time — 2–3 minute pitch

## Opening

Markets do not wait for a risk meeting. When an NVIDIA announcement becomes public, the next few candles can change the risk regime before a team has finished reading the headline.

**Ahead of Time** lets us rehearse that moment without cheating. We freeze the clock at the exact second the news became publicly available. ClickHouse is the point-in-time data backend, with an explicit CSV fallback. Mistral's Timestral forecasts NVDA volatility for the next 30 minutes, and a risk agent proposes a simulated action—Mistral Large 4 when configured, otherwise a declared rule fallback. A human remains the decision-maker.

We are not predicting whether NVDA goes up or down. We are forecasting the intensity of movement: absolute log returns in basis points, over six five-minute candles.

## Live demo

### 1. Freeze the moment — 20 seconds

We choose the verified Reuters announcement about the SEC's accounting focus on NVIDIA. You can see its source and publication time in both New York and Paris. The status strip shows exactly what is connected; in this run, Timestral is live and the CSV, rule-agent and JSONL fallbacks are labeled as such.

The clock is now frozen at `as_of`. Both charts stop at that boundary. There are no future candles hidden elsewhere on the page: the client has not received them.

### 2. Forecast and govern — 45 seconds

We select **Timestral · market + news** and click **Forecast next 30 min**.

The blue line is the median forecast for each of the six candles; the band is the q10–q90 interval. The large score is the mean of the six medians. The dashed red threshold is the 80th percentile of realized scores on development data, so **SPIKE** and **CALM** have an explicit, reproducible meaning.

The agent now proposes one of three simulated actions: monitor, pause new orders, or keep the configuration. It explains why and for how long. Nothing is executed automatically: we approve or reject the proposal. The run ID, compute duration, engine, decision source, and Langfuse link—or declared JSONL fallback—make the decision auditable.

### 3. Reveal reality — 25 seconds

Now we click **Reveal actual**. Only now does the application request the six realized values and future candles.

The gold series is reality. We can compare it with the median and interval, and the verdict immediately says whether the spike or calm call was confirmed, missed, or a false alarm.

### 4. Move beyond one anecdote — 30 seconds

One dramatic forecast proves nothing. The backtest compares three conditions on the same held-out windows: persistence, Timestral with market data only, and Timestral with market data plus point-in-time news.

On 94 held-out windows, market+news reaches **11.94 bps MAE versus 12.68** for market-only, but the paired difference, −0.74 bps with a 95% CI of [−1.79, +0.22], is **not significant**. On 13 news windows, MAE falls from **41.85 to 34.25**: −7.60 bps, CI [−13.23, −2.04], a significant improvement. Its advantage over persistence is not significant. On 81 no-news windows, news slightly hurts. The threshold is 13.31 bps, fixed on September–October; it labels 70 of 94 November windows as spikes, so we show that regime mismatch rather than hiding it.

## Close

Ahead of Time turns a public announcement into a reproducible risk rehearsal: **point-in-time history, probabilistic forecasting from Timestral, a governed risk proposal, and evidence from a held-out backtest—with every live service and fallback made visible.**

We cannot rewrite the past. But we can use it to make the next 30 minutes less surprising.

---

# Likely jury questions

## 1. How do you prevent data leakage?

Every input has a point-in-time boundary. Market rows and news must be available at or before `as_of`; for news we track `available_at`, the first time the information was publicly accessible, rather than the timestamp of a later summary article. The history endpoint returns nothing after that boundary, and the frontend refuses to render a history response containing post-cutoff candles.

The threshold is fitted only on development data through **31 October 2026**. The held-out test runs from **1 November to 4 December 2026**. Actuals are exposed by a separate endpoint, only after a forecast run exists. The demo client requests them only after **Reveal actual**; the mock follows the same rule with scenario-specific, uncached files. Each run is traceable in Langfuse when configured, otherwise in local JSONL; the health badges show which is active.

## 2. Could Timestral already have seen these markets during pretraining?

Our scored test window starts on **1 November 2026**, after Timestral's **15 October 2026** release. Those exact realized market paths did not exist at release time. This is much stronger than a random split over old observations.

We do not claim that a date alone is a theoretical proof about every pretraining source. Our claim is empirical and narrower: development and test are chronologically separated, the test paths are post-release, and we compare all conditions on the same unseen windows without tuning on their outcomes.

## 3. How do you prove that the news itself adds value?

We run an ablation, not a single showcase. Persistence is the simple baseline. **Timestral · market** and **Timestral · market + news** see the same market history, cutoff, horizon, and threshold; the second condition adds only news that was public at that moment.

Therefore, the difference between those two conditions isolates the contribution of the news input as implemented in our system. We judge it across the held-out set using MAE, hits, misses, false alarms, and interval coverage—not just a successful announcement. The news/no-news segments prevent an average from hiding where the gain occurs. Paired intervals are essential: the news-window gain over market-only is significant, but neither the overall gain nor the news-window gain over persistence is significant. Thirteen news events remain a small sample. The agent's pauses and spikes covered provide an operational view, not a claim of trading profit.

---

## Demo fallback

If the live backend fails, open `/?mock=1` and explicitly tell the jury that the demo is using local mock data. The interaction and API response shapes are unchanged, and future observations still load only on **Reveal actual**. Never present mock metrics as live results.
