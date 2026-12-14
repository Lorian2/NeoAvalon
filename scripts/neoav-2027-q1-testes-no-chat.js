const MODULE_ID = "neoav-2027-q1-testes-no-chat";
const BAR_ID = `${MODULE_ID}-bar`;
const BTN_CLASS = `${MODULE_ID}-btn`;

const ATTRIBUTES = {
  corpo: "Corpo",
  agilidade: "Agilidade",
  tecnica: "Técnica",
  inteligencia: "Inteligência",
  sentidos: "Sentidos",
  moral: "Moral"
};

const D20_ATTRIBUTES = {
  none: "Nenhum Atributo",
  ...ATTRIBUTES
};

const TRAINING_TIERS = {
  untrained: { label: "Destreinado", multiplier: 0 },
  trained: { label: "Treinado", multiplier: 1 },
  expert: { label: "Especialista", multiplier: 2 }
};

const ROLL_MODES = {
  normal: { label: "Normal (1d20)", dice: "1d20" },
  advantage: { label: "Vantagem (2d20kh)", dice: "2d20kh" },
  disadvantage: { label: "Desvantagem (2d20kl)", dice: "2d20kl" }
};

const BASE_SKILLS = {
  arc: "Arcanismo",
  art: "Artes",
  atn: "Atenção",
  cie: "Ciências",
  con: "Conversa",
  elt: "Elite",
  fis: "Físico",
  his: "História",
  itm: "Intimidação",
  mal: "Malandragem",
  med: "Medicina",
  nat: "Natureza",
  prof1: "Profissão 1",
  prof2: "Profissão 2",
  rua: "Rua",
  sig: "Sigilo",
  tat: "Tática",
  tec: "Tecnologia",
  teo: "Teologia",
  vei: "Veículos"
};

const RESISTANCES = {
  esquiva: { label: "Esquiva", keys: ["res_esquiva", "esquiva", "esq"] },
  foco: { label: "Foco", keys: ["res_foco", "foco", "foc"] },
  vigor: { label: "Vigor", keys: ["res_vigor", "vigor", "vig"] }
};

/* ============================================================================
 * Utilitários
 * ========================================================================== */

function getActiveActor() {
  return canvas?.tokens?.controlled?.[0]?.actor ?? game.user?.character ?? null;
}

function getProps(actor) {
  return actor?.system?.props ?? actor?.system ?? {};
}

function readNumberProp(actor, key) {
  const raw = getProps(actor)[key];
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function readFirstNumberProp(actor, keys) {
  const props = getProps(actor);
  for (const key of keys) {
    if (props[key] !== undefined && props[key] !== null && props[key] !== "") {
      const parsed = Number(props[key]);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  const lowerMap = new Map(Object.entries(props).map(([k, v]) => [k.toLowerCase(), v]));
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && val !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function readTextProp(actor, key) {
  const raw = getProps(actor)[key];
  if (typeof raw === "string") return raw.trim();
  return raw != null ? String(raw).trim() : "";
}

function getHalfLevel(actor) {
  return Math.floor(readNumberProp(actor, "nvtotal") / 2);
}

function formatSigned(value) {
  return value >= 0 ? `+${value}` : `${value}`;
}

function escapeHtml(text) {
  const utils = foundry?.utils;
  if (typeof utils?.escapeHTML === "function") return utils.escapeHTML(text);
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildOptionsHtml(entries, selectedKey) {
  return Object.entries(entries)
    .map(([key, label]) => {
      const selected = key === selectedKey ? " selected" : "";
      return `<option value="${escapeHtml(key)}"${selected}>${escapeHtml(label)}</option>`;
    })
    .join("");
}

function buildFormula(dice, modifiers) {
  const parts = [dice];
  for (const { value, tag } of modifiers) {
    if (!value) continue;
    parts.push(`${formatSigned(value)}[${tag}]`);
  }
  return parts.join(" ");
}

function getSkillLabels(actor) {
  const labels = { ...BASE_SKILLS };
  const prof1 = readTextProp(actor, "nome_prof1");
  const prof2 = readTextProp(actor, "nome_prof2");
  if (prof1) labels.prof1 = `Profissão: ${prof1}`;
  if (prof2) labels.prof2 = `Profissão: ${prof2}`;
  return labels;
}

/* ============================================================================
 * Diálogos e Rolagens (DialogV2 - Foundry v14)
 * ========================================================================== */

async function openRollDialog({ title, actor, content, bindPreview, onRoll }) {
  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.wait) {
    ui.notifications.error("DialogV2 não disponível nesta versão do Foundry VTT.");
    return;
  }

  const submittedData = await DialogV2.wait({
    window: { title },
    position: { width: 420 },
    content: `<div class="${MODULE_ID}-dialog">${content}</div>`,
    rejectClose: false,
    buttons: [
      {
        action: "roll",
        label: "Rolar",
        icon: "fa-solid fa-dice-d20",
        default: true,
        callback: (_event, button) => {
          const form = button.form ?? button.closest("form");
          return form ? new FormData(form) : null;
        }
      },
      {
        action: "cancel",
        label: "Cancelar",
        icon: "fa-solid fa-times"
      }
    ],
    render: (_event, dialog) => {
      const root = dialog?.element ?? dialog;
      const form = root?.querySelector("form") ?? root?.querySelector(`.${MODULE_ID}-dialog`);
      if (!form) return;
      const update = () => bindPreview(form);
      form.addEventListener("input", update);
      form.addEventListener("change", update);
      update();
    }
  });

  if (!submittedData || submittedData === "cancel") return;

  const { formula, flavor } = onRoll(submittedData);
  const roll = new Roll(formula);
  await roll.evaluate();
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor
  });
}

async function openD20Dialog() {
  const actor = getActiveActor();
  if (!actor) {
    ui.notifications.warn("Selecione um token no mapa ou vincule um personagem ao seu usuário.");
    return;
  }

  const bt = readNumberProp(actor, "bt");
  const halfLevel = getHalfLevel(actor);

  const attrOptions = Object.fromEntries(
    Object.entries(D20_ATTRIBUTES).map(([key, label]) => [
      key,
      key === "none" ? label : `${label} (${formatSigned(readNumberProp(actor, key))})`
    ])
  );

  const trainingOptions = Object.fromEntries(
    Object.entries(TRAINING_TIERS).map(([key, { label, multiplier }]) => [
      key,
      `${label} (${formatSigned(bt * multiplier)})`
    ])
  );

  const modeOptions = Object.fromEntries(
    Object.entries(ROLL_MODES).map(([key, { label }]) => [key, label])
  );

  const content = `
    <div class="${MODULE_ID}-actor">Personagem: <strong>${escapeHtml(actor.name)}</strong></div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-d20-attr">Atributo</label>
      <select id="${MODULE_ID}-d20-attr" name="attribute">${buildOptionsHtml(attrOptions, "none")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-d20-training">Treinamento (BT: ${bt})</label>
      <select id="${MODULE_ID}-d20-training" name="training">${buildOptionsHtml(trainingOptions, "untrained")}</select>
    </div>
    <label class="${MODULE_ID}-checkbox">
      <input type="checkbox" name="useHalfLevel" checked />
      <span>Soma metade do nível? (${formatSigned(halfLevel)})</span>
    </label>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-d20-mode">Modo de Rolagem</label>
      <select id="${MODULE_ID}-d20-mode" name="mode">${buildOptionsHtml(modeOptions, "normal")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-d20-bonus">Bônus Manual</label>
      <input id="${MODULE_ID}-d20-bonus" type="number" name="bonus" value="0" step="1" />
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-d20-label">Rótulo Personalizado</label>
      <input id="${MODULE_ID}-d20-label" type="text" name="customLabel" placeholder="Ex.: Iniciativa, Resistência..." />
    </div>
    <div class="${MODULE_ID}-field">
      <label>Prévia da Fórmula</label>
      <div class="${MODULE_ID}-preview" data-preview></div>
    </div>
  `;

  const computeD20 = (getVal) => {
    const attrKey = getVal("attribute") || "none";
    const trainingKey = getVal("training") || "untrained";
    const modeKey = getVal("mode") || "normal";
    const useHalfLevel = Boolean(getVal("useHalfLevel"));
    const manualBonus = Number(getVal("bonus")) || 0;
    const customLabel = String(getVal("customLabel") || "").trim();

    const attrVal = attrKey === "none" ? 0 : readNumberProp(actor, attrKey);
    const tier = TRAINING_TIERS[trainingKey] ?? TRAINING_TIERS.untrained;
    const trainingVal = bt * tier.multiplier;
    const dice = (ROLL_MODES[modeKey] ?? ROLL_MODES.normal).dice;

    const formula = buildFormula(dice, [
      { value: attrVal, tag: D20_ATTRIBUTES[attrKey] ?? attrKey },
      { value: trainingVal, tag: tier.label },
      { value: useHalfLevel ? halfLevel : 0, tag: "Metade do Nível" },
      { value: manualBonus, tag: "Bônus" }
    ]);

    const baseTitle = customLabel || (attrKey !== "none" ? `Teste de ${D20_ATTRIBUTES[attrKey]}` : "Teste d20");
    const flavor = `<strong>${escapeHtml(baseTitle)}</strong> <small>(${escapeHtml(ROLL_MODES[modeKey]?.label ?? "Normal")})</small>`;
    return { formula, flavor };
  };

  await openRollDialog({
    title: "Teste d20",
    actor,
    content,
    bindPreview: (form) => {
      const previewEl = form.querySelector("[data-preview]");
      if (!previewEl) return;
      const { formula } = computeD20((name) => {
        const el = form.querySelector(`[name="${name}"]`);
        return el?.type === "checkbox" ? el.checked : el?.value;
      });
      previewEl.textContent = formula;
    },
    onRoll: (formData) =>
      computeD20((name) => (name === "useHalfLevel" ? formData.has(name) : formData.get(name)))
  });
}

async function openSkillDialog() {
  const actor = getActiveActor();
  if (!actor) {
    ui.notifications.warn("Selecione um token no mapa ou vincule um personagem ao seu usuário.");
    return;
  }

  const skillLabels = getSkillLabels(actor);
  const halfLevel = getHalfLevel(actor);

  const skillOptions = Object.fromEntries(
    Object.entries(skillLabels).map(([key, label]) => [
      key,
      `${label} (${formatSigned(readNumberProp(actor, key))})`
    ])
  );

  const attrOptions = Object.fromEntries(
    Object.entries(ATTRIBUTES).map(([key, label]) => [
      key,
      `${label} (${formatSigned(readNumberProp(actor, key))})`
    ])
  );

  const modeOptions = Object.fromEntries(
    Object.entries(ROLL_MODES).map(([key, { label }]) => [key, label])
  );

  const content = `
    <div class="${MODULE_ID}-actor">Personagem: <strong>${escapeHtml(actor.name)}</strong> (Metade do nível: ${formatSigned(halfLevel)})</div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-skill-key">Perícia</label>
      <select id="${MODULE_ID}-skill-key" name="skill">${buildOptionsHtml(skillOptions, "atn")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-skill-attr">Atributo</label>
      <select id="${MODULE_ID}-skill-attr" name="attribute">${buildOptionsHtml(attrOptions, "sentidos")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-skill-mode">Modo de Rolagem</label>
      <select id="${MODULE_ID}-skill-mode" name="mode">${buildOptionsHtml(modeOptions, "normal")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-skill-bonus">Bônus Manual</label>
      <input id="${MODULE_ID}-skill-bonus" type="number" name="bonus" value="0" step="1" />
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-skill-label">Rótulo Personalizado</label>
      <input id="${MODULE_ID}-skill-label" type="text" name="customLabel" placeholder="Opcional..." />
    </div>
    <div class="${MODULE_ID}-field">
      <label>Prévia da Fórmula</label>
      <div class="${MODULE_ID}-preview" data-preview></div>
    </div>
  `;

  const computeSkill = (getVal) => {
    const skillKey = getVal("skill") || "atn";
    const attrKey = getVal("attribute") || "sentidos";
    const modeKey = getVal("mode") || "normal";
    const manualBonus = Number(getVal("bonus")) || 0;
    const customLabel = String(getVal("customLabel") || "").trim();

    const skillName = skillLabels[skillKey] ?? skillKey;
    const attrName = ATTRIBUTES[attrKey] ?? attrKey;
    const skillVal = readNumberProp(actor, skillKey);
    const attrVal = readNumberProp(actor, attrKey);
    const dice = (ROLL_MODES[modeKey] ?? ROLL_MODES.normal).dice;

    const formula = buildFormula(dice, [
      { value: skillVal, tag: skillName },
      { value: attrVal, tag: attrName },
      { value: halfLevel, tag: "Metade do Nível" },
      { value: manualBonus, tag: "Bônus" }
    ]);

    const baseTitle = customLabel || `Teste de ${skillName} (${attrName})`;
    const flavor = `<strong>${escapeHtml(baseTitle)}</strong> <small>(${escapeHtml(ROLL_MODES[modeKey]?.label ?? "Normal")})</small>`;
    return { formula, flavor };
  };

  await openRollDialog({
    title: "Teste de Perícia",
    actor,
    content,
    bindPreview: (form) => {
      const previewEl = form.querySelector("[data-preview]");
      if (!previewEl) return;
      const { formula } = computeSkill((name) => form.querySelector(`[name="${name}"]`)?.value);
      previewEl.textContent = formula;
    },
    onRoll: (formData) => computeSkill((name) => formData.get(name))
  });
}

async function openResistanceDialog() {
  const actor = getActiveActor();
  if (!actor) {
    ui.notifications.warn("Selecione um token no mapa ou vincule um personagem ao seu usuário.");
    return;
  }

  const resistanceOptions = Object.fromEntries(
    Object.entries(RESISTANCES).map(([key, { label, keys }]) => [
      key,
      `${label} (${formatSigned(readFirstNumberProp(actor, keys))})`
    ])
  );

  const modeOptions = Object.fromEntries(
    Object.entries(ROLL_MODES).map(([key, { label }]) => [key, label])
  );

  const content = `
    <div class="${MODULE_ID}-actor">Personagem: <strong>${escapeHtml(actor.name)}</strong></div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-res-key">Resistência</label>
      <select id="${MODULE_ID}-res-key" name="resistance">${buildOptionsHtml(resistanceOptions, "esquiva")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-res-mode">Modo de Rolagem</label>
      <select id="${MODULE_ID}-res-mode" name="mode">${buildOptionsHtml(modeOptions, "normal")}</select>
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-res-bonus">Bônus Manual</label>
      <input id="${MODULE_ID}-res-bonus" type="number" name="bonus" value="0" step="1" />
    </div>
    <div class="${MODULE_ID}-field">
      <label for="${MODULE_ID}-res-label">Rótulo Personalizado</label>
      <input id="${MODULE_ID}-res-label" type="text" name="customLabel" placeholder="Opcional..." />
    </div>
    <div class="${MODULE_ID}-field">
      <label>Prévia da Fórmula</label>
      <div class="${MODULE_ID}-preview" data-preview></div>
    </div>
  `;

  const computeResistance = (getVal) => {
    const resKey = getVal("resistance") || "esquiva";
    const modeKey = getVal("mode") || "normal";
    const manualBonus = Number(getVal("bonus")) || 0;
    const customLabel = String(getVal("customLabel") || "").trim();

    const resEntry = RESISTANCES[resKey] ?? RESISTANCES.esquiva;
    const resVal = readFirstNumberProp(actor, resEntry.keys);
    const dice = (ROLL_MODES[modeKey] ?? ROLL_MODES.normal).dice;

    const formula = buildFormula(dice, [
      { value: resVal, tag: resEntry.label },
      { value: manualBonus, tag: "Bônus" }
    ]);

    const baseTitle = customLabel || `Teste de ${resEntry.label}`;
    const flavor = `<strong>${escapeHtml(baseTitle)}</strong> <small>(${escapeHtml(ROLL_MODES[modeKey]?.label ?? "Normal")})</small>`;
    return { formula, flavor };
  };

  await openRollDialog({
    title: "Teste de Resistência",
    actor,
    content,
    bindPreview: (form) => {
      const previewEl = form.querySelector("[data-preview]");
      if (!previewEl) return;
      const { formula } = computeResistance((name) => form.querySelector(`[name="${name}"]`)?.value);
      previewEl.textContent = formula;
    },
    onRoll: (formData) => computeResistance((name) => formData.get(name))
  });
}

/* ============================================================================
 * Injeção dos botões acima da caixa de mensagem do chat (Foundry v14)
 * ========================================================================== */

function findChatInputContainer(root) {
  const scope = root instanceof HTMLElement ? root : document;
  const direct =
    scope.querySelector("#chat-form") ??
    scope.querySelector("form.chat-form") ??
    scope.querySelector(".chat-form") ??
    scope.querySelector("[data-application-part='input']");
  if (direct) return direct;

  const inputEl =
    scope.querySelector("prose-mirror") ??
    scope.querySelector("textarea.chat-input") ??
    scope.querySelector("#chat-message") ??
    scope.querySelector("textarea");
  return inputEl?.closest("form, [data-application-part], div") ?? inputEl?.parentElement ?? null;
}

function createActionButton(label, iconClass, handler) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = BTN_CLASS;
  btn.innerHTML = `<i class="${iconClass}"></i> ${label}`;
  btn.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await handler();
    } catch (err) {
      console.error(`[${MODULE_ID}] Erro ao executar ação:`, err);
      ui.notifications?.error(`Erro no módulo ${MODULE_ID}: ${err?.message ?? err}`);
    }
  });
  return btn;
}

function injectChatButtons(root) {
  const container = findChatInputContainer(root);
  if (!container || !container.parentElement) return;

  const existing = container.parentElement.querySelector(`#${BAR_ID}`);
  if (existing) return;

  const bar = document.createElement("div");
  bar.id = BAR_ID;

  const d20Btn = createActionButton("Teste d20", "fa-solid fa-dice-d20", openD20Dialog);
  const skillBtn = createActionButton("Teste de Perícia", "fa-solid fa-list-check", openSkillDialog);
  const resBtn = createActionButton("Teste de Resistência", "fa-solid fa-shield-halved", openResistanceDialog);

  bar.append(d20Btn, skillBtn, resBtn);
  container.parentElement.insertBefore(bar, container);
}

Hooks.on("renderChatLog", (_app, html) => {
  const root = html?.[0] ?? html;
  injectChatButtons(root);
});

Hooks.on("renderChatInput", (_app, html) => {
  const root = html?.[0] ?? html;
  injectChatButtons(root);
});

Hooks.once("ready", () => {
  injectChatButtons(ui.chat?.element ?? document);
});
