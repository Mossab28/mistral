(() => {
  "use strict";

  const MOCK = new URLSearchParams(window.location.search).get("mock") === "1";
  const NY = "America/New_York";
  const PARIS = "Europe/Paris";
  const MODE_ORDER = ["baseline", "market", "market_news"];
  const MODES = {
    baseline: { label: "Persistence", detail: "Baseline", color: "#9aa8aa" },
    market: { label: "Timestral · market", detail: "Market only", color: "#8bb8ff" },
    market_news: { label: "Timestral · market + news", detail: "Market + news", color: "#83edc3" }
  };
  const ACTIONS = {
    monitor: "Monitor",
    pause_new_orders: "Pause new orders",
    keep_config: "Keep configuration"
  };

  const state = {
    scenarios: [], scenario: null, history: null, run: null, actual: null, backtest: null, backtestKind: "all",
    busy: new Set(), epoch: 0, mockBase: null, mockRuns: new Map()
  };
  let priceChart;
  let volatilityChart;
  let backtestChart;
  let toastTimer;
  let forecastTimer;
  let forecastStartedAt = 0;

  const $ = (id) => document.getElementById(id);
  const dom = {};
  [
    "mock-badge", "health-data", "health-forecast", "health-mistral", "health-langfuse",
    "global-error", "global-error-text", "dismiss-error", "scenario-select",
    "cutoff-ny", "cutoff-paris", "history-summary", "announcement-category", "announcement-symbol",
    "announcement-title", "announcement-text", "published-ny", "published-paris", "announcement-source",
    "price-empty", "volatility-empty", "price-range", "future-price-legend", "volatility-state",
    "mode-fieldset", "forecast-button", "forecast-placeholder", "forecast-loading", "forecast-loading-title",
    "forecast-elapsed", "forecast-result", "forecast-score",
    "forecast-threshold", "spike-badge", "run-id", "run-duration", "run-model", "trace-link",
    "decision-card", "decision-status", "decision-action", "decision-duration", "decision-confidence",
    "decision-rationale", "decision-source", "approve-button", "reject-button", "reveal-lock",
    "reveal-button", "verdict-placeholder", "verdict", "verdict-title", "verdict-description",
    "verdict-predicted", "verdict-actual", "verdict-score", "backtest-button", "backtest-content",
    "backtest-period", "backtest-windows", "backtest-pauses", "backtest-covered", "backtest-body",
    "backtest-generated", "backtest-threshold", "backtest-spike-share", "backtest-regime-note",
    "backtest-slices", "backtest-slice-note", "backtest-comparisons", "backtest-comparison-list", "toast",
    "step-freeze", "step-forecast", "step-reveal", "step-backtest"
  ].forEach((id) => { dom[id] = $(id); });

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function fetchJson(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: { "Accept": "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
    });
    const text = await response.text();
    let payload = null;
    if (text) {
      try { payload = JSON.parse(text); }
      catch { throw new Error(`The server returned invalid JSON (${response.status}).`); }
    }
    if (!response.ok) {
      const detail = payload && (payload.detail || payload.error || payload.message);
      throw new Error(typeof detail === "string" ? detail : `Request failed with HTTP ${response.status}.`);
    }
    return payload;
  }

  async function loadMockBase() {
    if (!state.mockBase) state.mockBase = await fetchJson("mock.json");
    return state.mockBase;
  }

  // Scenario-specific actuals are fetched without caching only by revealActual().
  async function loadMockActuals(scenarioId) {
    const files = {
      "nvda-platform-launch": "mock-actuals-platform.json",
      "nvda-sovereign-ai": "mock-actuals-sovereign.json"
    };
    if (!files[scenarioId]) throw new Error("No mock actuals for this scenario.");
    return fetchJson(files[scenarioId], { cache: "no-store" });
  }

  const api = {
    async health() { return fetchJson("/api/health"); },
    async scenarios() {
      if (!MOCK) return fetchJson("/api/scenarios");
      const base = await loadMockBase();
      await wait(120);
      return clone(base.scenarios);
    },
    async history(id) {
      if (!MOCK) return fetchJson(`/api/scenarios/${encodeURIComponent(id)}/history`);
      const base = await loadMockBase();
      await wait(180);
      if (!base.histories[id]) throw new Error("No mock history for this scenario.");
      return clone(base.histories[id]);
    },
    async forecast(id, mode) {
      if (!MOCK) return fetchJson(`/api/scenarios/${encodeURIComponent(id)}/forecast`, { method: "POST", body: JSON.stringify({ mode }) });
      const base = await loadMockBase();
      await wait(650);
      if (!base.forecasts[mode]) throw new Error("No mock forecast for this condition.");
      const scenario = base.scenarios.find((item) => item.id === id);
      const run = clone(base.forecasts[mode]);
      run.run_id = `mock-${id}-${mode}-${Date.now().toString(36)}`;
      run.scenario_id = id;
      run.as_of = scenario.as_of;
      run.mode = mode;
      const cutoff = validDate(scenario.as_of).getTime();
      run.forecast.times = Array.from({ length: 6 }, (_, index) => new Date(cutoff + (index + 1) * 300000).toISOString().replace(".000Z", "Z"));
      state.mockRuns.set(run.run_id, { scenarioId: id, run });
      return clone(run);
    },
    async actuals(runId) {
      if (!MOCK) return fetchJson(`/api/runs/${encodeURIComponent(runId)}/actuals`);
      const mockRun = state.mockRuns.get(runId);
      if (!mockRun) throw new Error("Forecast first: this mock run does not exist.");
      await wait(450);
      return clone(await loadMockActuals(mockRun.scenarioId));
    },
    async decision(runId, status) {
      if (!MOCK) return fetchJson(`/api/runs/${encodeURIComponent(runId)}/decision`, { method: "POST", body: JSON.stringify({ status }) });
      await wait(220);
      const mockRun = state.mockRuns.get(runId);
      if (!mockRun) throw new Error("This mock run does not exist.");
      mockRun.run.decision.status = status;
      return clone(mockRun.run);
    },
    async backtest() {
      if (!MOCK) return fetchJson("/api/backtest");
      // Kept outside mock.json so held-out results are also loaded on demand.
      await wait(350);
      return fetchJson("mock-backtest.json", { cache: "no-store" });
    }
  };

  function setHealthBadge(id, text, status, title) {
    const badge = dom[id];
    badge.className = `health-badge is-${status}`;
    badge.replaceChildren();
    const dot = document.createElement("i");
    badge.append(dot, document.createTextNode(text));
    badge.title = title || text;
  }
  async function loadHealth() {
    const ids = ["health-data", "health-forecast", "health-mistral", "health-langfuse"];
    if (MOCK) {
      document.querySelector(".health-label").textContent = "LOCAL MOCK";
      ids.forEach((id, index) => setHealthBadge(id, ["Mock data", "Mock forecast", "Mock agent", "Mock trace"][index], "fallback", "Local development fixture · no live service"));
      return;
    }
    try {
      const health = await api.health();
      const backend = String(health.data_backend || "unknown");
      const engine = String(health.forecast_engine || "unknown");
      setHealthBadge("health-data", backend === "clickhouse" ? "ClickHouse · live" : `${backend} · fallback`, backend === "clickhouse" ? "live" : "fallback", `Market and news data backend: ${backend}`);
      setHealthBadge("health-forecast", engine === "timestral" ? "Timestral · live" : `${engine} · fallback`, engine === "timestral" ? "live" : "fallback", `${engine} · ${health.timestral_model || "model unavailable"}`);
      setHealthBadge("health-mistral", health.mistral ? "Mistral · live" : "Rule agent · fallback", health.mistral ? "live" : "fallback", health.mistral ? health.mistral_model : "No Mistral API key: deterministic rule-based decision");
      setHealthBadge("health-langfuse", health.langfuse ? "Langfuse · live" : "JSONL traces · fallback", health.langfuse ? "live" : "fallback", health.langfuse ? "Langfuse tracing enabled" : "No Langfuse credentials: local JSONL traces");
    } catch (error) {
      ids.forEach((id) => setHealthBadge(id, "Health unavailable", "offline", error.message));
      console.error("Health check failed", error);
    }
  }

  function showError(error) {
    console.error(error);
    dom["global-error-text"].textContent = error instanceof Error ? error.message : String(error);
    dom["global-error"].hidden = false;
  }
  function clearError() { dom["global-error"].hidden = true; }
  function showToast(message) {
    clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    toastTimer = setTimeout(() => { dom.toast.hidden = true; }, 3600);
  }
  function safeUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.href);
      return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }
  function validDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(`Invalid timestamp: ${value}`);
    return date;
  }
  function formatZone(value, timeZone) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone, weekday: "short", day: "2-digit", month: "short", hour: "2-digit",
      minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "short"
    }).format(validDate(value));
  }
  function formatTick(value) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: NY, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(validDate(value));
  }
  function formatChartTitle(value) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: NY, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }).format(validDate(value));
  }
  function number(value, digits = 1) {
    return Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";
  }
  function integer(value) {
    return Number.isFinite(Number(value)) ? Math.round(Number(value)).toLocaleString("en-US") : "—";
  }
  function percent(value) {
    if (!Number.isFinite(Number(value))) return "—";
    const normalized = Math.abs(Number(value)) <= 1 ? Number(value) * 100 : Number(value);
    return `${normalized.toFixed(1)}%`;
  }
  function signed(value, digits = 1) {
    if (!Number.isFinite(Number(value))) return "—";
    const numeric = Number(value);
    return `${numeric > 0 ? "+" : numeric < 0 ? "−" : ""}${Math.abs(numeric).toFixed(digits)}`;
  }
  function duration(ms) {
    if (!Number.isFinite(Number(ms))) return "—";
    return Number(ms) >= 1000 ? `${(Number(ms) / 1000).toFixed(2)} s` : `${Math.round(Number(ms))} ms`;
  }
  function selectedMode() { return document.querySelector('input[name="mode"]:checked').value; }
  function setLink(element, url) {
    const href = safeUrl(url);
    element.hidden = !href;
    if (href) element.href = href;
    else element.removeAttribute("href");
  }

  function setBusy(name, active) {
    if (active) state.busy.add(name); else state.busy.delete(name);
    syncControls();
  }
  function startForecastTimer(mode) {
    clearInterval(forecastTimer);
    forecastStartedAt = performance.now();
    dom["forecast-loading-title"].textContent = mode === "baseline" ? "Persistence computing…" : "Timestral computing…";
    const tick = () => { dom["forecast-elapsed"].textContent = `${((performance.now() - forecastStartedAt) / 1000).toFixed(1)} s`; };
    tick();
    forecastTimer = setInterval(tick, 100);
  }
  function stopForecastTimer() {
    clearInterval(forecastTimer);
    forecastTimer = undefined;
  }
  function syncControls() {
    const runBusy = ["history", "forecast", "actual", "decision"].some((name) => state.busy.has(name));
    dom["scenario-select"].disabled = !state.scenarios.length || runBusy;
    dom["mode-fieldset"].disabled = runBusy || !state.history;
    dom["forecast-button"].disabled = !state.history || runBusy;
    dom["forecast-button"].classList.toggle("is-loading", state.busy.has("forecast"));
    dom["forecast-button"].setAttribute("aria-busy", String(state.busy.has("forecast")));
    dom["forecast-button"].querySelector("span").textContent = state.busy.has("forecast") ? (selectedMode() === "baseline" ? "Persistence computing…" : "Timestral computing…") : "Forecast next 30 min";
    dom["reveal-button"].disabled = !state.run || Boolean(state.actual) || runBusy;
    dom["reveal-button"].classList.toggle("is-loading", state.busy.has("actual"));
    dom["reveal-button"].setAttribute("aria-busy", String(state.busy.has("actual")));
    dom["reveal-button"].querySelector("span").textContent = state.actual ? "Actual revealed" : "Reveal actual";
    const decisionDone = state.run && ["approved", "rejected"].includes(state.run.decision.status);
    dom["approve-button"].disabled = !state.run || decisionDone || runBusy;
    dom["reject-button"].disabled = !state.run || decisionDone || runBusy;
    dom["backtest-button"].disabled = state.busy.has("backtest");
    dom["backtest-button"].classList.toggle("is-loading", state.busy.has("backtest"));
  }
  function updateSteps() {
    const done = { freeze: Boolean(state.history), forecast: Boolean(state.run), reveal: Boolean(state.actual), backtest: Boolean(state.backtest) };
    const active = !state.history ? "freeze" : !state.run ? "forecast" : !state.actual ? "reveal" : "backtest";
    Object.keys(done).forEach((name) => {
      const step = dom[`step-${name}`];
      step.classList.toggle("is-done", done[name]);
      step.classList.toggle("is-active", name === active);
      if (name === active) step.setAttribute("aria-current", "step"); else step.removeAttribute("aria-current");
    });
  }

  function validateRun(run) {
    if (!run || !run.run_id || !run.forecast || !run.decision) throw new Error("Malformed forecast response: run, forecast or decision is missing.");
    const forecast = run.forecast;
    for (const key of ["times", "median", "q10", "q90"]) {
      if (!Array.isArray(forecast[key]) || forecast[key].length !== 6) throw new Error(`Forecast ${key} must contain exactly six values.`);
    }
    return run;
  }
  function validateActual(actual) {
    if (!actual || !Array.isArray(actual.times) || !Array.isArray(actual.actual_bps) || !Array.isArray(actual.candles)) throw new Error("Malformed actuals response.");
    if (actual.times.length !== 6 || actual.actual_bps.length !== 6 || actual.candles.length !== 6) throw new Error("Actuals must contain exactly six future candles and values.");
    if (state.run && actual.times.some((time, index) => validDate(time).getTime() !== validDate(state.run.forecast.times[index]).getTime())) throw new Error("Actual and forecast timelines do not match.");
    return actual;
  }
  function assertPointInTime(history) {
    if (!history || !Array.isArray(history.candles) || !Array.isArray(history.news)) throw new Error("Malformed history response.");
    const cutoff = validDate(history.as_of).getTime();
    if (history.candles.some((candle) => validDate(candle.start).getTime() > cutoff)) {
      throw new Error("History contained post-cutoff candles. The UI refused to display them.");
    }
    return history;
  }

  function renderScenario() {
    const scenario = state.scenario;
    if (!scenario) return;
    const announcement = scenario.announcement;
    dom["announcement-category"].textContent = (announcement.category || "announcement").replaceAll("_", " ");
    dom["announcement-symbol"].textContent = scenario.symbol || "NVDA";
    dom["announcement-title"].textContent = announcement.title || scenario.title;
    dom["announcement-text"].textContent = announcement.text || "";
    dom["published-ny"].textContent = formatZone(announcement.available_at, NY);
    dom["published-paris"].textContent = formatZone(announcement.available_at, PARIS);
    dom["cutoff-ny"].textContent = `${formatZone(scenario.as_of, NY)} · New York`;
    dom["cutoff-paris"].textContent = `${formatZone(scenario.as_of, PARIS)} · Paris`;
    setLink(dom["announcement-source"], announcement.source);
  }

  function clearRun() {
    state.run = null;
    state.actual = null;
    renderForecast();
    renderVerdict();
    renderPriceChart();
    renderVolatilityChart();
    updateSteps();
    syncControls();
  }

  async function selectScenario(id) {
    const scenario = state.scenarios.find((item) => item.id === id);
    if (!scenario) return;
    const epoch = ++state.epoch;
    state.scenario = scenario;
    state.history = null;
    clearError();
    clearRun();
    renderScenario();
    dom["history-summary"].textContent = "Querying ClickHouse up to the cutoff…";
    dom["price-empty"].textContent = "Loading price history…";
    dom["volatility-empty"].textContent = "Loading volatility history…";
    dom["price-empty"].hidden = false;
    dom["volatility-empty"].hidden = false;
    setBusy("history", true);
    try {
      const history = assertPointInTime(await api.history(id));
      if (epoch !== state.epoch) return;
      state.history = history;
      dom["history-summary"].textContent = `${history.candles.length} observed candles · ${history.news.length} point-in-time news item${history.news.length === 1 ? "" : "s"} · nothing after cutoff`;
      renderPriceChart();
      renderVolatilityChart();
    } catch (error) {
      if (epoch === state.epoch) showError(error);
    } finally {
      if (epoch === state.epoch) {
        setBusy("history", false);
        updateSteps();
      }
    }
  }

  async function loadScenarios() {
    setBusy("history", true);
    try {
      const scenarios = await api.scenarios();
      if (!Array.isArray(scenarios) || !scenarios.length) throw new Error("No scenarios are available.");
      state.scenarios = scenarios;
      dom["scenario-select"].replaceChildren();
      scenarios.forEach((scenario) => {
        const option = document.createElement("option");
        option.value = scenario.id;
        option.textContent = scenario.title;
        dom["scenario-select"].append(option);
      });
      dom["scenario-select"].value = scenarios[0].id;
      await selectScenario(scenarios[0].id);
    } catch (error) {
      showError(error);
      dom["scenario-select"].innerHTML = "<option>Scenarios unavailable</option>";
    } finally { setBusy("history", false); }
  }

  const candlePlugin = {
    id: "aotCandles",
    afterDatasetsDraw(chart) {
      chart.data.datasets.forEach((dataset, datasetIndex) => {
        if (!dataset.candles || chart.getDatasetMeta(datasetIndex).hidden) return;
        const { ctx, chartArea, scales } = chart;
        const count = Math.max(dataset.candles.length, 1);
        const width = Math.max(3, Math.min(15, (chartArea.width / count) * 0.62));
        ctx.save();
        dataset.candles.forEach((candle, index) => {
          if (!candle) return;
          const future = index >= dataset.observedCount;
          const rising = Number(candle.close) >= Number(candle.open);
          const color = future ? (rising ? "#ffcc66" : "#ff8a5b") : (rising ? "#83edc3" : "#ff7d82");
          const x = scales.x.getPixelForValue(index);
          const open = scales.y.getPixelForValue(Number(candle.open));
          const close = scales.y.getPixelForValue(Number(candle.close));
          const high = scales.y.getPixelForValue(Number(candle.high));
          const low = scales.y.getPixelForValue(Number(candle.low));
          ctx.strokeStyle = color;
          ctx.fillStyle = color;
          ctx.globalAlpha = future ? 0.9 : 0.78;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x, high); ctx.lineTo(x, low); ctx.stroke();
          const top = Math.min(open, close);
          const height = Math.max(1.5, Math.abs(close - open));
          ctx.globalAlpha = future ? 0.7 : 0.52;
          ctx.fillRect(x - width / 2, top, width, height);
          ctx.globalAlpha = 1;
          ctx.strokeRect(x - width / 2, top, width, height);
        });
        ctx.restore();
      });
    }
  };

  const cutoffPlugin = {
    id: "aotCutoff",
    afterDatasetsDraw(chart, _args, options) {
      if (!Number.isInteger(options.index) || !chart.chartArea) return;
      const { ctx, chartArea, scales } = chart;
      const x = scales.x.getPixelForValue(options.index);
      if (x < chartArea.left || x > chartArea.right) return;
      ctx.save();
      if (options.revealed) {
        ctx.fillStyle = "rgba(255,204,102,.025)";
        ctx.fillRect(x, chartArea.top, chartArea.right - x, chartArea.bottom - chartArea.top);
      }
      ctx.strokeStyle = "#ffcc66";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, chartArea.top); ctx.lineTo(x, chartArea.bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "700 9px SFMono-Regular, Consolas, monospace";
      const label = "ANNOUNCEMENT";
      const width = ctx.measureText(label).width + 14;
      const left = Math.max(chartArea.left, Math.min(x - width / 2, chartArea.right - width));
      ctx.fillStyle = "#ffcc66";
      ctx.fillRect(left, chartArea.top - 20, width, 16);
      ctx.fillStyle = "#171106";
      ctx.textBaseline = "middle";
      ctx.fillText(label, left + 7, chartArea.top - 12);
      ctx.restore();
    }
  };

  function chartDefaults() {
    if (!window.Chart) return;
    Chart.register(candlePlugin, cutoffPlugin);
    Chart.defaults.color = "#829094";
    Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, sans-serif';
    Chart.defaults.font.size = 10;
    Chart.defaults.animation.duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300;
  }
  function baseScales(yCallback) {
    return {
      x: { grid: { display: false }, border: { color: "#283238" }, ticks: { maxTicksLimit: 7, maxRotation: 0, autoSkip: true, callback(value) { return formatTick(this.getLabelForValue(value)); } } },
      y: { position: "right", grid: { color: "rgba(40,50,56,.55)", drawTicks: false }, border: { display: false }, ticks: { maxTicksLimit: 6, padding: 9, callback: yCallback } }
    };
  }
  function tooltipBase() {
    return { backgroundColor: "#1a2327", borderColor: "#3b474e", borderWidth: 1, titleColor: "#f2f5f3", bodyColor: "#c5cfcd", padding: 12, displayColors: false, titleFont: { size: 11 }, bodyFont: { family: "SFMono-Regular, Consolas, monospace", size: 10 } };
  }

  function renderPriceChart() {
    if (priceChart) { priceChart.destroy(); priceChart = undefined; }
    if (!window.Chart || !state.history || !state.history.candles.length) return;
    const observed = state.history.candles;
    const future = state.actual ? state.actual.candles : [];
    const candles = [...observed, ...future];
    const labels = candles.map((candle) => candle.start);
    const highs = candles.map((candle) => Number(candle.high));
    const lows = candles.map((candle) => Number(candle.low));
    const high = Math.max(...highs);
    const low = Math.min(...lows);
    const padding = Math.max((high - low) * 0.12, high * 0.0005);
    const scales = baseScales((value) => `$${Number(value).toFixed(0)}`);
    scales.y.min = low - padding;
    scales.y.max = high + padding;
    dom["price-empty"].hidden = true;
    dom["future-price-legend"].hidden = !state.actual;
    dom["price-range"].textContent = `${formatTick(observed[0].start)} → ${formatTick(observed[observed.length - 1].start)} NY · close $${number(observed[observed.length - 1].close, 2)}`;
    priceChart = new Chart($("price-chart"), {
      type: "line",
      data: { labels, datasets: [{ label: "NVDA", data: candles.map((candle) => Number(candle.close)), candles, observedCount: observed.length, borderWidth: 0, pointRadius: 0, pointHoverRadius: 0 }] },
      options: {
        responsive: true, maintainAspectRatio: false, layout: { padding: { top: 25, left: 4 } },
        interaction: { mode: "index", intersect: false }, scales,
        plugins: {
          legend: { display: false }, aotCutoff: { index: observed.length - 1, revealed: Boolean(state.actual) },
          tooltip: { ...tooltipBase(), callbacks: {
            title: (items) => formatChartTitle(candles[items[0].dataIndex].start),
            label: (context) => {
              const candle = candles[context.dataIndex];
              return [`O  $${number(candle.open, 2)}   H  $${number(candle.high, 2)}`, `L  $${number(candle.low, 2)}   C  $${number(candle.close, 2)}`, `Volume  ${integer(candle.volume)}`];
            }
          } }
        }
      }
    });
  }

  function renderVolatilityChart() {
    if (volatilityChart) { volatilityChart.destroy(); volatilityChart = undefined; }
    if (!window.Chart || !state.history || !state.history.candles.length) return;
    const observed = state.history.candles;
    const forecast = state.run ? state.run.forecast : null;
    const futureTimes = forecast ? forecast.times : [];
    const labels = [...observed.map((candle) => candle.start), ...futureTimes];
    const historyLength = observed.length;
    const emptyHistory = Array(historyLength).fill(null);
    const thresholdData = forecast ? [...Array(historyLength - 1).fill(null), forecast.threshold, ...Array(6).fill(forecast.threshold)] : [];
    const datasets = [{
      type: "bar", label: "Observed", data: [...observed.map((candle) => Number(candle.vol_bps)), ...Array(futureTimes.length).fill(null)],
      backgroundColor: (context) => context.dataIndex === historyLength - 1 ? "rgba(255,204,102,.8)" : "rgba(131,237,195,.42)",
      borderColor: (context) => context.dataIndex === historyLength - 1 ? "#ffcc66" : "rgba(131,237,195,.7)",
      borderWidth: 1, borderRadius: 2, maxBarThickness: 15, order: 5
    }];
    if (forecast) {
      datasets.push(
        { label: "q10–q90 band", data: [...emptyHistory, ...forecast.q10.map(Number)], borderColor: "transparent", pointRadius: 0, fill: "+1", backgroundColor: "rgba(139,184,255,.12)", order: 4 },
        { label: "q90", data: [...emptyHistory, ...forecast.q90.map(Number)], borderColor: "transparent", pointRadius: 0, fill: false, order: 4 },
        { label: "Median forecast", data: [...emptyHistory, ...forecast.median.map(Number)], borderColor: "#8bb8ff", backgroundColor: "#8bb8ff", borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, tension: .2, order: 2 },
        { label: "Spike threshold", data: thresholdData, borderColor: "#ff7d82", borderDash: [6,5], borderWidth: 1.5, pointRadius: 0, order: 1 }
      );
    }
    if (state.actual) {
      datasets.push({ label: "Actual", data: [...emptyHistory, ...state.actual.actual_bps.map(Number)], borderColor: "#ffcc66", backgroundColor: "#ffcc66", borderWidth: 2.5, pointRadius: 4, pointHoverRadius: 6, tension: .15, order: 0 });
    }
    dom["volatility-empty"].hidden = true;
    dom["volatility-state"].textContent = state.actual ? "ACTUAL REVEALED" : forecast ? "FORECAST READY" : "OBSERVED ONLY";
    volatilityChart = new Chart($("volatility-chart"), {
      type: "line", data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false, layout: { padding: { top: 25, left: 4 } },
        interaction: { mode: "index", intersect: false },
        scales: { ...baseScales((value) => `${value}`), y: { ...baseScales((value) => `${value}`).y, beginAtZero: true, grace: "18%" } },
        plugins: {
          aotCutoff: { index: historyLength - 1, revealed: Boolean(state.actual) },
          legend: { display: Boolean(forecast), position: "bottom", labels: { usePointStyle: true, pointStyle: "line", boxWidth: 20, padding: 14, font: { size: 9 }, filter: (item) => item.text !== "q90" } },
          tooltip: { ...tooltipBase(), filter: (item) => item.raw !== null, callbacks: {
            title: (items) => formatChartTitle(labels[items[0].dataIndex]),
            label: (context) => `${context.dataset.label}: ${number(context.raw, 2)} bps`
          } }
        }
      }
    });
  }

  function renderForecast() {
    const run = state.run;
    const loading = state.busy.has("forecast") && !run;
    dom["forecast-placeholder"].hidden = Boolean(run) || loading;
    dom["forecast-loading"].hidden = !loading;
    dom["forecast-result"].hidden = !run;
    dom["decision-card"].hidden = !run;
    if (!run) {
      dom["reveal-lock"].textContent = "Locked until forecast";
      return;
    }
    const forecast = run.forecast;
    dom["forecast-score"].textContent = number(forecast.score, 1);
    dom["forecast-threshold"].textContent = `${number(forecast.threshold, 1)} bps`;
    dom["spike-badge"].textContent = forecast.is_spike ? "SPIKE" : "CALM";
    dom["spike-badge"].className = `spike-badge ${forecast.is_spike ? "is-spike" : "is-calm"}`;
    dom["run-id"].textContent = run.run_id;
    dom["run-id"].title = run.run_id;
    dom["run-duration"].textContent = duration(run.duration_ms);
    dom["run-model"].textContent = run.model_version || forecast.engine || "Timestral";
    dom["run-model"].title = `${run.model_version || ""} · ${forecast.engine || ""}`;
    setLink(dom["trace-link"], run.trace_url);
    dom["reveal-lock"].textContent = state.actual ? "Outcome revealed" : "Ready to reveal";
    renderDecision();
  }

  function renderDecision() {
    if (!state.run) return;
    const decision = state.run.decision;
    const status = decision.status || "pending";
    dom["decision-action"].textContent = ACTIONS[decision.action] || String(decision.action || "—").replaceAll("_", " ");
    dom["decision-duration"].textContent = `${integer(decision.duration_minutes)} min`;
    dom["decision-confidence"].textContent = `Confidence ${percent(decision.confidence)}`;
    dom["decision-rationale"].textContent = decision.rationale || "No rationale supplied.";
    dom["decision-status"].textContent = status.toUpperCase();
    dom["decision-status"].className = `status-badge ${status}`;
    dom["decision-source"].textContent = decision.source || "Mistral Large 4";
    dom["decision-source"].title = decision.source || "";
    syncControls();
  }

  function renderVerdict() {
    dom["verdict-placeholder"].hidden = Boolean(state.actual);
    dom.verdict.hidden = !state.actual;
    if (!state.actual || !state.run) return;
    const predicted = Boolean(state.run.forecast.is_spike);
    const actual = Boolean(state.actual.is_spike);
    const correct = predicted === actual;
    let title;
    let description;
    if (predicted && actual) {
      title = "Spike anticipated. Spike confirmed.";
      description = "The forecast crossed the threshold before the future window; realized volatility confirmed the alert.";
    } else if (!predicted && !actual) {
      title = "Calm anticipated. Calm confirmed.";
      description = "Both the forecast and the realized 30-minute score stayed below the spike threshold.";
    } else if (predicted) {
      title = "False alarm.";
      description = "The forecast crossed the spike threshold, but realized volatility stayed below it.";
    } else {
      title = "Spike missed.";
      description = "The forecast stayed below the threshold, but realized volatility crossed it.";
    }
    dom["verdict-title"].textContent = title;
    dom["verdict-description"].textContent = description;
    dom["verdict-predicted"].textContent = predicted ? "SPIKE" : "CALM";
    dom["verdict-actual"].textContent = actual ? "SPIKE" : "CALM";
    dom["verdict-score"].textContent = `${number(state.actual.actual_score, 1)} bps`;
    dom.verdict.className = `verdict ${correct ? "correct" : "incorrect"}`;
  }

  async function runForecast() {
    if (!state.scenario || !state.history) return;
    const epoch = ++state.epoch;
    const scenarioId = state.scenario.id;
    const mode = selectedMode();
    state.run = null;
    state.actual = null;
    clearError();
    setBusy("forecast", true);
    startForecastTimer(mode);
    renderForecast(); renderVerdict(); renderPriceChart(); renderVolatilityChart(); updateSteps();
    try {
      const run = validateRun(await api.forecast(scenarioId, mode));
      if (epoch !== state.epoch) return;
      state.run = run;
      renderForecast();
      renderVolatilityChart();
      showToast(`${MODES[mode].label} forecast ready · ${duration(run.duration_ms)}`);
    } catch (error) { if (epoch === state.epoch) showError(error); }
    finally {
      if (epoch === state.epoch) { stopForecastTimer(); setBusy("forecast", false); renderForecast(); updateSteps(); }
    }
  }

  async function revealActual() {
    if (!state.run || state.actual) return;
    const epoch = state.epoch;
    const runId = state.run.run_id;
    clearError();
    setBusy("actual", true);
    try {
      const actual = validateActual(await api.actuals(runId));
      if (epoch !== state.epoch || runId !== state.run?.run_id) return;
      state.actual = actual;
      renderVerdict(); renderForecast(); renderPriceChart(); renderVolatilityChart();
      showToast("Actuals revealed · the information barrier is now lifted");
    } catch (error) { if (epoch === state.epoch) showError(error); }
    finally {
      if (epoch === state.epoch) { setBusy("actual", false); updateSteps(); }
    }
  }

  async function submitDecision(status) {
    if (!state.run) return;
    const epoch = state.epoch;
    const runId = state.run.run_id;
    clearError();
    setBusy("decision", true);
    try {
      const updated = validateRun(await api.decision(runId, status));
      if (epoch !== state.epoch || runId !== state.run?.run_id) return;
      state.run = updated;
      renderForecast();
      showToast(`Human decision recorded: ${status}. No real order action was executed.`);
    } catch (error) { if (epoch === state.epoch) showError(error); }
    finally { if (epoch === state.epoch) setBusy("decision", false); }
  }

  function formatPeriod(period) {
    if (typeof period === "string") return period;
    if (period && typeof period === "object") return `${period.start || period.from || "—"} → ${period.end || period.to || "—"}`;
    return "—";
  }
  function comparisonWording(comparison) {
    const key = `${comparison.a}:${comparison.b}`;
    const known = {
      "market_news:market": { label: "News vs market-only", aName: "News" },
      "market_news:baseline": { label: "News vs persistence", aName: "News" },
      "market:baseline": { label: "Market vs persistence", aName: "Market" }
    };
    return known[key] || { label: `${MODES[comparison.a]?.detail || comparison.a} vs ${MODES[comparison.b]?.detail || comparison.b}`, aName: MODES[comparison.a]?.detail || comparison.a };
  }
  function renderComparisons(comparisons) {
    const valid = Array.isArray(comparisons) ? comparisons.filter((item) => item && ["all", "news", "no_news"].includes(item.subset)
      && item.mae_diff != null && Number.isFinite(Number(item.mae_diff)) && Array.isArray(item.ci95) && item.ci95.length === 2
      && item.ci95.every((bound) => bound != null && Number.isFinite(Number(bound)))) : [];
    dom["backtest-comparisons"].hidden = valid.length === 0;
    dom["backtest-comparison-list"].replaceChildren();
    const subsetNames = { all: "all windows", news: "news windows", no_news: "no-news windows" };
    valid.forEach((comparison) => {
      const { label, aName } = comparisonWording(comparison);
      const low = Number(comparison.ci95[0]);
      const high = Number(comparison.ci95[1]);
      const includesZero = low <= 0 && high >= 0;
      const tone = includesZero ? "is-inconclusive" : high < 0 ? "is-significant" : "is-worse";
      const verdict = includesZero ? "Not significant · CI includes 0" : high < 0 ? "Significant improvement" : "Significant increase";
      const row = document.createElement("div");
      row.className = `comparison-row ${tone}`;
      row.dataset.subset = comparison.subset;
      const copy = document.createElement("div");
      copy.className = "comparison-copy";
      copy.append(document.createTextNode(`${label}, ${subsetNames[comparison.subset]} (n=${integer(comparison.n)}): `));
      const estimate = document.createElement("code");
      estimate.textContent = `${signed(comparison.mae_diff, 2)} bps MAE [95% CI ${signed(low, 2)}, ${signed(high, 2)}]`;
      copy.append(estimate);
      if (comparison.a_better_share != null && Number.isFinite(Number(comparison.a_better_share))) {
        const share = document.createElement("small");
        share.textContent = `${aName} has lower paired error in ${percent(comparison.a_better_share)} of these windows; this share is not a significance test.`;
        copy.append(share);
      }
      const badge = document.createElement("span");
      badge.className = "comparison-verdict";
      badge.textContent = verdict;
      row.append(copy, badge);
      row.title = `${comparison.a} minus ${comparison.b}; paired MAE difference with bootstrap 95% confidence interval.`;
      dom["backtest-comparison-list"].append(row);
    });
  }
  function renderBacktest() {
    const result = state.backtest;
    if (!result || !Array.isArray(result.conditions)) return;
    dom["backtest-content"].hidden = false;
    dom["backtest-period"].textContent = formatPeriod(result.period);
    dom["backtest-windows"].textContent = integer(result.n_windows);
    dom["backtest-pauses"].textContent = integer(result.decision?.pauses);
    const covered = result.decision?.spikes_covered ?? "—";
    dom["backtest-covered"].textContent = result.decision?.spikes == null ? covered : `${covered} / ${result.decision.spikes}`;
    const quantile = result.spike_quantile_dev == null ? null : Number(result.spike_quantile_dev);
    dom["backtest-threshold"].textContent = result.threshold_bps == null ? "—" : `${number(result.threshold_bps, 2)} bps${quantile == null ? "" : ` · q${quantile.toFixed(2)}`}`;
    const spikeCount = Number(result.n_actual_spikes);
    const windowCount = Number(result.n_windows);
    const hasSpikeShare = result.n_actual_spikes != null && Number.isFinite(spikeCount) && Number.isFinite(windowCount) && windowCount > 0;
    dom["backtest-spike-share"].textContent = hasSpikeShare ? `${integer(spikeCount)} / ${integer(windowCount)} · ${percent(spikeCount / windowCount)}` : "—";
    dom["backtest-regime-note"].textContent = `Fixed on September–October development data${quantile == null ? "" : ` (q${quantile.toFixed(2)})`}; this threshold is low for November’s crisis regime. Interpret the realized spike share and alert trade-off in that context.`;
    dom["backtest-generated"].textContent = `Generated ${formatZone(result.generated_at, "UTC")} · test data held out from development`;
    const byKind = result.by_kind && typeof result.by_kind === "object" ? result.by_kind : {};
    if (state.backtestKind !== "all" && !Array.isArray(byKind[state.backtestKind])) state.backtestKind = "all";
    const kind = state.backtestKind;
    const source = kind === "all" ? result.conditions : byKind[kind];
    const conditions = [...source].sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode));
    const sampleSize = conditions[0]?.n ?? (kind === "all" ? result.n_windows : kind === "news" ? result.n_news_windows : null);
    dom["backtest-slices"].hidden = !["news", "no_news"].some((name) => Array.isArray(byKind[name]));
    const sliceNames = { all: "All windows", news: "News", no_news: "No news" };
    dom["backtest-slices"].querySelectorAll("button").forEach((button) => {
      const name = button.dataset.kind;
      const rows = name === "all" ? result.conditions : byKind[name];
      button.hidden = !Array.isArray(rows);
      const count = name === "all" ? result.n_windows : rows?.[0]?.n ?? (name === "news" ? result.n_news_windows : null);
      button.textContent = `${sliceNames[name]}${count == null ? "" : ` · ${count}`}`;
      button.classList.toggle("is-active", name === kind);
      button.setAttribute("aria-pressed", String(name === kind));
    });
    dom["backtest-slice-note"].textContent = `${sliceNames[kind]} · ${sampleSize == null ? "sample size unavailable" : `n = ${sampleSize}`} · same held-out period and spike threshold`;
    renderComparisons(result.comparisons);
    dom["backtest-body"].replaceChildren();
    const bestMae = Math.min(...conditions.map((condition) => Number(condition.mae)));
    conditions.forEach((condition) => {
      const row = document.createElement("tr");
      if (Number(condition.mae) === bestMae) row.className = "best-condition";
      const values = [
        { value: MODES[condition.mode]?.label || condition.mode, detail: MODES[condition.mode]?.detail || condition.mode },
        { value: `${number(condition.mae, 2)} bps` }, { value: integer(condition.hits) },
        { value: integer(condition.misses) }, { value: integer(condition.false_alarms) }, { value: percent(condition.coverage_q10_q90) }
      ];
      values.forEach(({ value, detail }) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        if (detail) { const small = document.createElement("small"); small.textContent = detail; cell.append(small); }
        row.append(cell);
      });
      dom["backtest-body"].append(row);
    });
    if (backtestChart) backtestChart.destroy();
    if (window.Chart) {
      backtestChart = new Chart($("backtest-chart"), {
        type: "bar",
        data: { labels: conditions.map((condition) => MODES[condition.mode]?.detail || condition.mode), datasets: [{ data: conditions.map((condition) => Number(condition.mae)), backgroundColor: conditions.map((condition) => `${MODES[condition.mode]?.color || "#9aa8aa"}66`), borderColor: conditions.map((condition) => MODES[condition.mode]?.color || "#9aa8aa"), borderWidth: 1.5, borderRadius: 5, maxBarThickness: 55 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { ...tooltipBase(), callbacks: { label: (context) => `MAE: ${number(context.raw, 2)} bps` } } }, scales: { x: { grid: { display: false }, ticks: { font: { size: 9 } } }, y: { beginAtZero: true, grace: "15%", grid: { color: "rgba(40,50,56,.55)" }, ticks: { callback: (value) => `${value} bps` } } } }
      });
    }
    dom["backtest-button"].innerHTML = "Reload backtest <span aria-hidden=\"true\">↻</span>";
    updateSteps();
  }

  async function loadBacktest() {
    clearError();
    setBusy("backtest", true);
    try {
      const result = await api.backtest();
      if (!result || !Array.isArray(result.conditions) || result.conditions.length !== 3) throw new Error("Backtest must contain the three forecast conditions.");
      state.backtest = result;
      state.backtestKind = "all";
      renderBacktest();
    } catch (error) { showError(error); }
    finally { setBusy("backtest", false); }
  }

  function bindEvents() {
    dom["dismiss-error"].addEventListener("click", clearError);
    dom["scenario-select"].addEventListener("change", (event) => selectScenario(event.target.value));
    document.querySelectorAll('input[name="mode"]').forEach((input) => input.addEventListener("change", () => {
      state.epoch += 1;
      clearError();
      clearRun();
    }));
    dom["forecast-button"].addEventListener("click", runForecast);
    dom["reveal-button"].addEventListener("click", revealActual);
    dom["approve-button"].addEventListener("click", () => submitDecision("approved"));
    dom["reject-button"].addEventListener("click", () => submitDecision("rejected"));
    dom["backtest-button"].addEventListener("click", loadBacktest);
    dom["backtest-slices"].querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
      state.backtestKind = button.dataset.kind;
      renderBacktest();
    }));
  }

  async function init() {
    dom["mock-badge"].hidden = !MOCK;
    bindEvents();
    chartDefaults();
    if (!window.Chart) showError(new Error("Chart.js could not be loaded. Check the CDN connection and reload."));
    updateSteps();
    syncControls();
    await Promise.all([loadHealth(), loadScenarios()]);
  }

  init();
})();
