// Loyalty card business rules. Pure functions, no DOM: used by app.js and by the tests.
// Works in the browser (window.Loyalty) and in Node (module.exports).
(function (root) {
  "use strict";

  const DEFAULT_SETTINGS = {
    businessName: "Açaí da Praia",
    stampsNeeded: 10,
    reward: "1 açaí de 500 ml grátis",
    staffPin: "1234",
  };

  function normalizePhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    // accept with or without country code 55
    const local = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
    if (local.length < 10 || local.length > 11) {
      throw new Error("Telefone inválido. Use DDD + número, ex.: (84) 99999-0000");
    }
    return local;
  }

  function formatPhone(phone) {
    const p = normalizePhone(phone);
    return p.length === 11
      ? `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}`
      : `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}`;
  }

  function emptyState() {
    return { settings: { ...DEFAULT_SETTINGS }, customers: {} };
  }

  function getOrCreateCustomer(state, rawPhone, name, now) {
    const phone = normalizePhone(rawPhone);
    if (!state.customers[phone]) {
      state.customers[phone] = {
        phone,
        name: (name || "").trim() || "Cliente",
        stamps: 0,
        rewardsRedeemed: 0,
        createdAt: now.toISOString(),
        history: [],
      };
    } else if (name && name.trim()) {
      state.customers[phone].name = name.trim();
    }
    return state.customers[phone];
  }

  function findCustomer(state, rawPhone) {
    return state.customers[normalizePhone(rawPhone)] || null;
  }

  function addStamp(state, rawPhone, now) {
    const c = findCustomer(state, rawPhone);
    if (!c) throw new Error("Cliente não encontrado.");
    if (c.stamps >= state.settings.stampsNeeded) {
      throw new Error("Cartão completo. Resgate o prêmio antes de carimbar de novo.");
    }
    c.stamps += 1;
    c.history.unshift({ type: "stamp", at: now.toISOString() });
    return c;
  }

  function undoLastStamp(state, rawPhone, now) {
    const c = findCustomer(state, rawPhone);
    if (!c || c.stamps === 0) throw new Error("Não há carimbo para desfazer.");
    c.stamps -= 1;
    c.history.unshift({ type: "undo", at: now.toISOString() });
    return c;
  }

  function canRedeem(state, customer) {
    return customer.stamps >= state.settings.stampsNeeded;
  }

  function redeem(state, rawPhone, now) {
    const c = findCustomer(state, rawPhone);
    if (!c) throw new Error("Cliente não encontrado.");
    if (!canRedeem(state, c)) {
      const missing = state.settings.stampsNeeded - c.stamps;
      throw new Error(missing > 1 ? `Ainda faltam ${missing} carimbos.` : "Ainda falta 1 carimbo.");
    }
    c.stamps = 0;
    c.rewardsRedeemed += 1;
    c.history.unshift({ type: "redeem", at: now.toISOString(), reward: state.settings.reward });
    return c;
  }

  function updateSettings(state, changes) {
    const next = { ...state.settings, ...changes };
    next.stampsNeeded = Number(next.stampsNeeded);
    if (!Number.isInteger(next.stampsNeeded) || next.stampsNeeded < 3 || next.stampsNeeded > 20) {
      throw new Error("O cartão precisa ter entre 3 e 20 carimbos.");
    }
    if (!String(next.businessName).trim()) throw new Error("Informe o nome do negócio.");
    if (!String(next.reward).trim()) throw new Error("Informe o prêmio.");
    if (!/^\d{4,6}$/.test(String(next.staffPin))) throw new Error("O PIN deve ter de 4 a 6 números.");
    // customers above the new limit keep their stamps capped at the new size
    for (const c of Object.values(state.customers)) c.stamps = Math.min(c.stamps, next.stampsNeeded);
    state.settings = next;
    return next;
  }

  function stats(state, now) {
    const customers = Object.values(state.customers);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    const recent = (type) =>
      customers.reduce((n, c) => n + c.history.filter((h) => h.type === type && new Date(h.at) >= thirtyDaysAgo).length, 0);
    return {
      customers: customers.length,
      stampsLast30Days: recent("stamp") - recent("undo"),
      rewardsLast30Days: recent("redeem"),
      closeToReward: customers.filter((c) => state.settings.stampsNeeded - c.stamps <= 2 && c.stamps > 0).length,
    };
  }

  function exportBackup(state) {
    return JSON.stringify({ version: 1, ...state }, null, 2);
  }

  function importBackup(json) {
    const data = JSON.parse(json);
    if (data.version !== 1 || !data.settings || typeof data.customers !== "object") {
      throw new Error("Arquivo de backup inválido.");
    }
    return { settings: { ...DEFAULT_SETTINGS, ...data.settings }, customers: data.customers };
  }

  const api = {
    DEFAULT_SETTINGS, normalizePhone, formatPhone, emptyState, getOrCreateCustomer, findCustomer,
    addStamp, undoLastStamp, canRedeem, redeem, updateSettings, stats, exportBackup, importBackup,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Loyalty = api;
})(typeof window !== "undefined" ? window : globalThis);
