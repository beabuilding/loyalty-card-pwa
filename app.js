// UI layer. All business rules live in loyalty.js.
(function () {
  "use strict";
  const L = window.Loyalty;
  const STORAGE_KEY = "loyalty-card-v1";
  const $ = (sel, root = document) => root.querySelector(sel);

  // ------------------------------------------------------------ storage
  let memoryFallback = null;
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? L.importBackup(raw) : seedDemo();
    } catch (e) {
      return memoryFallback || (memoryFallback = seedDemo());
    }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, L.exportBackup(state)); }
    catch (e) { memoryFallback = state; }
  }
  function seedDemo() {
    // two fictional customers so the demo is not empty
    const s = L.emptyState();
    const now = new Date();
    const daysAgo = (d) => new Date(now.getTime() - d * 86400000);
    L.getOrCreateCustomer(s, "84999990001", "Ana", daysAgo(40));
    for (let i = 8; i >= 1; i--) L.addStamp(s, "84999990001", daysAgo(i * 3));
    L.getOrCreateCustomer(s, "84999990002", "Bruno", daysAgo(20));
    for (let i = 3; i >= 1; i--) L.addStamp(s, "84999990002", daysAgo(i * 4));
    return s;
  }

  let state = load();
  let unlocked = false;

  // ------------------------------------------------------------ helpers
  function toast(text) {
    const old = $(".toast");
    if (old) old.remove();
    const el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function svg(id) {
    return `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  }

  const fmtDate = (iso) =>
    new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const HISTORY_LABEL = { stamp: "Carimbo", undo: "Carimbo desfeito", redeem: "Prêmio resgatado" };

  function renderCard(customer, { justStamped = false } = {}) {
    const { stampsNeeded, reward, businessName } = state.settings;
    const node = $("#card-template").content.cloneNode(true);
    $(".card-business", node).textContent = businessName;
    $(".card-customer", node).textContent = customer.name;
    $(".card-count", node).innerHTML = `${customer.stamps}<small>/${stampsNeeded}</small>`;
    $(".card", node).setAttribute("aria-label", `${customer.stamps} de ${stampsNeeded} carimbos`);

    const list = $(".stamps", node);
    for (let i = 1; i <= stampsNeeded; i++) {
      const li = document.createElement("li");
      const filled = i <= customer.stamps;
      const isReward = i === stampsNeeded;
      li.className = "stamp" + (filled ? " filled" : "") + (isReward ? " reward" : "") +
        (justStamped && i === customer.stamps ? " new" : "");
      li.innerHTML = filled ? svg(isReward ? "i-gift" : "i-check") : isReward ? svg("i-gift") : "";
      list.appendChild(li);
    }

    const missing = stampsNeeded - customer.stamps;
    $(".card-reward", node).innerHTML = missing > 0
      ? `${missing > 1 ? "Faltam" : "Falta"} <strong>${missing}</strong> para ganhar: ${escapeHtml(reward)}`
      : `<strong>Prêmio liberado:</strong> ${escapeHtml(reward)}`;
    return node;
  }

  function renderHistory(customer) {
    const wrap = document.createElement("div");
    wrap.className = "history";
    const items = customer.history.slice(0, 8)
      .map((h) => `<li><span>${HISTORY_LABEL[h.type]}</span><time datetime="${h.at}">${fmtDate(h.at)}</time></li>`)
      .join("");
    wrap.innerHTML = `<h2>Histórico</h2>${items ? `<ul>${items}</ul>` : `<p class="empty">Nenhuma visita ainda.</p>`}`;
    return wrap;
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function refreshHeader() {
    $("#business-name").textContent = state.settings.businessName;
    document.title = `Cartão Fidelidade · ${state.settings.businessName}`;
  }

  // ------------------------------------------------------------ tabs
  function show(view) {
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.view === view)));
    document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== `view-${view}`));
    if (view === "counter") renderStats();
    if (view === "settings") fillSettings();
  }
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));

  // ------------------------------------------------------------ customer view
  $("#card-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const out = $("#card-result");
    out.innerHTML = "";
    $("#card-error").textContent = "";
    try {
      const c = L.findCustomer(state, $("#card-phone").value);
      if (!c) {
        $("#card-error").textContent = "Ainda não há cartão com esse número. Peça seu primeiro carimbo no balcão.";
        return;
      }
      out.append(renderCard(c), renderHistory(c));
    } catch (err) {
      $("#card-error").textContent = err.message;
    }
  });

  // ------------------------------------------------------------ staff lock
  document.querySelectorAll(".pin-form").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("input", form);
      const error = form.parentElement.querySelector(".error");
      if (input.value === state.settings.staffPin) {
        unlocked = true;
        input.value = "";
        error.textContent = "";
        applyLock();
        const view = form.closest(".view").id.replace("view-", "");
        show(view);
      } else {
        error.textContent = "PIN incorreto.";
        input.select();
      }
    });
  });

  function applyLock() {
    document.querySelectorAll("[data-lock]").forEach((el) => (el.hidden = unlocked));
    document.querySelectorAll("[data-unlocked]").forEach((el) => (el.hidden = !unlocked));
  }

  $("#lock-btn").addEventListener("click", () => {
    unlocked = false;
    applyLock();
    $("#counter-result").innerHTML = "";
    show("card");
  });

  // ------------------------------------------------------------ counter
  let currentPhone = null;

  function renderCounter(justStamped = false) {
    const out = $("#counter-result");
    out.innerHTML = "";
    if (!currentPhone) return;
    const c = L.findCustomer(state, currentPhone);
    const full = L.canRedeem(state, c);

    const actions = document.createElement("div");
    actions.className = "actions";
    actions.innerHTML = `
      <button class="btn primary" data-act="stamp" ${full ? "disabled" : ""}>${svg("i-check")} Carimbar compra</button>
      <button class="btn gold" data-act="redeem" ${full ? "" : "disabled"}>${svg("i-gift")} Resgatar prêmio</button>
      <button class="btn" data-act="undo" ${c.stamps ? "" : "disabled"}>Desfazer carimbo</button>`;
    out.append(renderCard(c, { justStamped }), actions, renderHistory(c));
  }

  $("#counter-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#counter-error").textContent = "";
    try {
      const existed = !!L.findCustomer(state, $("#counter-phone").value);
      const c = L.getOrCreateCustomer(state, $("#counter-phone").value, $("#counter-name").value, new Date());
      save();
      currentPhone = c.phone;
      $("#counter-name").value = "";
      renderCounter();
      if (!existed) toast(`Cartão criado para ${c.name}`);
    } catch (err) {
      $("#counter-error").textContent = err.message;
    }
  });

  $("#counter-result").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    try {
      const now = new Date();
      if (btn.dataset.act === "stamp") {
        const c = L.addStamp(state, currentPhone, now);
        toast(L.canRedeem(state, c) ? "Cartão completo! Prêmio liberado." : "Carimbo adicionado");
      } else if (btn.dataset.act === "redeem") {
        L.redeem(state, currentPhone, now);
        toast("Prêmio resgatado. Novo cartão iniciado.");
      } else if (btn.dataset.act === "undo") {
        L.undoLastStamp(state, currentPhone, now);
        toast("Último carimbo desfeito");
      }
      save();
      renderCounter(btn.dataset.act === "stamp");
      renderStats();
    } catch (err) {
      toast(err.message);
    }
  });

  function renderStats() {
    const s = L.stats(state, new Date());
    $("#stats").innerHTML = [
      [s.customers, "clientes com cartão"],
      [s.stampsLast30Days, "carimbos em 30 dias"],
      [s.rewardsLast30Days, "prêmios em 30 dias"],
      [s.closeToReward, "perto do prêmio (faltam até 2)"],
    ].map(([n, label]) => `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`).join("");
  }

  // ------------------------------------------------------------ settings
  function fillSettings() {
    const f = $("#settings-form");
    for (const [k, v] of Object.entries(state.settings)) if (f.elements[k]) f.elements[k].value = v;
    $("#settings-error").textContent = $("#settings-ok").textContent = "";
  }

  $("#settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    $("#settings-error").textContent = $("#settings-ok").textContent = "";
    try {
      L.updateSettings(state, {
        businessName: f.elements.businessName.value.trim(),
        stampsNeeded: f.elements.stampsNeeded.value,
        reward: f.elements.reward.value.trim(),
        staffPin: f.elements.staffPin.value.trim(),
      });
      save();
      refreshHeader();
      $("#settings-ok").textContent = "Ajustes salvos.";
    } catch (err) {
      $("#settings-error").textContent = err.message;
    }
  });

  $("#export-btn").addEventListener("click", () => {
    const blob = new Blob([L.exportBackup(state)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `fidelidade-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $("#import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      state = L.importBackup(await file.text());
      save();
      refreshHeader();
      fillSettings();
      toast("Backup restaurado");
    } catch (err) {
      toast(err.message);
    }
    e.target.value = "";
  });

  // ------------------------------------------------------------ offline / PWA
  const updateOnline = () => ($("#offline-tag").hidden = navigator.onLine);
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);
  updateOnline();

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  refreshHeader();
  applyLock();
})();
