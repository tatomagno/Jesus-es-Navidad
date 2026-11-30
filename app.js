/**
 * Sorteo Papá Noel Invisible - "¡Navidad es Jesús!"
 * Conectado a GitHub Pages + Supabase.
 *
 * Cada sorteo genera su propio enlace independiente (?sorteo=...) que muestra
 * ÚNICAMENTE los participantes de ese sorteo, sin mezclar ni mostrar otros sorteos.
 */

(function () {
  "use strict";

  // =========================================================================
  // CONFIGURACIÓN DE SUPABASE Y GITHUB PAGES
  // =========================================================================
  const DEFAULT_SUPABASE_URL = "https://zadyenitiqjrlzgnqbhq.supabase.co";
  const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_IIbEMp2wh_Gv2EQ_jmDchw_SMqyyI61";
  const DEFAULT_PUBLIC_URL = "https://tatomagno.github.io/Jesus-es-Navidad/";

  const STORAGE_SB_URL = "sorteo_sb_url";
  const STORAGE_SB_KEY = "sorteo_sb_key";
  const SECRET_KEY = "NavidadEsJesus2026";
  const AVATARS = ["🎅", "🤶", "🎄", "⛄", "🦌", "🌟", "🔔", "🎁", "🕯️", "👼"];

  let roomState = {
    roomId: "",
    title: "",
    stage: 1,
    guests: [],
    draw: null,
  };

  let activeGuestIndexForPref = -1;
  let activeDrawItemForUnlock = null;
  let activeEnvelopeItem = null;
  let isDirectSingleEnvelope = false;
  let pollTimer = null;

  // --- Referencias del DOM ---
  const activeDrawSubtitle = document.getElementById("active-draw-subtitle");
  const viewStep1 = document.getElementById("view-step1-names");
  const viewStep2 = document.getElementById("view-step2-preferences");
  const viewStep3 = document.getElementById("view-step3-draw-done");
  const viewEnvelope = document.getElementById("view-envelope");

  // Etapa 1
  const inputDrawTitle = document.getElementById("input-draw-title");
  const inputGuestName = document.getElementById("input-guest-name");
  const btnAddName = document.getElementById("btn-add-name");
  const namesCountBadge = document.getElementById("names-count-badge");
  const emptyNamesHint = document.getElementById("empty-names-hint");
  const namesChipsUl = document.getElementById("names-chips-ul");
  const step1Error = document.getElementById("step1-error");
  const btnStartRoom = document.getElementById("btn-start-room");

  // Etapa 2
  const localFileBox = document.getElementById("local-file-box");
  const publicUrlInput = document.getElementById("public-url-input");
  const btnWaInviteRoom = document.getElementById("btn-wa-invite-room");
  const btnCopyRoomLink = document.getElementById("btn-copy-room-link");
  const progressStatusText = document.getElementById("progress-status-text");
  const progressBarFill = document.getElementById("progress-bar-fill");
  const syncBadge = document.getElementById("sync-badge");
  const guestsPrefGrid = document.getElementById("guests-pref-grid");
  const drawReadyHint = document.getElementById("draw-ready-hint");
  const btnExecuteDraw = document.getElementById("btn-execute-draw");
  const btnBackStep1 = document.getElementById("btn-back-step1");
  const btnCreateAnotherDraw = document.getElementById("btn-create-another-draw");

  // Modal de Preferencias del Invitado
  const prefModal = document.getElementById("pref-modal");
  const prefModalName = document.getElementById("pref-modal-name");
  const prefModalSizes = document.getElementById("pref-modal-sizes");
  const prefModalWishes = document.getElementById("pref-modal-wishes");
  const prefModalPin = document.getElementById("pref-modal-pin");
  const prefModalError = document.getElementById("pref-modal-error");
  const btnPrefCancel = document.getElementById("btn-pref-cancel");
  const btnPrefSave = document.getElementById("btn-pref-save");

  // Modal de Tarjeta Bloqueada (cuando alguien ya completó sus preferencias)
  const lockedPrefModal = document.getElementById("locked-pref-modal");
  const lockedPrefName = document.getElementById("locked-pref-name");
  const lockedPrefName2 = document.getElementById("locked-pref-name-2");
  const lockedPrefPinBox = document.getElementById("locked-pref-pin-box");
  const lockedPrefPinInput = document.getElementById("locked-pref-pin-input");
  const lockedPrefPinError = document.getElementById("locked-pref-pin-error");
  const btnLockedPrefClose = document.getElementById("btn-locked-pref-close");
  const btnLockedPrefUnlock = document.getElementById("btn-locked-pref-unlock");

  // Etapa 3
  const guestsResultGrid = document.getElementById("guests-result-grid");
  const btnWaResultsGroup = document.getElementById("btn-wa-results-group");
  const btnCopyResultsGroup = document.getElementById("btn-copy-results-group");
  const btnToggleIndWhatsapp = document.getElementById("btn-toggle-ind-whatsapp");
  const indWhatsappUl = document.getElementById("ind-whatsapp-ul");
  const btnBackToStep2 = document.getElementById("btn-back-to-step2");
  const btnResetEverything = document.getElementById("btn-reset-everything");

  // Modal Desbloquear Resultado
  const unlockModal = document.getElementById("unlock-modal");
  const unlockModalName = document.getElementById("unlock-modal-name");
  const unlockPinBox = document.getElementById("unlock-pin-box");
  const unlockPinInput = document.getElementById("unlock-pin-input");
  const unlockPinError = document.getElementById("unlock-pin-error");
  const btnUnlockCancel = document.getElementById("btn-unlock-cancel");
  const btnUnlockConfirm = document.getElementById("btn-unlock-confirm");

  // Vista 4: Sobre Secreto
  const envGiverName = document.getElementById("env-giver-name");
  const envClosedBox = document.getElementById("env-closed-box");
  const envOpenedBox = document.getElementById("env-opened-box");
  const btnOpenEnvelope = document.getElementById("btn-open-envelope");
  const envReceiverName = document.getElementById("env-receiver-name");
  const envPrefOwner = document.getElementById("env-pref-owner");
  const envReceiverSizes = document.getElementById("env-receiver-sizes");
  const envReceiverWishes = document.getElementById("env-receiver-wishes");
  const btnDownloadCard = document.getElementById("btn-download-card");
  const btnCloseEnvelope = document.getElementById("btn-close-envelope");
  const envBackWrap = document.getElementById("env-back-wrap");
  const btnEnvBack = document.getElementById("btn-env-back");

  const toastEl = document.getElementById("toast");

  // =========================================================================
  // 1. UTILIDADES DE IDENTIFICADOR DE SORTEO
  // =========================================================================
  function slugifyDrawId(name) {
    return (name || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function formatPrettyTitleFromId(roomId) {
    if (!roomId) return "Sorteo de Navidad";
    return roomId
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  function updateSubtitleDisplay() {
    if (!activeDrawSubtitle) return;
    if (roomState.title) {
      activeDrawSubtitle.textContent = `🎄 Sorteo: ${roomState.title}`;
    } else if (roomState.roomId) {
      activeDrawSubtitle.textContent = `🎄 Sorteo: ${formatPrettyTitleFromId(roomState.roomId)}`;
    } else {
      activeDrawSubtitle.textContent = "Sorteo sorpresa de regalos navideños";
    }
  }

  // =========================================================================
  // 2. CLIENTE REST DE SUPABASE
  // =========================================================================
  function getSupabaseConfig() {
    const url = (
      DEFAULT_SUPABASE_URL ||
      localStorage.getItem(STORAGE_SB_URL) ||
      ""
    )
      .trim()
      .replace(/\/+$/, "");
    const key = (
      DEFAULT_SUPABASE_ANON_KEY ||
      localStorage.getItem(STORAGE_SB_KEY) ||
      ""
    ).trim();
    return { url, key, enabled: Boolean(url && key) };
  }

  function sbHeaders(key, extra = {}) {
    return {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  async function sbFetchGuests(salaId) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return null;

    const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
      salaId
    )}&select=*&order=nombre.asc`;
    const res = await fetch(endpoint, {
      method: "GET",
      headers: sbHeaders(key),
    });
    if (!res.ok) throw new Error(`Supabase GET error ${res.status}`);
    return await res.json();
  }

  async function sbUpsertGuestsNames(salaId, guestsArray) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    const rows = guestsArray.map((g) => ({
      sala_id: salaId,
      nombre: g.name,
      talles: g.sizes || "",
      preferencias: g.wishes || "",
      clave: g.pin || "",
      completado: Boolean(g.done),
      asignado_a: "",
    }));

    const endpoint = `${url}/rest/v1/participantes_sorteo?on_conflict=sala_id,nombre`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: sbHeaders(key, {
        Prefer: "resolution=merge-duplicates,return=representation",
      }),
      body: JSON.stringify(rows),
    });
    return res.ok;
  }

  async function sbUpdateGuestPreference(salaId, guest) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
      salaId
    )}&nombre=eq.${encodeURIComponent(guest.name)}`;
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: sbHeaders(key),
      body: JSON.stringify({
        talles: guest.sizes,
        preferencias: guest.wishes,
        clave: guest.pin,
        completado: true,
      }),
    });
    return res.ok;
  }

  async function sbSaveDrawAssignments(salaId, pairsArray) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    for (const pair of pairsArray) {
      // Solo actualiza si asignado_a está vacío ("") para que JAMÁS se pueda sobrescribir un sorteo ya hecho
      const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
        salaId
      )}&nombre=eq.${encodeURIComponent(pair.g)}&asignado_a=eq.`;
      await fetch(endpoint, {
        method: "PATCH",
        headers: sbHeaders(key),
        body: JSON.stringify({ asignado_a: pair.r }),
      });
    }
    return true;
  }

  async function sbDeleteGuest(salaId, guestName) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
      salaId
    )}&nombre=eq.${encodeURIComponent(guestName)}`;
    const res = await fetch(endpoint, {
      method: "DELETE",
      headers: sbHeaders(key),
    });
    return res.ok;
  }

  async function sbClearAssignments(salaId) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
      salaId
    )}`;
    const res = await fetch(endpoint, {
      method: "PATCH",
      headers: sbHeaders(key),
      body: JSON.stringify({ asignado_a: "" }),
    });
    return res.ok;
  }

  async function sbDeleteRoom(salaId) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled || !salaId) return false;

    const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
      salaId
    )}`;
    const res = await fetch(endpoint, {
      method: "DELETE",
      headers: sbHeaders(key),
    });
    return res.ok;
  }

  async function syncFromSupabase() {
    const { enabled } = getSupabaseConfig();
    if (!enabled || !roomState.roomId) return false;

    try {
      const rows = await sbFetchGuests(roomState.roomId);
      if (!rows || rows.length === 0) return false;

      if (syncBadge) {
        syncBadge.textContent = "🟢 Sincronizado";
      }

      roomState.guests = rows.map((r) => ({
        name: r.nombre,
        sizes: r.talles || "",
        wishes: r.preferencias || "",
        pin: r.clave || "",
        done: Boolean(r.completado),
        assignedTo: r.asignado_a || "",
      }));

      const allAssigned = rows.every((r) => Boolean(r.asignado_a));
      if (allAssigned && rows.length >= 3) {
        const byName = {};
        rows.forEach((r) => {
          byName[r.nombre] = r;
        });

        roomState.draw = rows.map((r) => {
          const target = byName[r.asignado_a] || {};
          return {
            g: r.nombre,
            r: r.asignado_a,
            rs: target.talles || "No especificó talles",
            rw: target.preferencias || "¡Sorpresa libre!",
            pin: r.clave || "",
          };
        });
        roomState.stage = 3;
      } else {
        roomState.draw = null;
        if (roomState.stage === 1) roomState.stage = 2;
      }

      saveLocalRoom();
      return true;
    } catch (e) {
      console.warn("Error leyendo de Supabase:", e);
      return false;
    }
  }

  function startSupabasePolling() {
    clearInterval(pollTimer);
    const { enabled } = getSupabaseConfig();
    if (!enabled) return;

    pollTimer = setInterval(async () => {
      if (!roomState.roomId || roomState.stage === 1 || !viewEnvelope.classList.contains("hidden")) {
        return;
      }
      const prevStage = roomState.stage;
      const prevCompleted = roomState.guests.filter((g) => g.done).length;
      const ok = await syncFromSupabase();
      if (!ok) return;

      const newCompleted = roomState.guests.filter((g) => g.done).length;
      if (roomState.stage === 3 && prevStage !== 3) {
        renderStep3Results();
        showOnlyView(viewStep3);
        launchConfetti();
      } else if (roomState.stage === 2 && newCompleted !== prevCompleted) {
        renderStep2Preferences();
      }
    }, 3500);
  }

  // =========================================================================
  // 3. CODIFICACIÓN Y UTILIDADES
  // =========================================================================
  function cleanText(str) {
    return (str || "").trim().replace(/\s+/g, " ");
  }

  function showOnlyView(view) {
    [viewStep1, viewStep2, viewStep3, viewEnvelope].forEach((v) =>
      v.classList.add("hidden")
    );
    view.classList.remove("hidden");
    updateSubtitleDisplay();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function saveLocalRoom() {
    if (!roomState.roomId) return;
    try {
      localStorage.setItem(`room_v6_${roomState.roomId}`, JSON.stringify(roomState));
    } catch (_) {}
  }

  function buildWhatsAppHref(text) {
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  }

  // =========================================================================
  // 4. ETAPA 1: CREAR UN SORTEO INDEPENDIENTE
  // =========================================================================
  function showStep1Error(msg) {
    if (!msg) {
      step1Error.classList.add("hidden");
      step1Error.textContent = "";
      return;
    }
    step1Error.textContent = msg;
    step1Error.classList.remove("hidden");
  }

  function renderNamesChips() {
    namesChipsUl.innerHTML = "";
    const count = roomState.guests.length;
    namesCountBadge.textContent = `${count} ${count === 1 ? "anotado" : "anotados"}`;

    if (count === 0) {
      emptyNamesHint.classList.remove("hidden");
      return;
    }
    emptyNamesHint.classList.add("hidden");

    roomState.guests.forEach((g, idx) => {
      const li = document.createElement("li");
      li.className = "chip-item";

      const span = document.createElement("span");
      span.textContent = `${AVATARS[idx % AVATARS.length]} ${g.name}`;

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "chip-remove";
      btnDel.title = `Quitar a ${g.name}`;
      btnDel.textContent = "✕";
      btnDel.addEventListener("click", async () => {
        const removed = roomState.guests.splice(idx, 1)[0];
        saveLocalRoom();
        renderNamesChips();
        if (removed && removed.name && roomState.roomId) {
          await sbDeleteGuest(roomState.roomId, removed.name);
        }
      });

      li.appendChild(span);
      li.appendChild(btnDel);
      namesChipsUl.appendChild(li);
    });
  }

  function addGuestNameOnly() {
    const name = cleanText(inputGuestName.value);
    if (!name) return false;

    const exists = roomState.guests.some(
      (g) => g.name.toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      showStep1Error(`"${name}" ya está en la lista de este sorteo.`);
      return false;
    }

    showStep1Error("");
    roomState.guests.push({
      name,
      sizes: "",
      wishes: "",
      pin: "",
      done: false,
    });

    inputGuestName.value = "";
    renderNamesChips();
    inputGuestName.focus();
    return true;
  }

  btnAddName.addEventListener("click", addGuestNameOnly);
  inputGuestName.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addGuestNameOnly();
    }
  });

  btnStartRoom.addEventListener("click", async () => {
    if (cleanText(inputGuestName.value)) {
      if (!addGuestNameOnly()) return;
    }

    const rawTitle = cleanText(inputDrawTitle ? inputDrawTitle.value : "");
    if (!rawTitle && !roomState.roomId) {
      showStep1Error("Ponele un nombre a este sorteo arriba (ej: Grandes o Jóvenes) para generar su enlace exclusivo.");
      if (inputDrawTitle) inputDrawTitle.focus();
      return;
    }

    if (roomState.guests.length < 3) {
      showStep1Error("Cargá al menos 3 invitados para poder armar el sorteo.");
      return;
    }

    showStep1Error("");
    if (rawTitle) {
      roomState.title = rawTitle;
      roomState.roomId = slugifyDrawId(rawTitle);
    }
    if (!roomState.roomId) {
      roomState.roomId = "sorteo-" + Date.now().toString(36);
    }

    roomState.stage = 2;
    saveLocalRoom();

    // Actualizar la URL del navegador con el enlace exclusivo de este sorteo
    window.history.replaceState({}, "", `?sorteo=${encodeURIComponent(roomState.roomId)}`);

    const { enabled } = getSupabaseConfig();
    if (enabled) {
      await sbUpsertGuestsNames(roomState.roomId, roomState.guests);
      startSupabasePolling();
    }

    renderStep2Preferences();
    showOnlyView(viewStep2);
  });

  // =========================================================================
  // 5. ETAPA 2: CADA INVITADO TOCA SU NOMBRE Y CARGA PREFERENCIAS
  // =========================================================================
  function getBaseUrl() {
    if (publicUrlInput && publicUrlInput.value.trim()) {
      const custom = publicUrlInput.value.trim().replace(/\/+$/, "") + "/";
      try {
        localStorage.setItem("sorteo_public_url", custom);
      } catch (_) {}
      return custom;
    }
    if (window.location.protocol === "file:" && DEFAULT_PUBLIC_URL) {
      return DEFAULT_PUBLIC_URL;
    }
    return window.location.href.split("?")[0].split("#")[0];
  }

  function getExclusiveDrawUrl() {
    const base = getBaseUrl();
    return `${base}?sorteo=${encodeURIComponent(roomState.roomId)}`;
  }

  function getDrawTitleText() {
    return roomState.title || formatPrettyTitleFromId(roomState.roomId);
  }

  function renderStep2Preferences() {
    if (localFileBox) {
      if (window.location.protocol === "file:" && !DEFAULT_PUBLIC_URL) {
        localFileBox.classList.remove("hidden");
      } else {
        localFileBox.classList.add("hidden");
      }
    }

    const total = roomState.guests.length;
    const completed = roomState.guests.filter((g) => g.done).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    progressStatusText.textContent = `${completed} de ${total} invitados completaron sus preferencias`;
    progressBarFill.style.width = `${pct}%`;

    if (completed === total && total >= 3) {
      drawReadyHint.innerHTML =
        "🎉 <strong>¡Ya completaron todos sus preferencias!</strong> Ya podés tocar el botón para hacer el sorteo:";
    } else {
      drawReadyHint.textContent =
        "A medida que cada uno toca su nombre y guarda lo que quiere, se pone en verde ✅. Cuando estén todos, tocá para sortear:";
    }

    const drawUrl = getExclusiveDrawUrl();
    const titleStr = getDrawTitleText();
    const waInviteText =
      `*¡Navidad es Jesús! - Papá Noel Invisible (${titleStr})*\n\n` +
      `¡Hola! Entrá a este enlace, *tocá tu nombre* y anotá tus talles y qué te gustaría que te regalen.\n` +
      `Cuando todos terminemos de anotar nuestras preferencias, se hace el sorteo:\n\n` +
      `${drawUrl}`;

    btnWaInviteRoom.href = buildWhatsAppHref(waInviteText);
    btnCopyRoomLink.onclick = () => {
      navigator.clipboard.writeText(drawUrl);
      showToast("✅ ¡Enlace exclusivo de este sorteo copiado!");
    };

    guestsPrefGrid.innerHTML = "";
    roomState.guests.forEach((g, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `guest-pref-card ${g.done ? "completed" : ""}`;

      const avatar = document.createElement("span");
      avatar.className = "guest-pref-avatar";
      avatar.textContent = AVATARS[idx % AVATARS.length];

      const name = document.createElement("span");
      name.className = "guest-pref-name";
      name.textContent = g.name;

      const badge = document.createElement("span");
      badge.className = "guest-pref-badge";
      badge.textContent = g.done ? "🔒 ✅ ¡Ya completó!" : "✍️ Tocá para completar";

      btn.appendChild(avatar);
      btn.appendChild(name);
      btn.appendChild(badge);

      btn.addEventListener("click", () => handleGuestCardClickStep2(idx));
      guestsPrefGrid.appendChild(btn);
    });
  }

  function handleGuestCardClickStep2(idx) {
    const g = roomState.guests[idx];
    if (!g) return;

    // Si esta persona YA completó sus preferencias, NUNCA mostramos sus datos a simple vista
    if (g.done) {
      activeGuestIndexForPref = idx;
      lockedPrefName.textContent = g.name;
      if (lockedPrefName2) lockedPrefName2.textContent = g.name;
      lockedPrefPinError.classList.add("hidden");
      lockedPrefPinInput.value = "";

      if (g.pin) {
        lockedPrefPinBox.classList.remove("hidden");
        btnLockedPrefUnlock.classList.remove("hidden");
        setTimeout(() => lockedPrefPinInput.focus(), 80);
      } else {
        // Si había completado antes sin poner clave, queda cerrada del todo para que nadie espíe ni modifique
        lockedPrefPinBox.classList.add("hidden");
        btnLockedPrefUnlock.classList.add("hidden");
      }

      lockedPrefModal.classList.remove("hidden");
      return;
    }

    // Si todavía NO completó (g.done === false), abrimos el formulario limpio para que cargue lo suyo
    openGuestPreferenceModal(idx, false);
  }

  function openGuestPreferenceModal(idx, isUnlockedOwner) {
    const g = roomState.guests[idx];
    if (!g) return;
    activeGuestIndexForPref = idx;

    prefModalName.textContent = g.name;
    prefModalSizes.value = isUnlockedOwner ? g.sizes || "" : "";
    prefModalWishes.value = isUnlockedOwner ? g.wishes || "" : "";
    prefModalPin.value = isUnlockedOwner ? g.pin || "" : "";
    prefModalError.classList.add("hidden");

    prefModal.classList.remove("hidden");
    setTimeout(() => prefModalSizes.focus(), 80);
  }

  if (btnLockedPrefClose) {
    btnLockedPrefClose.addEventListener("click", () => {
      lockedPrefModal.classList.add("hidden");
      activeGuestIndexForPref = -1;
    });
  }

  function tryUnlockOwnPreferences() {
    if (activeGuestIndexForPref < 0) return;
    const g = roomState.guests[activeGuestIndexForPref];
    if (!g || !g.pin) return;

    const typed = cleanText(lockedPrefPinInput.value);
    if (!typed || typed.toLowerCase() !== g.pin.toLowerCase()) {
      lockedPrefPinError.classList.remove("hidden");
      return;
    }

    const idx = activeGuestIndexForPref;
    lockedPrefModal.classList.add("hidden");
    openGuestPreferenceModal(idx, true);
  }

  if (btnLockedPrefUnlock) {
    btnLockedPrefUnlock.addEventListener("click", tryUnlockOwnPreferences);
  }
  if (lockedPrefPinInput) {
    lockedPrefPinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tryUnlockOwnPreferences();
      }
    });
  }

  btnPrefCancel.addEventListener("click", () => {
    prefModal.classList.add("hidden");
    activeGuestIndexForPref = -1;
  });

  btnPrefSave.addEventListener("click", async () => {
    if (activeGuestIndexForPref < 0) return;
    const g = roomState.guests[activeGuestIndexForPref];
    if (!g) return;

    const sizes = cleanText(prefModalSizes.value);
    const wishes = cleanText(prefModalWishes.value);
    const pin = cleanText(prefModalPin.value);

    if (!sizes && !wishes) {
      prefModalError.textContent =
        "Escribí al menos qué te gustaría que te regalen o tus talles para ayudar a tu Papá Noel Invisible.";
      prefModalError.classList.remove("hidden");
      return;
    }

    if (!pin) {
      prefModalError.textContent =
        "🔐 Por favor inventá una clave corta (ej: 4 números) para cerrar tu tarjeta con candado y que nadie más pueda ver ni modificar lo que pusiste.";
      prefModalError.classList.remove("hidden");
      prefModalPin.focus();
      return;
    }

    g.sizes = sizes || "No especificó talles";
    g.wishes = wishes || "¡Sorpresa libre!";
    g.pin = pin;
    g.done = true;

    prefModal.classList.add("hidden");
    activeGuestIndexForPref = -1;

    saveLocalRoom();
    renderStep2Preferences();

    const { enabled } = getSupabaseConfig();
    if (enabled) {
      await sbUpdateGuestPreference(roomState.roomId, g);
      await syncFromSupabase();
    }

    showToast(`🔒 ¡Preferencias de ${g.name} guardadas y cerradas con candado!`);

    // Si con esta persona ya completaron TODOS los invitados, hacemos el sorteo automáticamente UNA SOLA VEZ
    const allDoneNow =
      roomState.guests.length >= 3 && roomState.guests.every((item) => item.done);
    if (allDoneNow) {
      await executeDrawOnce();
    }
  });

  if (publicUrlInput) {
    publicUrlInput.addEventListener("input", () => {
      renderStep2Preferences();
    });
  }

  btnBackStep1.addEventListener("click", () => {
    if (inputDrawTitle) {
      inputDrawTitle.value = roomState.title || formatPrettyTitleFromId(roomState.roomId);
    }
    roomState.stage = 1;
    saveLocalRoom();
    renderNamesChips();
    showOnlyView(viewStep1);
  });

  if (btnCreateAnotherDraw) {
    btnCreateAnotherDraw.addEventListener("click", () => {
      roomState = {
        roomId: "",
        title: "",
        stage: 1,
        guests: [],
        draw: null,
      };
      if (inputDrawTitle) inputDrawTitle.value = "";
      window.history.pushState({}, "", window.location.pathname);
      renderNamesChips();
      showOnlyView(viewStep1);
      if (inputDrawTitle) inputDrawTitle.focus();
    });
  }

  // =========================================================================
  // 6. HACER EL SORTEO (UNA SOLA VEZ Y BLOQUEAR DEFINITIVAMENTE)
  // =========================================================================
  function cryptoRandomInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  let isDrawingInProgress = false;

  async function executeDrawOnce() {
    if (isDrawingInProgress) return;
    isDrawingInProgress = true;

    try {
      const { enabled } = getSupabaseConfig();
      if (enabled) {
        await syncFromSupabase();
      }

      // 1. SI EL SORTEO YA ESTÁ HECHO EN SUPABASE, JAMÁS VOLVER A SORTEAR:
      // Mostrar directamente el sorteo bloqueado en la base de datos.
      if (roomState.stage === 3 && Array.isArray(roomState.draw) && roomState.draw.length > 0) {
        renderStep3Results();
        showOnlyView(viewStep3);
        return;
      }

      if (roomState.guests.length < 3) return;

      // 2. Verificar que TODOS hayan completado sus preferencias antes de permitir sortear
      const missingGuests = roomState.guests.filter((g) => !g.done).map((g) => g.name);
      if (missingGuests.length > 0) {
        const errEl = document.getElementById("step2-error");
        if (errEl) {
          errEl.textContent = `⏳ Todavía no se puede sortear. Falta que completen sus preferencias: ${missingGuests.join(", ")}.`;
          errEl.classList.remove("hidden");
        }
        return;
      }

      const errEl = document.getElementById("step2-error");
      if (errEl) errEl.classList.add("hidden");

      // 3. Armar un único ciclo cerrado (shuffled[i] -> shuffled[(i + 1) % n])
      // Nadie se saca a sí mismo, nadie se repite, nadie queda afuera.
      const shuffled = [...roomState.guests];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = cryptoRandomInt(i + 1);
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }

      const pairs = shuffled.map((giver, idx) => {
        const receiver = shuffled[(idx + 1) % shuffled.length];
        return {
          g: giver.name,
          r: receiver.name,
          rs: receiver.sizes || "No especificó talles",
          rw: receiver.wishes || "¡Sorpresa libre!",
          pin: giver.pin || "",
        };
      });

      pairs.sort((a, b) => a.g.localeCompare(b.g, "es", { sensitivity: "base" }));

      if (enabled) {
        // Guarda en Supabase SOLO si asignado_a está vacío (inmutable)
        await sbSaveDrawAssignments(roomState.roomId, pairs);
        // Re-sincroniza desde Supabase para tomar la versión definitiva guardada en la base
        await syncFromSupabase();
      } else {
        roomState.draw = pairs;
        roomState.stage = 3;
        saveLocalRoom();
      }

      renderStep3Results();
      launchConfetti();
      showOnlyView(viewStep3);
    } finally {
      isDrawingInProgress = false;
    }
  }

  btnExecuteDraw.addEventListener("click", executeDrawOnce);

  // =========================================================================
  // 7. ETAPA 3: SORTEO REALIZADO -> ABRIR SOBRE CON PREFERENCIAS
  // =========================================================================
  function renderStep3Results() {
    if (!Array.isArray(roomState.draw)) return;
    guestsResultGrid.innerHTML = "";
    indWhatsappUl.innerHTML = "";

    const titleStr = getDrawTitleText();
    const fullGroupResultsUrl = getExclusiveDrawUrl();

    roomState.draw.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "participant-card-btn";

      const emoji = document.createElement("span");
      emoji.className = "avatar-emoji";
      emoji.textContent = AVATARS[idx % AVATARS.length];

      const name = document.createElement("span");
      name.textContent = item.g;

      const pill = document.createElement("span");
      pill.className = "open-pill";
      pill.textContent = item.pin ? "🔒 Abrir con mi clave" : "🎁 Abrir mi sobre";

      btn.appendChild(emoji);
      btn.appendChild(name);
      btn.appendChild(pill);

      btn.addEventListener("click", () => promptUnlockResult(item));
      guestsResultGrid.appendChild(btn);

      // Fila de WhatsApp individual
      const li = document.createElement("li");
      li.className = "result-send-item";

      const spanName = document.createElement("span");
      spanName.className = "result-person-name";
      spanName.textContent = item.g;

      const waSingleText =
        `*¡Navidad es Jesús! - Papá Noel Invisible (${titleStr})*\n\n` +
        `¡Hola *${item.g}*! Ya se hizo el sorteo. Entrá a este enlace, tocá tu nombre y descubrí quién te tocó junto con sus talles y lo que pidió de regalo:\n\n` +
        `${fullGroupResultsUrl}`;

      const aWa = document.createElement("a");
      aWa.href = buildWhatsAppHref(waSingleText);
      aWa.target = "_blank";
      aWa.rel = "noopener";
      aWa.className = "btn btn-whatsapp btn-sm";
      aWa.textContent = "📲 Mandar su sobre";

      li.appendChild(spanName);
      li.appendChild(aWa);
      indWhatsappUl.appendChild(li);
    });

    const groupWaMsg =
      `*¡Navidad es Jesús! - ¡Ya está el Sorteo (${titleStr})!*\n\n` +
      `Ya están cargadas las preferencias de todos y se realizó el sorteo.\n` +
      `Entrá al enlace, tocá *tu nombre* y descubrí quién te tocó junto con sus talles y lo que le gustaría recibir:\n\n` +
      `${fullGroupResultsUrl}`;

    btnWaResultsGroup.href = buildWhatsAppHref(groupWaMsg);
    btnCopyResultsGroup.onclick = () => {
      navigator.clipboard.writeText(fullGroupResultsUrl);
      showToast("✅ ¡Enlace de resultados copiado!");
    };
  }

  btnToggleIndWhatsapp.addEventListener("click", () => {
    indWhatsappUl.classList.toggle("hidden");
  });

  function promptUnlockResult(item) {
    activeDrawItemForUnlock = item;
    unlockModalName.textContent = item.g;
    unlockPinError.classList.add("hidden");
    unlockPinInput.value = "";

    if (item.pin) {
      unlockPinBox.classList.remove("hidden");
      setTimeout(() => unlockPinInput.focus(), 80);
    } else {
      unlockPinBox.classList.add("hidden");
    }

    unlockModal.classList.remove("hidden");
  }

  btnUnlockCancel.addEventListener("click", () => {
    unlockModal.classList.add("hidden");
    activeDrawItemForUnlock = null;
  });

  function confirmUnlockResult() {
    if (!activeDrawItemForUnlock) return;
    if (activeDrawItemForUnlock.pin) {
      const typed = cleanText(unlockPinInput.value);
      if (typed.toLowerCase() !== activeDrawItemForUnlock.pin.toLowerCase()) {
        unlockPinError.classList.remove("hidden");
        return;
      }
    }

    const item = activeDrawItemForUnlock;
    unlockModal.classList.add("hidden");
    activeDrawItemForUnlock = null;
    openSecretEnvelope(item);
  }

  btnUnlockConfirm.addEventListener("click", confirmUnlockResult);
  unlockPinInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmUnlockResult();
    }
  });

  function openSecretEnvelope(item) {
    activeEnvelopeItem = item;
    envGiverName.textContent = item.g;
    envReceiverName.textContent = item.r;
    envPrefOwner.textContent = item.r;
    envReceiverSizes.textContent = item.rs || "No especificó talles";
    envReceiverWishes.textContent = item.rw || "¡Sorpresa libre!";

    envClosedBox.classList.remove("hidden");
    envOpenedBox.classList.add("hidden");

    if (isDirectSingleEnvelope) {
      envBackWrap.classList.add("hidden");
    } else {
      envBackWrap.classList.remove("hidden");
    }

    showOnlyView(viewEnvelope);
  }

  btnOpenEnvelope.addEventListener("click", () => {
    envClosedBox.classList.add("hidden");
    envOpenedBox.classList.remove("hidden");
    launchConfetti();
  });

  btnCloseEnvelope.addEventListener("click", () => {
    envOpenedBox.classList.add("hidden");
    envClosedBox.classList.remove("hidden");
  });

  btnEnvBack.addEventListener("click", () => {
    showOnlyView(viewStep3);
  });

  if (btnBackToStep2) {
    btnBackToStep2.addEventListener("click", async () => {
      const { enabled } = getSupabaseConfig();
      if (enabled && roomState.roomId) {
        await sbClearAssignments(roomState.roomId);
      }
      roomState.draw = null;
      roomState.stage = 2;
      saveLocalRoom();
      renderStep2Preferences();
      showOnlyView(viewStep2);
    });
  }

  if (btnResetEverything) {
    btnResetEverything.addEventListener("click", async () => {
      roomState = {
        roomId: "",
        title: "",
        stage: 1,
        guests: [],
        draw: null,
      };
      if (inputDrawTitle) inputDrawTitle.value = "";
      window.history.pushState({}, "", window.location.pathname);
      renderNamesChips();
      showOnlyView(viewStep1);
      showToast("🔄 Listo para armar otro sorteo nuevo");
    });
  }

  // =========================================================================
  // 8. DESCARGAR TARJETA RECORDATORIO CON TALLES Y PREFERENCIAS
  // =========================================================================
  btnDownloadCard.addEventListener("click", () => {
    if (!activeEnvelopeItem) return;
    const { g, r, rs, rw } = activeEnvelopeItem;
    const titleStr = getDrawTitleText();
    const heroImg = document.getElementById("hero-img");

    const buildAndDownload = (includePhoto) => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 1140;
      const ctx = canvas.getContext("2d");

      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, "#0b0f29");
      grad.addColorStop(0.5, "#191c4d");
      grad.addColorStop(1, "#090c22");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 8;
      ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

      if (includePhoto && heroImg && heroImg.complete && heroImg.naturalWidth > 0) {
        const targetH = 420;
        const aspect = heroImg.naturalWidth / heroImg.naturalHeight;
        const targetW = targetH * aspect;
        const x = (canvas.width - targetW) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, 55, targetW, targetH, 24);
        ctx.clip();
        ctx.drawImage(heroImg, x, 55, targetW, targetH);
        ctx.restore();
      } else {
        ctx.textAlign = "center";
        ctx.font = "120px sans-serif";
        ctx.fillText("🎄🎅🎁", canvas.width / 2, 300);
      }

      ctx.textAlign = "center";
      ctx.fillStyle = "#fde68a";
      ctx.font = "bold 32px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`¡Navidad es Jesús! (${titleStr})`, canvas.width / 2, 535);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "26px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`Hola ${g}, te tocó hacerle un regalo a:`, canvas.width / 2, 595);

      ctx.fillStyle = "#991b1b";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(85, 625, 630, 130, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 52px Georgia, serif";
      ctx.fillText(`🎁 ${r} 🎁`, canvas.width / 2, 708);

      ctx.fillStyle = "rgba(15, 23, 66, 0.9)";
      ctx.strokeStyle = "rgba(253, 230, 138, 0.6)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(85, 785, 630, 210, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 24px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText(`📋 Lo que pidió ${r}:`, canvas.width / 2, 835);

      ctx.fillStyle = "#ffffff";
      ctx.font = "23px 'Plus Jakarta Sans', sans-serif";
      const sizesLine = `👕 Talles: ${rs || "No especificó"}`;
      const wishesLine = `🎁 Le gustaría: ${rw || "¡Sorpresa libre!"}`;
      ctx.fillText(
        sizesLine.length > 52 ? sizesLine.slice(0, 50) + "..." : sizesLine,
        canvas.width / 2,
        890
      );
      ctx.fillText(
        wishesLine.length > 52 ? wishesLine.slice(0, 50) + "..." : wishesLine,
        canvas.width / 2,
        940
      );

      ctx.fillStyle = "#94a3b8";
      ctx.font = "20px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("🤫 ¡Guardá el secreto hasta Navidad!", canvas.width / 2, 1055);

      const link = document.createElement("a");
      link.download = `Papa-Noel-${g}.png`;
      try {
        link.href = canvas.toDataURL("image/png");
        link.click();
        showToast("📥 ¡Tarjeta guardada en tu celular!");
      } catch (_) {
        if (includePhoto) buildAndDownload(false);
      }
    };

    buildAndDownload(true);
  });

  // =========================================================================
  // 9. NIEVE Y CONFETI
  // =========================================================================
  function initSnowAnimation() {
    const canvas = document.getElementById("snow-canvas");
    const ctx = canvas.getContext("2d");
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener("resize", () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    const flakes = Array.from({ length: 50 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 2.5 + 1,
      d: Math.random() * 0.7 + 0.3,
      gold: Math.random() < 0.25,
    }));

    function drawSnow() {
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.gold
          ? "rgba(253, 230, 138, 0.75)"
          : "rgba(255, 255, 255, 0.65)";
        ctx.fill();

        f.y += f.d;
        f.x += Math.sin(f.y * 0.015) * 0.35;
        if (f.y > height) {
          f.y = -5;
          f.x = Math.random() * width;
        }
      }
      requestAnimationFrame(drawSnow);
    }
    drawSnow();
  }

  function launchConfetti() {
    const canvas = document.getElementById("confetti-canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ["#fbbf24", "#fde68a", "#ef4444", "#22c55e", "#ffffff"];
    const pieces = Array.from({ length: 85 }, () => ({
      x: canvas.width / 2 + (Math.random() - 0.5) * 80,
      y: canvas.height * 0.45,
      vx: (Math.random() - 0.5) * 14,
      vy: Math.random() * -14 - 4,
      size: Math.random() * 8 + 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 0.2,
    }));

    let frame = 0;
    function step() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.rot += p.vrot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      });
      frame++;
      if (frame < 110) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    step();
  }

  // =========================================================================
  // 10. INICIO DE LA APP
  // =========================================================================
  async function initApp() {
    initSnowAnimation();

    const params = new URLSearchParams(window.location.search);
    const paramSorteo = params.get("sorteo") || params.get("grupo");

    if (paramSorteo) {
      const cleanId = slugifyDrawId(paramSorteo);
      roomState.roomId = cleanId;
      roomState.title = formatPrettyTitleFromId(cleanId);

      const loaded = await syncFromSupabase();
      startSupabasePolling();

      if (loaded) {
        if (roomState.stage === 3 && roomState.draw) {
          renderStep3Results();
          showOnlyView(viewStep3);
        } else {
          roomState.stage = 2;
          renderStep2Preferences();
          showOnlyView(viewStep2);
        }
        return;
      }
    }

    // Si entra sin ?sorteo=... (modo organizador para crear un nuevo sorteo)
    renderNamesChips();
    showOnlyView(viewStep1);
  }

  initApp();
})();
