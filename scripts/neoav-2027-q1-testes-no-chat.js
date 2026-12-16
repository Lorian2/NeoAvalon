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
    <div class="${MODULE_ID}-actor">Personagem: <strong>${escapeHtml(actor.name)}</strong></div>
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

async function openAttributesDialog() {
  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.wait) {
    ui.notifications.error("DialogV2 não disponível nesta versão do Foundry VTT.");
    return;
  }

  const escolha = await DialogV2.wait({
    window: {
      title: "Rolagem de Atributos (4d6dl1)",
      icon: "fa-solid fa-dice-d6"
    },
    position: {
      width: 360
    },
    content: `
      <div style="display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 0;">
        <label for="atr-suplente" style="margin: 0; line-height: 1.2; white-space: nowrap; cursor: pointer;">Incluir Suplente (sétima rolagem)</label>
        <input type="checkbox" id="atr-suplente" name="suplente" style="margin: 0; flex: 0 0 auto;" />
      </div>
    `,
    buttons: [
      {
        action: "rolar",
        label: "Rolar",
        icon: "fa-solid fa-dice",
        default: true,
        callback: (_event, button) => ({
          action: "rolar",
          suplente: button.form?.elements.suplente?.checked ?? false
        })
      },
      {
        action: "cancelar",
        label: "Cancelar",
        icon: "fa-solid fa-xmark"
      }
    ],
    rejectClose: false
  });

  if (!escolha || escolha.action !== "rolar") return;

  const quantidade = escolha.suplente ? 7 : 6;
  const rolls = [];
  for (let i = 0; i < quantidade; i++) {
    const roll = new Roll("4d6dl1");
    await roll.evaluate();
    rolls.push(roll);
  }

  const calcularAtributo = (valor) => Math.max(-2, Math.floor((valor - 10) / 2));
  const formatarAtributo = (mod) => (mod > 0 ? `+${mod}` : `${mod}`);
  const estiloParaSoma = (soma) => (soma < 6 ? ' style="color: red;"' : "");

  const principais = rolls
    .slice(0, 6)
    .map((r) => r.total)
    .sort((a, b) => b - a);
  const atributos = principais.map(calcularAtributo);
  const atributosFormatados = atributos.map(formatarAtributo);
  const somaAtributos = atributos.reduce((acc, mod) => acc + mod, 0);

  const cellStyle = "text-align: center; padding: 5px 8px; line-height: 1;";

  let linhasTabela = principais
    .map(
      (valor, index) => `
        <tr>
          <td style="${cellStyle}">${valor}</td>
          <td style="${cellStyle}">${atributosFormatados[index]}</td>
        </tr>
      `
    )
    .join("");

  let notaSuplente = "";
  let linhaSomaSuplente = "";

  if (escolha.suplente) {
    notaSuplente = `<p style="font-size: 0.85em; margin-bottom: 6px; line-height: 1.25;">Se a Soma dos Atributos for inferior a 6, troque o menor valor pelo Suplente e faça a soma novamente. Se a nova soma ainda for insatisfatória, role novamente.</p>`;

    const valorSuplente = rolls[6].total;
    const atributoSuplente = formatarAtributo(calcularAtributo(valorSuplente));
    const suplenteCellStyle = `${cellStyle} color: #0000FF;`;

    linhasTabela += `
      <tr style="color: #0000FF;">
        <td style="${suplenteCellStyle}">${valorSuplente} (Suplente)</td>
        <td style="${suplenteCellStyle}">${atributoSuplente}</td>
      </tr>
    `;

    if (somaAtributos < 6) {
      const comSuplente = [...principais.slice(0, 5), valorSuplente];
      const somaComSuplente = comSuplente
        .map(calcularAtributo)
        .reduce((acc, mod) => acc + mod, 0);

      linhaSomaSuplente = `<p${estiloParaSoma(somaComSuplente)}><strong>Soma dos Atributos (Suplente):</strong> ${somaComSuplente}</p>`;
    }
  }

  const resumoHtml = `
    <div class="atributos-resumo">
      ${notaSuplente}
      <table style="width: 100%; border-collapse: collapse; text-align: center; margin-bottom: 6px;">
        <thead>
          <tr>
            <th style="${cellStyle}">Rolagens</th>
            <th style="${cellStyle}">Atributos</th>
          </tr>
        </thead>
        <tbody>
          ${linhasTabela}
        </tbody>
      </table>
      <p${estiloParaSoma(somaAtributos)}><strong>Soma dos Atributos:</strong> ${somaAtributos}</p>
      ${linhaSomaSuplente}
    </div>
  `;

  const message = new ChatMessage({
    speaker: ChatMessage.getSpeaker(),
    flavor: escolha.suplente
      ? "Rolagem de Atributos (6× 4d6dl1 + Suplente)"
      : "Rolagem de Atributos (6× 4d6dl1)",
    content: resumoHtml,
    rolls,
    sound: CONFIG.sounds.dice
  });

  message.applyMode(game.settings.get("core", "messageMode"));

  const messageData = message.toObject();
  messageData.rolls = rolls;
  await ChatMessage.create(messageData);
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
  const skillBtn = createActionButton("Perícia", "fa-solid fa-list-check", openSkillDialog);
  const attrBtn = createActionButton("Atributos", "fa-solid fa-user", openAttributesDialog);
  const resBtn = createActionButton("Resistência", "fa-solid fa-shield-halved", openResistanceDialog);

  bar.append(d20Btn, skillBtn, attrBtn, resBtn);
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
