const storageKey = "investment-garden-plans";

const fields = {
  name: document.querySelector("#plan-name"),
  initial: document.querySelector("#initial-amount"),
  monthly: document.querySelector("#monthly-saving"),
  annual: document.querySelector("#annual-return"),
  years: document.querySelector("#years"),
  timing: document.querySelector("#deposit-timing"),
};

const outputs = {
  finalBalance: document.querySelector("#final-balance"),
  totalSaved: document.querySelector("#total-saved"),
  totalReturn: document.querySelector("#total-return"),
  resultsBody: document.querySelector("#results-body"),
  savedPlans: document.querySelector("#saved-plans"),
  updatedPill: document.querySelector("#updated-pill"),
  canvas: document.querySelector("#growth-chart"),
};

const form = document.querySelector("#calculator-form");
const saveButton = document.querySelector("#save-button");
const resetButton = document.querySelector("#reset-button");
const clearSavedButton = document.querySelector("#clear-saved");
const savedTemplate = document.querySelector("#saved-plan-template");

const formatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

const defaults = {
  name: "My future fund",
  initial: 1000,
  monthly: 500,
  annual: 7,
  years: 30,
  timing: false,
};

let savedPlans = readSavedPlans();

function getPlanFromForm() {
  return {
    id: createId(),
    name: fields.name.value.trim() || defaults.name,
    initial: toNumber(fields.initial.value, defaults.initial),
    monthly: toNumber(fields.monthly.value, defaults.monthly),
    annual: toNumber(fields.annual.value, defaults.annual),
    years: clamp(Math.round(toNumber(fields.years.value, defaults.years)), 1, 60),
    timing: fields.timing.checked,
    savedAt: new Date().toISOString(),
  };
}

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `plan-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function calculateProjection(plan) {
  const monthlyRate = plan.annual / 100 / 12;
  let balance = Math.max(0, plan.initial);
  const rows = [];

  for (let month = 1; month <= plan.years * 12; month += 1) {
    if (plan.timing) {
      balance += Math.max(0, plan.monthly);
    }

    balance *= 1 + monthlyRate;

    if (!plan.timing) {
      balance += Math.max(0, plan.monthly);
    }

    if (month % 12 === 0) {
      const year = month / 12;
      const saved = Math.max(0, plan.initial) + Math.max(0, plan.monthly) * month;
      rows.push({
        year,
        balance,
        saved,
        returns: balance - saved,
      });
    }
  }

  return rows;
}

function render() {
  const plan = getPlanFromForm();
  fields.years.value = plan.years;

  const rows = calculateProjection(plan);
  const final = rows.at(-1) || { balance: plan.initial, saved: plan.initial, returns: 0 };

  outputs.finalBalance.textContent = formatter.format(final.balance);
  outputs.totalSaved.textContent = formatter.format(final.saved);
  outputs.totalReturn.textContent = formatter.format(final.returns);
  outputs.updatedPill.textContent = `${plan.years} year${plan.years === 1 ? "" : "s"}`;

  outputs.resultsBody.replaceChildren(
    ...rows.map((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>Year ${row.year}</td>
        <td>${formatter.format(row.balance)}</td>
        <td>${formatter.format(row.saved)}</td>
        <td>${formatter.format(row.returns)}</td>
      `;
      return tr;
    }),
  );

  drawChart(rows);
}

function drawChart(rows) {
  const canvas = outputs.canvas;
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth * ratio;
  const height = canvas.clientHeight * ratio;
  canvas.width = width;
  canvas.height = height;
  ctx.scale(ratio, ratio);

  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  const padding = { top: 26, right: 26, bottom: 42, left: 64 };
  const chartWidth = cssWidth - padding.left - padding.right;
  const chartHeight = cssHeight - padding.top - padding.bottom;
  const maxValue = Math.max(...rows.flatMap((row) => [row.balance, row.saved]), 1);
  const yMax = niceCeiling(maxValue);

  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = "#fffefa";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  drawGrid(ctx, padding, chartWidth, chartHeight, yMax);
  drawSeries(ctx, rows, "saved", "#6bbf9b", padding, chartWidth, chartHeight, yMax);
  drawSeries(ctx, rows, "balance", "#ef7f76", padding, chartWidth, chartHeight, yMax);
  drawLegend(ctx, cssWidth);
}

function drawGrid(ctx, padding, chartWidth, chartHeight, yMax) {
  ctx.strokeStyle = "#efe3d5";
  ctx.fillStyle = "#697387";
  ctx.lineWidth = 1;
  ctx.font = "12px system-ui, sans-serif";

  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + chartHeight - (chartHeight / 4) * i;
    const value = (yMax / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + chartWidth, y);
    ctx.stroke();
    ctx.fillText(shortMoney(value), 12, y + 4);
  }
}

function drawSeries(ctx, rows, key, color, padding, chartWidth, chartHeight, yMax) {
  if (!rows.length) return;

  ctx.beginPath();
  rows.forEach((row, index) => {
    const x = padding.left + (rows.length === 1 ? chartWidth : (chartWidth / (rows.length - 1)) * index);
    const y = padding.top + chartHeight - (row[key] / yMax) * chartHeight;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();

  const last = rows.at(-1);
  const x = padding.left + chartWidth;
  const y = padding.top + chartHeight - (last[key] / yMax) * chartHeight;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawLegend(ctx, cssWidth) {
  const items = [
    { label: "Balance", color: "#ef7f76" },
    { label: "Saved", color: "#6bbf9b" },
  ];
  ctx.font = "13px system-ui, sans-serif";
  let x = cssWidth - 174;
  items.forEach((item) => {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(x, 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#253044";
    ctx.fillText(item.label, x + 10, 27);
    x += 82;
  });
}

function niceCeiling(value) {
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  return Math.ceil(value / magnitude) * magnitude;
}

function shortMoney(value) {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return formatter.format(value);
}

function readSavedPlans() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || [];
  } catch {
    return [];
  }
}

function writeSavedPlans() {
  localStorage.setItem(storageKey, JSON.stringify(savedPlans));
}

function saveCurrentPlan() {
  const plan = getPlanFromForm();
  savedPlans = [plan, ...savedPlans.filter((saved) => saved.name !== plan.name)].slice(0, 12);
  writeSavedPlans();
  renderSavedPlans();
  saveButton.textContent = "Saved";
  window.setTimeout(() => {
    saveButton.textContent = "Save this plan";
  }, 900);
}

function renderSavedPlans() {
  if (!savedPlans.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Saved plans will appear here so you can revisit them later.";
    outputs.savedPlans.replaceChildren(empty);
    return;
  }

  outputs.savedPlans.replaceChildren(
    ...savedPlans.map((plan) => {
      const item = savedTemplate.content.firstElementChild.cloneNode(true);
      const main = item.querySelector(".saved-main");
      const title = item.querySelector("strong");
      const meta = item.querySelector("span");
      const deleteButton = item.querySelector(".delete-plan");
      const final = calculateProjection(plan).at(-1);

      title.textContent = plan.name;
      meta.textContent = `${formatter.format(plan.monthly)}/mo · ${plan.annual}% · ${formatter.format(final.balance)}`;
      main.addEventListener("click", () => loadPlan(plan));
      deleteButton.addEventListener("click", () => deletePlan(plan.id));
      return item;
    }),
  );
}

function loadPlan(plan) {
  fields.name.value = plan.name;
  fields.initial.value = plan.initial;
  fields.monthly.value = plan.monthly;
  fields.annual.value = plan.annual;
  fields.years.value = plan.years;
  fields.timing.checked = plan.timing;
  render();
}

function deletePlan(planId) {
  savedPlans = savedPlans.filter((plan) => plan.id !== planId);
  writeSavedPlans();
  renderSavedPlans();
}

function resetForm() {
  fields.name.value = defaults.name;
  fields.initial.value = defaults.initial;
  fields.monthly.value = defaults.monthly;
  fields.annual.value = defaults.annual;
  fields.years.value = defaults.years;
  fields.timing.checked = defaults.timing;
  render();
}

form.addEventListener("input", render);
saveButton.addEventListener("click", saveCurrentPlan);
resetButton.addEventListener("click", resetForm);
clearSavedButton.addEventListener("click", () => {
  savedPlans = [];
  writeSavedPlans();
  renderSavedPlans();
});

document.querySelectorAll("[data-step-years]").forEach((button) => {
  button.addEventListener("click", () => {
    fields.years.value = clamp(Number(fields.years.value) + Number(button.dataset.stepYears), 1, 60);
    render();
  });
});

window.addEventListener("resize", render);
render();
renderSavedPlans();
