/**
 * Sorteo Papá Noel Invisible - "¡Navidad es Jesús!"
 * Conectado a GitHub Pages + Supabase con soporte para múltiples grupos (Grandes, Jóvenes, etc.)
 *
 * Flujo por cada grupo:
 * 1. El organizador elige la pestaña del grupo (ej: "🎄 Grandes" o "🌟 Jóvenes") y carga SOLO los nombres.
 * 2. Cada invitado entra al link de su grupo, toca su nombre y completa sus talles, preferencias de regalo y su clave.
 * 3. Cuando todos los de ese grupo completaron sus preferencias, se hace el sorteo de ese grupo en Supabase
 *    y a cada uno le aparece quién le tocó junto con los talles y preferencias que esa persona pidió.
 */

(function () {
  "use strict";

  // =========================================================================
  // CONFIGURACIÓN DE SUPABASE Y GITHUB PAGES
  // =========================================================================
  const DEFAULT_SUPABASE_URL = "https://zadyenitiqjrlzgnqbhq.supabase.co";
  const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_IIbEMp2wh_Gv2EQ_jmDchw_SMqyyI61";
  const DEFAULT_PUBLIC_URL = "https://tatomagno.github.io/Jesus-es-Navidad/";

  // Grupos predeterminados (y se pueden crear más con el botón "+ Nuevo Grupo")
  const DEFAULT_GROUPS = [
    { id: "grandes", label: "🎄 Grandes" },
    { id: "jovenes", label: "🌟 Jóvenes" },
  ];

  const STORAGE_GROUPS_LIST = "sorteo_navidad_groups_v5";
  const STORAGE_SB_URL = "sorteo_sb_url";
  const STORAGE_SB_KEY = "sorteo_sb_key";
  const SECRET_KEY = "NavidadEsJesus2026";
  const AVATARS = ["🎅", "🤶", "🎄", "⛄", "🦌", "🌟", "🔔", "🎁", "🕯️", "👼"];

  let availableGroups = [...DEFAULT_GROUPS];
  let roomState = {
    roomId: "grandes",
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
  const groupsTabsContainer = document.getElementById("groups-tabs-container");
  const newGroupModal = document.getElementById("new-group-modal");
  const newGroupNameInput = document.getElementById("new-group-name-input");
  const btnNewGroupCancel = document.getElementById("btn-new-group-cancel");
  const btnNewGroupCreate = document.getElementById("btn-new-group-create");

  const viewStep1 = document.getElementById("view-step1-names");
  const viewStep2 = document.getElementById("view-step2-preferences");
  const viewStep3 = document.getElementById("view-step3-draw-done");
  const viewEnvelope = document.getElementById("view-envelope");

  // Etapa 1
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

  // Modal de Preferencias del Invitado
  const prefModal = document.getElementById("pref-modal");
  const prefModalName = document.getElementById("pref-modal-name");
  const prefModalSizes = document.getElementById("pref-modal-sizes");
  const prefModalWishes = document.getElementById("pref-modal-wishes");
  const prefModalPin = document.getElementById("pref-modal-pin");
  const prefModalError = document.getElementById("pref-modal-error");
  const btnPrefCancel = document.getElementById("btn-pref-cancel");
  const btnPrefSave = document.getElementById("btn-pref-save");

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
  // 1. GESTIÓN DE GRUPOS (GRANDES, JÓVENES, Y NUEVOS GRUPOS)
  // =========================================================================
  function slugifyGroupId(name) {
    return name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function formatGroupLabel(groupId) {
    const found = availableGroups.find((g) => g.id === groupId);
    if (found) return found.label;
    const cap = groupId.charAt(0).toUpperCase() + groupId.slice(1).replace(/-/g, " ");
    return `🎁 ${cap}`;
  }

  function getCurrentGroupTitle() {
    return formatGroupLabel(roomState.roomId).replace(/^[^\wÁÉÍÓÚáéíóúÑñ]+\s*/, "");
  }

  function loadSavedGroupsList() {
    try {
      const raw = localStorage.getItem(STORAGE_GROUPS_LIST);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          availableGroups = [...DEFAULT_GROUPS];
          parsed.forEach((g) => {
            if (g && g.id && !availableGroups.some((x) => x.id === g.id)) {
              availableGroups.push(g);
            }
          });
        }
      }
    } catch (_) {}
  }

  function saveGroupsList() {
    try {
      localStorage.setItem(STORAGE_GROUPS_LIST, JSON.stringify(availableGroups));
    } catch (_) {}
  }

  function ensureGroupExistsInTabs(groupId, customLabel) {
    if (!groupId) return;
    if (!availableGroups.some((g) => g.id === groupId)) {
      const cap =
        customLabel ||
        `🎁 ${groupId.charAt(0).toUpperCase() + groupId.slice(1).replace(/-/g, " ")}`;
      availableGroups.push({ id: groupId, label: cap });
      saveGroupsList();
    }
  }

  function renderGroupTabs() {
    if (!groupsTabsContainer) return;
    groupsTabsContainer.innerHTML = "";

    availableGroups.forEach((grp) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `group-tab-btn ${roomState.roomId === grp.id ? "active" : ""}`;
      btn.textContent = grp.label;
      btn.addEventListener("click", () => switchActiveGroup(grp.id));
      groupsTabsContainer.appendChild(btn);
    });

    const btnAddGroup = document.createElement("button");
    btnAddGroup.type = "button";
    btnAddGroup.className = "group-tab-btn group-tab-add";
    btnAddGroup.textContent = "+ Nuevo Grupo";
    btnAddGroup.title = "Crear otro sorteo independiente";
    btnAddGroup.addEventListener("click", () => {
      newGroupNameInput.value = "";
      newGroupModal.classList.remove("hidden");
      setTimeout(() => newGroupNameInput.focus(), 80);
    });
    groupsTabsContainer.appendChild(btnAddGroup);
  }

  async function switchActiveGroup(newGroupId) {
    if (!newGroupId) return;
    ensureGroupExistsInTabs(newGroupId);

    roomState = {
      roomId: newGroupId,
      stage: 1,
      guests: [],
      draw: null,
    };

    // Actualizar URL con ?grupo=... para que quede claro en qué grupo estás
    window.history.replaceState({}, "", `?grupo=${encodeURIComponent(newGroupId)}`);
    renderGroupTabs();

    // Buscar primero en Supabase si este grupo ya tiene invitados cargados
    const { enabled } = getSupabaseConfig();
    if (enabled) {
      const loadedFromSb = await syncFromSupabase();
      if (loadedFromSb) {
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

    // Si en Supabase todavía no hay nadie en este grupo, fijarse si había borrador local
    const localSaved = loadLocalRoom(newGroupId);
    if (localSaved && Array.isArray(localSaved.guests) && localSaved.guests.length > 0) {
      roomState = localSaved;
      if (roomState.stage === 3 && roomState.draw) {
        renderStep3Results();
        showOnlyView(viewStep3);
        return;
      }
      if (roomState.stage === 2) {
        renderStep2Preferences();
        showOnlyView(viewStep2);
        return;
      }
    }

    // Si el grupo está vacío, mostrar Paso 1 para cargar los nombres de este grupo
    renderNamesChips();
    showOnlyView(viewStep1);
  }

  if (btnNewGroupCancel) {
    btnNewGroupCancel.addEventListener("click", () => {
      newGroupModal.classList.add("hidden");
    });
  }

  async function handleCreateNewGroup() {
    const rawName = cleanText(newGroupNameInput.value);
    if (!rawName) return;
    const slug = slugifyGroupId(rawName);
    if (!slug) return;

    ensureGroupExistsInTabs(slug, `🎁 ${rawName}`);
    newGroupModal.classList.add("hidden");
    await switchActiveGroup(slug);
    showToast(`🎄 Grupo "${rawName}" seleccionado`);
  }

  if (btnNewGroupCreate) {
    btnNewGroupCreate.addEventListener("click", handleCreateNewGroup);
  }
  if (newGroupNameInput) {
    newGroupNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleCreateNewGroup();
      }
    });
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

  async function sbDiscoverExistingGroups() {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled) return;
    try {
      const res = await fetch(`${url}/rest/v1/participantes_sorteo?select=sala_id`, {
        method: "GET",
        headers: sbHeaders(key),
      });
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows)) {
        rows.forEach((r) => {
          if (r && r.sala_id) {
            ensureGroupExistsInTabs(r.sala_id);
          }
        });
        renderGroupTabs();
      }
    } catch (_) {}
  }

  async function sbFetchGuests(salaId) {
    const { url, key, enabled } = getSupabaseConfig();
    if (!enabled) return null;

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
    if (!enabled) return false;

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
    if (!enabled) return false;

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
    if (!enabled) return false;

    for (const pair of pairsArray) {
      const endpoint = `${url}/rest/v1/participantes_sorteo?sala_id=eq.${encodeURIComponent(
        salaId
      )}&nombre=eq.${encodeURIComponent(pair.g)}`;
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
    if (!enabled) return false;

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
    if (!enabled) return false;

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
    if (!enabled) return false;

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
    if (!enabled) return false;

    try {
      const rows = await sbFetchGuests(roomState.roomId);
      if (!rows || rows.length === 0) return false;

      if (syncBadge) {
        syncBadge.textContent = "⚡ Supabase Conectado";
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
      // No interrumpir si está en Paso 1 cargando nombres o viendo un sobre abierto
      if (roomState.stage === 1 || !viewEnvelope.classList.contains("hidden")) {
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
  function encodePayload(obj) {
    const jsonStr = JSON.stringify(obj);
    const utf8Bytes = new TextEncoder().encode(jsonStr);
    const keyBytes = new TextEncoder().encode(SECRET_KEY);
    const xored = new Uint8Array(utf8Bytes.length);

    for (let i = 0; i < utf8Bytes.length; i++) {
      xored[i] = utf8Bytes[i] ^ keyBytes[i % keyBytes.length];
    }

    let binary = "";
    for (let i = 0; i < xored.length; i++) {
      binary += String.fromCharCode(xored[i]);
    }
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  function decodePayload(token) {
    try {
      let base64 = token.replace(/-/g, "+").replace(/_/g, "/");
      while (base64.length % 4 !== 0) {
        base64 += "=";
      }
      const binary = atob(base64);
      const xored = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        xored[i] = binary.charCodeAt(i);
      }
      const keyBytes = new TextEncoder().encode(SECRET_KEY);
      const utf8Bytes = new Uint8Array(xored.length);
      for (let i = 0; i < xored.length; i++) {
        utf8Bytes[i] = xored[i] ^ keyBytes[i % keyBytes.length];
      }
      return JSON.parse(new TextDecoder().decode(utf8Bytes));
    } catch (_) {
      return null;
    }
  }

  function cleanText(str) {
    return (str || "").trim().replace(/\s+/g, " ");
  }

  function showOnlyView(view) {
    [viewStep1, viewStep2, viewStep3, viewEnvelope].forEach((v) =>
      v.classList.add("hidden")
    );
    view.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function saveLocalRoom() {
    try {
      localStorage.setItem(`room_v5_${roomState.roomId}`, JSON.stringify(roomState));
    } catch (_) {}
  }

  function loadLocalRoom(groupId) {
    try {
      const saved = localStorage.getItem(`room_v5_${groupId}`);
      return saved ? JSON.parse(saved) : null;
    } catch (_) {
      return null;
    }
  }

  function buildWhatsAppHref(text) {
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  }

  // =========================================================================
  // 4. ETAPA 1: CARGAR SOLO LOS NOMBRES DEL GRUPO SELECCIONADO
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
    const grpTitle = getCurrentGroupTitle();
    namesCountBadge.textContent = `${count} en ${grpTitle}`;

    if (count === 0) {
      emptyNamesHint.textContent = `Todavía no agregaste nombres en el grupo "${grpTitle}". Cargá al menos 3 invitados para empezar.`;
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
        if (removed && removed.name) {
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
      showStep1Error(`"${name}" ya está en el grupo ${getCurrentGroupTitle()}.`);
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
    saveLocalRoom();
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

    if (roomState.guests.length < 3) {
      showStep1Error(
        `Cargá al menos 3 invitados en el grupo "${getCurrentGroupTitle()}" para armar el sorteo.`
      );
      return;
    }

    showStep1Error("");
    roomState.stage = 2;
    saveLocalRoom();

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

  function getRoomShareUrl() {
    const base = getBaseUrl();
    return `${base}?grupo=${encodeURIComponent(roomState.roomId)}`;
  }

  function renderStep2Preferences() {
    if (localFileBox) {
      if (window.location.protocol === "file:" && !DEFAULT_PUBLIC_URL) {
        localFileBox.classList.remove("hidden");
      } else {
        localFileBox.classList.add("hidden");
      }
    }

    const grpTitle = getCurrentGroupTitle();
    const total = roomState.guests.length;
    const completed = roomState.guests.filter((g) => g.done).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    progressStatusText.textContent = `Grupo ${grpTitle}: ${completed} de ${total} completaron sus preferencias`;
    progressBarFill.style.width = `${pct}%`;

    if (completed === total && total >= 3) {
      drawReadyHint.innerHTML = `🎉 <strong>¡Ya completaron todos en el grupo ${grpTitle}!</strong> Ya podés tocar el botón para hacer el sorteo de este grupo:`;
    } else {
      drawReadyHint.textContent = `A medida que cada invitado de "${grpTitle}" toca su nombre y guarda lo que quiere, se pone en verde ✅. Cuando estén todos, tocá para sortear:`;
    }

    const roomUrl = getRoomShareUrl();
    const waInviteText =
      `*¡Navidad es Jesús! - Papá Noel Invisible (Grupo ${grpTitle})*\n\n` +
      `¡Hola! Entrá a este enlace del grupo *${grpTitle}*, *tocá tu nombre* y anotá tus talles y qué te gustaría que te regalen.\n` +
      `Cuando todos terminemos de anotar nuestras preferencias, se hace el sorteo:\n\n` +
      `${roomUrl}`;

    btnWaInviteRoom.href = buildWhatsAppHref(waInviteText);
    btnCopyRoomLink.onclick = () => {
      navigator.clipboard.writeText(roomUrl);
      showToast(`✅ ¡Enlace del grupo ${grpTitle} copiado!`);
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
      badge.textContent = g.done ? "✅ ¡Ya completó!" : "✍️ Tocá para completar";

      btn.appendChild(avatar);
      btn.appendChild(name);
      btn.appendChild(badge);

      btn.addEventListener("click", () => openGuestPreferenceModal(idx));
      guestsPrefGrid.appendChild(btn);
    });
  }

  function openGuestPreferenceModal(idx) {
    const g = roomState.guests[idx];
    if (!g) return;
    activeGuestIndexForPref = idx;

    prefModalName.textContent = g.name;
    prefModalSizes.value = g.sizes || "";
    prefModalWishes.value = g.wishes || "";
    prefModalPin.value = g.pin || "";
    prefModalError.classList.add("hidden");

    prefModal.classList.remove("hidden");
    setTimeout(() => prefModalSizes.focus(), 80);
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
    }

    showToast(`✅ ¡Preferencias de ${g.name} guardadas!`);
  });

  if (publicUrlInput) {
    publicUrlInput.addEventListener("input", () => {
      renderStep2Preferences();
    });
  }

  btnBackStep1.addEventListener("click", () => {
    roomState.stage = 1;
    saveLocalRoom();
    renderNamesChips();
    showOnlyView(viewStep1);
  });

  // =========================================================================
  // 6. HACER EL SORTEO DEL GRUPO ACTUAL
  // =========================================================================
  function cryptoRandomInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  btnExecuteDraw.addEventListener("click", async () => {
    const { enabled } = getSupabaseConfig();
    if (enabled) {
      await syncFromSupabase();
    }
    if (roomState.guests.length < 3) return;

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

    roomState.draw = pairs;
    roomState.stage = 3;
    saveLocalRoom();

    if (enabled) {
      await sbSaveDrawAssignments(roomState.roomId, pairs);
    }

    renderStep3Results();
    launchConfetti();
    showOnlyView(viewStep3);
  });

  // =========================================================================
  // 7. ETAPA 3: SORTEO REALIZADO -> ABRIR SOBRE CON PREFERENCIAS
  // =========================================================================
  function renderStep3Results() {
    if (!Array.isArray(roomState.draw)) return;
    guestsResultGrid.innerHTML = "";
    indWhatsappUl.innerHTML = "";

    const grpTitle = getCurrentGroupTitle();
    const fullGroupResultsUrl = getRoomShareUrl();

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
        `*¡Navidad es Jesús! - Papá Noel Invisible (Grupo ${grpTitle})*\n\n` +
        `¡Hola *${item.g}*! Ya se hizo el sorteo del grupo *${grpTitle}*. Entrá a este enlace, tocá tu nombre y descubrí quién te tocó junto con sus talles y lo que pidió de regalo:\n\n` +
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
      `*¡Navidad es Jesús! - ¡Ya está el Sorteo del Grupo ${grpTitle}!*\n\n` +
      `Ya están cargadas las preferencias de todos y se realizó el sorteo.\n` +
      `Entrá al enlace, tocá *tu nombre* y descubrí quién te tocó junto con sus talles y lo que le gustaría recibir:\n\n` +
      `${fullGroupResultsUrl}`;

    btnWaResultsGroup.href = buildWhatsAppHref(groupWaMsg);
    btnCopyResultsGroup.onclick = () => {
      navigator.clipboard.writeText(fullGroupResultsUrl);
      showToast(`✅ ¡Enlace de resultados (${grpTitle}) copiado!`);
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

  btnBackToStep2.addEventListener("click", async () => {
    const { enabled } = getSupabaseConfig();
    if (enabled) {
      await sbClearAssignments(roomState.roomId);
    }
    roomState.draw = null;
    roomState.stage = 2;
    saveLocalRoom();
    renderStep2Preferences();
    showOnlyView(viewStep2);
  });

  btnResetEverything.addEventListener("click", async () => {
    const grpTitle = getCurrentGroupTitle();
    const { enabled } = getSupabaseConfig();
    if (enabled) {
      await sbDeleteRoom(roomState.roomId);
    }
    roomState = {
      roomId: roomState.roomId,
      stage: 1,
      guests: [],
      draw: null,
    };
    saveLocalRoom();
    renderNamesChips();
    showOnlyView(viewStep1);
    showToast(`🔄 Sorteo del grupo "${grpTitle}" reiniciado`);
  });

  // =========================================================================
  // 8. DESCARGAR TARJETA RECORDATORIO CON TALLES Y PREFERENCIAS
  // =========================================================================
  btnDownloadCard.addEventListener("click", () => {
    if (!activeEnvelopeItem) return;
    const { g, r, rs, rw } = activeEnvelopeItem;
    const grpTitle = getCurrentGroupTitle();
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
      ctx.fillText(`¡Navidad es Jesús! (${grpTitle})`, canvas.width / 2, 535);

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
      link.download = `Papa-Noel-${grpTitle}-${g}.png`;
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
    loadSavedGroupsList();

    const params = new URLSearchParams(window.location.search);
    const paramGroup = params.get("grupo");
    const initialGroup = paramGroup ? slugifyGroupId(paramGroup) : "grandes";

    ensureGroupExistsInTabs(initialGroup);
    renderGroupTabs();

    // Descubrir en segundo plano si se crearon otros grupos en Supabase
    sbDiscoverExistingGroups();

    startSupabasePolling();
    await switchActiveGroup(initialGroup);
  }

  initApp();
})();
