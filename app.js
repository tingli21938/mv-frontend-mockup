(() => {
  const screens = ["list", "detail", "monitor"];
  const STATE_KEY = "mv-vaults-state";
  const BILLING_KEY = "mv-billing-mode"; // "trial" = during trial week, "paid" = after trial ended (demo clock)
  const EDU_KEY = "mv-edu-collapsed";
  const TRIAL_DAYS = 7;

  const modal = document.getElementById("new-vault-modal");
  const modelType = document.getElementById("model-type");
  const modelName = document.getElementById("model-name");
  const minRep = document.getElementById("min-rep");
  const maxRep = document.getElementById("max-rep");
  const ackTrial = document.getElementById("confirm-ack-trial");
  const ackPaid = document.getElementById("confirm-ack-paid");
  const createBtn = document.getElementById("create-vault-btn");
  const continueBtn = document.getElementById("continue-trial-btn");
  const backBtn = document.getElementById("back-to-configure");
  const vaultName = document.getElementById("vault-name");
  const vaultDesc = document.getElementById("vault-desc");
  const nameError = document.getElementById("vault-name-error");
  const descCount = document.getElementById("desc-count");
  const toast = document.getElementById("toast");
  const vaultsList = document.getElementById("vaults-list");

  let vaults = [];
  let trialStartedAt = null; // ISO string when first vault was created
  let selectedId = null;
  let demoClock = "trial"; // demo override: during trial week vs after ended

  function money(n) {
    return `$${n.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function formatDate(d) {
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatDateTime(d) {
    return d.toLocaleString("en-US", {
      month: "numeric",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function slugSuffix() {
    return Math.random().toString(36).slice(2, 8);
  }

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove("hidden");
    toast.classList.add("is-visible");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toast.classList.remove("is-visible");
      toast.classList.add("hidden");
    }, 3200);
  }

  function trialEndDate() {
    if (!trialStartedAt) return null;
    const end = new Date(trialStartedAt);
    end.setDate(end.getDate() + TRIAL_DAYS);
    return end;
  }

  /** True when new vaults should use trial confirm (not billing). */
  function isTrialActive() {
    if (demoClock === "paid") return false;
    if (!trialStartedAt) return true; // first vault starts the trial
    return new Date() < trialEndDate();
  }

  function selectedVault() {
    return vaults.find((v) => v.id === selectedId) || vaults[0] || null;
  }

  function loadDemoClock() {
    try {
      demoClock = localStorage.getItem(BILLING_KEY) === "paid" ? "paid" : "trial";
    } catch (_) {
      demoClock = "trial";
    }
    syncDemoClockUI();
  }

  function setDemoClock(mode) {
    demoClock = mode === "paid" ? "paid" : "trial";
    try {
      localStorage.setItem(BILLING_KEY, demoClock);
    } catch (_) {
      /* ignore */
    }
    syncDemoClockUI();
    updateEstimate();
    syncConfirmPanels();
    syncCreateEnabled();
    renderVaultState();
  }

  function syncDemoClockUI() {
    document.querySelectorAll("[data-billing-mode]").forEach((btn) => {
      btn.classList.toggle("is-on", btn.dataset.billingMode === demoClock);
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        vaults = Array.isArray(parsed.vaults) ? parsed.vaults : [];
        trialStartedAt = parsed.trialStartedAt || null;
        selectedId = parsed.selectedId || vaults[0]?.id || null;
        return;
      }

      // Migrate legacy single-vault key
      const legacy = localStorage.getItem("mv-created-vault");
      if (legacy) {
        const one = JSON.parse(legacy);
        vaults = [one];
        trialStartedAt = one.createdAt || null;
        selectedId = one.id;
        localStorage.removeItem("mv-created-vault");
        persistState();
      }
    } catch (_) {
      vaults = [];
      trialStartedAt = null;
      selectedId = null;
    }
  }

  function persistState() {
    try {
      localStorage.setItem(
        STATE_KEY,
        JSON.stringify({ vaults, trialStartedAt, selectedId })
      );
    } catch (_) {
      /* ignore */
    }
  }

  function saveState() {
    persistState();
    renderVaultState();
  }

  function renderVaultRow(v, onTrial) {
    const ends = trialEndDate();
    const meta = onTrial
      ? `Trial ends ${formatDate(ends)} · $0 billed`
      : "Billed hourly · card on file";
    const badge = onTrial ? "TRIAL" : "PAID";
    const badgeClass = onTrial ? "badge-trial" : "badge-paid";

    return `
      <button class="vault-row" type="button" data-open-vault="${v.id}">
        <div class="vault-row-left">
          <div class="vault-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="3" width="16" height="18" rx="2" stroke="currentColor" stroke-width="1.6"/>
              <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            </svg>
          </div>
          <div>
            <div class="vault-name">${v.name}</div>
            <div class="badge-row">
              <span class="badge ${badgeClass}">${badge}</span>
              <span class="meta-inline">${meta}</span>
            </div>
          </div>
        </div>
        <div class="vault-row-right">
          <span class="version">V1</span>
          <span class="badge badge-ready">READY</span>
          <span class="chevron">›</span>
        </div>
      </button>
    `;
  }

  function daysLeftInTrial() {
    const ends = trialEndDate();
    if (!ends) return null;
    const ms = ends.getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  }

  function updateTrialBanners() {
    const show = Boolean(trialStartedAt) && isTrialActive();
    const ends = trialEndDate();
    const days = daysLeftInTrial();
    const dayLabel =
      days === null
        ? ""
        : days === 0
          ? "ends today"
          : days === 1
            ? "ends tomorrow"
            : `ends in ${days} days`;

    const title = days === 0
      ? "Your trial ends today"
      : days === 1
        ? "Your trial ends tomorrow"
        : "Your trial is ending soon";

    const bodyList = ends
      ? `Trial ${dayLabel} (${formatDateTime(ends)}). Add a credit card to keep your vaults running after it ends.`
      : "Add a credit card to keep your vaults running after the trial ends.";

    const bodyDetail = ends
      ? `Trial ${dayLabel} (${formatDateTime(ends)}). Add a credit card here to continue using this vault after the trial ends.`
      : "Add a credit card here to continue using this vault after the trial ends.";

    [
      ["list-trial-banner", "list-trial-banner-title", "list-trial-banner-body", bodyList],
      ["detail-trial-banner", "detail-trial-banner-title", "detail-trial-banner-body", bodyDetail],
    ].forEach(([bannerId, titleId, bodyId, body]) => {
      const banner = document.getElementById(bannerId);
      banner?.classList.toggle("hidden", !show);
      const t = document.getElementById(titleId);
      const b = document.getElementById(bodyId);
      if (t) t.textContent = title;
      if (b) b.textContent = body;
    });
  }
  function renderVaultState() {
    const empty = document.getElementById("vaults-empty");
    const populated = document.getElementById("vaults-populated");
    const usage = document.getElementById("usage-section");
    const resetWrap = document.getElementById("demo-reset-wrap");
    const has = vaults.length > 0;

    empty?.classList.toggle("hidden", has);
    populated?.classList.toggle("hidden", !has);
    usage?.classList.toggle("hidden", !has);
    resetWrap?.classList.toggle("hidden", !has);

    if (vaultsList) {
      vaultsList.innerHTML = vaults
        .map((v) => renderVaultRow(v, isTrialActive() && v.onTrial))
        .join("");
      vaultsList.querySelectorAll("[data-open-vault]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedId = btn.getAttribute("data-open-vault");
          persistState();
          renderDetail();
          go("detail");
        });
      });
    }

    if (!has) {
      updateTrialBanners();
      return;
    }

    const listLabel = document.getElementById("list-usage-label");
    if (listLabel) {
      listLabel.innerHTML = isTrialActive()
        ? `Estimated value <span class="pill-soft">Trial · not billed</span>`
        : `Total cost <span class="pill-warn">Billed</span>`;
    }
    const aside = document.getElementById("list-usage-aside");
    if (aside) {
      const n = vaults.length;
      aside.textContent = isTrialActive()
        ? `${n} vault${n === 1 ? "" : "s"} · Trial · $0 due`
        : `${n} vault${n === 1 ? "" : "s"} · Card on file`;
    }

    updateTrialBanners();
    renderDetail();
  }

  function renderDetail() {
    const vault = selectedVault();
    if (!vault) return;

    const onTrial = isTrialActive() && vault.onTrial;
    const created = new Date(vault.createdAt);
    const ends = trialEndDate();

    document.getElementById("detail-vault-name").textContent = vault.name;
    document.getElementById("detail-vault-id").textContent = vault.id;
    document.getElementById("detail-vault-url").textContent = vault.url;
    document.getElementById("detail-created").textContent = formatDateTime(created);
    document.getElementById("detail-updated").textContent = formatDateTime(created);
    document.getElementById("detail-desc").textContent = vault.description || "No description";

    const billingBadge = document.getElementById("detail-billing-badge");
    const billingCopy = document.getElementById("detail-trial-ends");
    if (billingBadge && billingCopy) {
      billingBadge.textContent = onTrial ? "TRIAL" : "PAID";
      billingBadge.classList.toggle("badge-trial", onTrial);
      billingBadge.classList.toggle("badge-paid", !onTrial);
      billingCopy.textContent = onTrial && ends
        ? `Trial ends ${formatDateTime(ends)} (org-wide)`
        : "Billed per replica-hour · card on file";
    }

    document.getElementById("detail-model-family").textContent = vault.modelLabel;
    document.getElementById("detail-model-name").textContent = vault.modelApiName;
    document.getElementById("detail-model-created").textContent = formatDateTime(created);
    document.getElementById("detail-model-updated").textContent = formatDateTime(created);
    document.getElementById("detail-min-rep").textContent = String(vault.min);
    document.getElementById("detail-max-rep").textContent = String(vault.max);
    document.getElementById("detail-usage-model").textContent = vault.modelLabel;
    document.getElementById("detail-usage-breakdown").innerHTML =
      `0 hrs&nbsp;&nbsp;$0.00&nbsp;&nbsp;@ ${money(vault.rate)}/hr`;

    const back = document.getElementById("monitor-back");
    if (back) back.textContent = `‹ Back to ${vault.name}`;
  }

  function go(screen) {
    if (!screens.includes(screen)) return;
    if ((screen === "detail" || screen === "monitor") && !selectedVault()) {
      screen = "list";
    }

    document.querySelectorAll(".screen").forEach((el) => {
      el.classList.toggle("hidden", el.dataset.screen !== screen);
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function syncConfirmPanels() {
    const trialPanel = document.getElementById("confirm-trial");
    const paidPanel = document.getElementById("confirm-paid");
    const trial = isTrialActive();
    trialPanel?.classList.toggle("hidden", !trial);
    paidPanel?.classList.toggle("hidden", trial);
  }

  function syncCreateEnabled() {
    const ack = isTrialActive() ? ackTrial : ackPaid;
    if (createBtn) createBtn.disabled = !ack?.checked;
  }

  function setModalStep(step) {
    document.querySelectorAll("[data-modal-step]").forEach((el) => {
      el.classList.toggle("hidden", el.dataset.modalStep !== step);
    });
    const label = document.getElementById("modal-step-label");
    const trial = isTrialActive();
    if (label) {
      label.textContent =
        step === "confirm"
          ? trial
            ? "Step 2 of 2 · Trial"
            : "Step 2 of 2 · Billing"
          : "Step 1 of 2 · Configure";
    }
    document.getElementById("modal-title").textContent =
      step === "confirm"
        ? trial
          ? "Confirm trial"
          : "Confirm billing"
        : "New Vault";
    if (step === "confirm") syncConfirmPanels();
  }

  function openModal() {
    if (!modal) return;
    // Allow multiple vaults — always open create
    setModalStep("configure");
    if (ackTrial) ackTrial.checked = false;
    if (ackPaid) ackPaid.checked = false;
    if (vaultName) vaultName.value = "";
    if (vaultDesc) vaultDesc.value = "";
    syncCreateEnabled();
    updateEstimate();
    updateDescCount();
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    vaultName?.focus();
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  }

  function isValidName(value) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 20;
  }

  function validateName(showError) {
    const value = (vaultName?.value || "").trim();
    const ok = isValidName(value);
    const taken = vaults.some((v) => v.name === value);
    if (nameError) {
      if (showError && taken) {
        nameError.textContent = "That vault name is already in use.";
        nameError.classList.remove("hidden");
      } else {
        nameError.textContent = "Enter a valid name (lowercase letters, numbers, hyphens).";
        nameError.classList.toggle("hidden", !showError || ok);
      }
    }
    vaultName?.classList.toggle("is-invalid", showError && (!ok || taken));
    return ok && !taken;
  }

  function updateDescCount() {
    if (!descCount || !vaultDesc) return;
    descCount.textContent = `${vaultDesc.value.length}/512`;
  }

  function currentConfig() {
    const option = modelName?.selectedOptions?.[0];
    const rate = Number(option?.dataset.rate || 5);
    const size = option?.value === "l" ? "l" : "m";
    const min = Math.max(1, Number(minRep?.value || 1));
    let max = Math.max(1, Number(maxRep?.value || 1));
    if (max < min) max = min;
    const label = option?.textContent?.trim() || "Model";
    const type = modelType?.value || "Rerank";
    const apiName = `${type.toLowerCase()}-v4.0`;
    return {
      name: (vaultName?.value || "").trim(),
      description: (vaultDesc?.value || "").trim(),
      rate,
      size,
      min,
      max,
      label,
      type,
      apiName,
      hourly: rate * min,
      peakHourly: rate * max,
    };
  }

  function updateEstimate() {
    const cfg = currentConfig();
    const monthly = cfg.hourly * 24 * 30;
    const monthStr = `~$${monthly.toLocaleString(undefined, { maximumFractionDigits: 0 })}/mo`;
    const trial = isTrialActive();
    const ends = trialEndDate();

    const estHour = document.getElementById("est-hour");
    if (estHour) {
      estHour.textContent =
        cfg.max === cfg.min
          ? `${money(cfg.hourly)}/hr`
          : `${money(cfg.hourly)}–${money(cfg.peakHourly)}/hr`;
    }

    const peakWrap = document.getElementById("est-peak-wrap");
    if (peakWrap) {
      peakWrap.textContent =
        cfg.max === cfg.min
          ? "floor (no autoscaling)"
          : `floor → peak · ${cfg.min}–${cfg.max} replicas`;
    }

    const floorCopy = document.getElementById("rep-floor-copy");
    if (floorCopy) floorCopy.textContent = `${money(cfg.hourly)}/hr`;

    const maxTip = document.getElementById("max-rep-tip");
    if (maxTip) {
      maxTip.innerHTML =
        cfg.max === cfg.min
          ? `Autoscaling ceiling. With max = min, cost stays flat at <strong>${money(cfg.hourly)}/hr</strong>.`
          : `Autoscaling ceiling. Busy hours can cost up to <strong>${money(cfg.peakHourly)}/hr</strong>.`;
    }

    const estNote = document.getElementById("est-note");
    if (estNote) {
      estNote.textContent = trial
        ? `Trial week · not charged · unlimited vaults until ${ends ? formatDate(ends) : "7 days after first vault"}`
        : `Billed hourly after create · ${monthStr} if left on 24/7`;
    }

    document.querySelectorAll(".summary-hour").forEach((el) => {
      el.textContent = `${money(cfg.hourly)}/hr`;
    });
    document.querySelectorAll(".summary-model").forEach((el) => {
      el.textContent = `${cfg.label} · ${cfg.min}–${cfg.max} replicas`;
    });
    document.querySelectorAll(".summary-name").forEach((el) => {
      el.textContent = cfg.name || "your-vault";
    });

    const windowCopy = document.getElementById("trial-window-copy");
    if (windowCopy) {
      windowCopy.textContent = ends
        ? `Ends ${formatDateTime(ends)}`
        : "Ends 7 days after your first vault";
    }

    const duration = document.getElementById("trial-duration-copy");
    if (duration) {
      duration.textContent = ends
        ? `Org trial ends ${formatDateTime(ends)}. You can keep creating vaults until then.`
        : "Creating this vault starts your org’s 7-day trial. You can add more vaults during that week.";
    }
  }

  function createVault() {
    const trial = isTrialActive();
    const ack = trial ? ackTrial : ackPaid;
    if (!ack?.checked) return;
    const cfg = currentConfig();
    if (!validateName(true)) {
      setModalStep("configure");
      return;
    }

    const createdAt = new Date();
    if (!trialStartedAt && trial) {
      trialStartedAt = createdAt.toISOString();
    }

    const suffix = slugSuffix();
    const vault = {
      name: cfg.name,
      id: `${cfg.name}-${suffix}`,
      url: `https://api.${cfg.name}-${suffix}.cloud.cohere.com/`,
      description: cfg.description,
      modelLabel: cfg.label,
      modelApiName: cfg.apiName,
      size: cfg.size,
      min: cfg.min,
      max: cfg.max,
      rate: cfg.rate,
      onTrial: trial,
      createdAt: createdAt.toISOString(),
    };

    vaults.push(vault);
    selectedId = vault.id;
    saveState();

    setEduCollapsed(true);
    closeModal();
    showToast(
      trial
        ? `Vault “${cfg.name}” created · trial week · ${vaults.length} vault${vaults.length === 1 ? "" : "s"}`
        : `Vault “${cfg.name}” created · billing active`
    );
    go("detail");
  }

  function deleteSelectedVault() {
    const vault = selectedVault();
    if (!vault) return;
    vaults = vaults.filter((v) => v.id !== vault.id);
    selectedId = vaults[0]?.id || null;
    if (vaults.length === 0) {
      // Keep trialStartedAt so trial window remains (unless reset all)
      // User asked trial is org-wide from first vault — don't clear on delete
    }
    saveState();
    closeModal();
    go("list");
    showToast(`Deleted “${vault.name}”`);
  }

  function resetDemo() {
    vaults = [];
    trialStartedAt = null;
    selectedId = null;
    saveState();
    if (ackTrial) ackTrial.checked = false;
    if (ackPaid) ackPaid.checked = false;
    syncCreateEnabled();
    if (vaultName) vaultName.value = "";
    if (vaultDesc) vaultDesc.value = "";
    if (minRep) minRep.value = "1";
    if (maxRep) maxRep.value = "1";
    updateDescCount();
    setEduCollapsed(false);
    updateEstimate();
    closeModal();
    go("list");
    showToast("All vaults cleared — first new vault starts a fresh trial week");
  }

  // Navigation
  document.querySelectorAll("[data-go]").forEach((el) => {
    el.addEventListener("click", (e) => {
      const target = el.getAttribute("data-go");
      if (!target) return;
      if (el.disabled) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      if (target === "create") {
        openModal();
        return;
      }
      closeModal();
      go(target);
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      closeModal();
    });
  });

  document.querySelectorAll("[data-billing-mode]").forEach((btn) => {
    btn.addEventListener("click", () => setDemoClock(btn.dataset.billingMode));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && !modal.classList.contains("hidden")) {
      closeModal();
    }
  });

  function mockAddCard() {
    showToast("Payment method added · vaults will keep running after trial");
    // For the mockup, adding a card doesn't end the trial early —
    // it just confirms continuation. Flip demo clock message lightly.
  }

  document.getElementById("list-add-card-btn")?.addEventListener("click", mockAddCard);
  document.getElementById("detail-add-card-btn")?.addEventListener("click", mockAddCard);

  continueBtn?.addEventListener("click", () => {
    if (!validateName(true)) {
      vaultName?.focus();
      return;
    }
    updateEstimate();
    setModalStep("confirm");
    syncCreateEnabled();
  });

  backBtn?.addEventListener("click", () => setModalStep("configure"));
  createBtn?.addEventListener("click", createVault);
  document.getElementById("reset-demo")?.addEventListener("click", resetDemo);
  document.getElementById("delete-vault-btn")?.addEventListener("click", deleteSelectedVault);

  [modelType, modelName, minRep, maxRep, vaultName, vaultDesc].forEach((el) => {
    el?.addEventListener("input", () => {
      if (el === vaultName) validateName(false);
      if (el === vaultDesc) updateDescCount();
      updateEstimate();
    });
    el?.addEventListener("change", updateEstimate);
  });

  [ackTrial, ackPaid].forEach((el) => {
    el?.addEventListener("change", syncCreateEnabled);
  });

  // Education collapse
  const eduPanel = document.getElementById("edu-panel");
  const eduToggle = document.getElementById("edu-toggle");
  const eduToggleLabel = document.getElementById("edu-toggle-label");

  function setEduCollapsed(collapsed) {
    if (!eduPanel || !eduToggle) return;
    eduPanel.dataset.collapsed = collapsed ? "true" : "false";
    eduToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    if (eduToggleLabel) eduToggleLabel.textContent = collapsed ? "Show details" : "Hide";
    try {
      localStorage.setItem(EDU_KEY, collapsed ? "1" : "0");
    } catch (_) {
      /* ignore */
    }
  }

  let eduCollapsed = false;
  try {
    eduCollapsed = localStorage.getItem(EDU_KEY) === "1";
  } catch (_) {
    eduCollapsed = false;
  }

  loadDemoClock();
  loadState();
  if (vaults.length === 0) eduCollapsed = false;
  setEduCollapsed(eduCollapsed);
  eduToggle?.addEventListener("click", () => {
    setEduCollapsed(eduPanel?.dataset.collapsed !== "true");
  });

  updateEstimate();
  updateDescCount();
  renderVaultState();
  go("list");
})();
