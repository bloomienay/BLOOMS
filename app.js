"use strict";
(window.BloonsSupabaseSyncReady || Promise.resolve()).then(() => {
(() => {
// Module: event-control.js
"use strict";

(() => {
  const storageKey = "bloons.event-control.v1";
  const missionIds = ["mission-01", "mission-02"];
  const statuses = ["not-started", "in-progress", "paused", "finished"];

  function createDefaultSettings() {
    return {
      schemaVersion: 1,
      gameStatus: "in-progress",
      missions: {
        "mission-01": true,
        "mission-02": true
      },
      allowNewMissions: true,
      allowContinueStartedMissions: true,
      allowMission03Submission: true,
      allowMission03Revision: true
    };
  }

  function validateSettings(value) {
    if (!value || value.schemaVersion !== 1 || !statuses.includes(value.gameStatus) ||
      !value.missions || typeof value.missions !== "object" || Array.isArray(value.missions) ||
      missionIds.some((missionId) => typeof value.missions[missionId] !== "boolean") ||
      ["allowNewMissions", "allowContinueStartedMissions",
        "allowMission03Submission", "allowMission03Revision"].some((key) =>
        typeof value[key] !== "boolean")) {
      throw new Error("Format pengaturan permainan tidak valid.");
    }

    const missions = {};
    missionIds.forEach((missionId) => {
      missions[missionId] = value.missions[missionId];
    });
    return {
      schemaVersion: 1,
      gameStatus: value.gameStatus,
      missions,
      allowNewMissions: value.allowNewMissions,
      allowContinueStartedMissions: value.allowContinueStartedMissions,
      allowMission03Submission: value.allowMission03Submission,
      allowMission03Revision: value.allowMission03Revision
    };
  }

  function getSettings() {
    const savedValue = localStorage.getItem(storageKey);
    if (savedValue === null) return createDefaultSettings();

    let parsed;
    try {
      parsed = JSON.parse(savedValue);
    } catch (error) {
      throw new Error("Pengaturan permainan tidak dapat dibaca. Hubungi panitia.");
    }
    return validateSettings(parsed);
  }

  function getActionPermission(missionId, action, hasStarted) {
    if (!missionIds.includes(missionId)) {
      throw new Error("Misi yang diminta tidak dikenali.");
    }
    const settings = getSettings();
    if (!settings.missions[missionId]) {
      return { allowed: false, message: "Misi ini belum dibuka oleh panitia." };
    }
    if (settings.gameStatus === "not-started") {
      return { allowed: false, message: "Permainan belum dimulai. Tunggu arahan panitia, ya!" };
    }
    if (settings.gameStatus === "finished") {
      return { allowed: false, message: "Permainan sudah selesai. Kamu tidak dapat mengubah progres." };
    }

    const startsNewWork = action === "start" || (!hasStarted &&
      ["submit", "revise"].includes(action));
    if (startsNewWork) {
      if (settings.gameStatus === "paused") {
        return { allowed: false, message: "Permainan sedang dihentikan sementara oleh panitia." };
      }
      if (!settings.allowNewMissions) {
        return { allowed: false, message: "Panitia sedang membatasi aktivitas baru." };
      }
    } else if (!settings.allowContinueStartedMissions) {
      return { allowed: false, message: "Panitia sedang membatasi kelanjutan misi. Progresmu tetap tersimpan." };
    }

    if (action === "submit" && !settings.allowMission03Submission) {
      return { allowed: false, message: "Pengiriman jawaban Mission 03 sedang ditutup oleh panitia." };
    }
    if (action === "revise" && !settings.allowMission03Revision) {
      return { allowed: false, message: "Perbaikan jawaban Mission 03 sedang ditutup oleh panitia." };
    }
    return { allowed: true, message: "" };
  }

  function saveSettings(value) {
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      throw new Error("Akses Garden Keeper diperlukan untuk mengubah pengaturan permainan.");
    }
    const settings = validateSettings(value);
    localStorage.setItem(storageKey, JSON.stringify(settings));
    document.dispatchEvent(new CustomEvent("bloons:event-control-changed"));
    return settings;
  }

  window.BloonsEventControl = Object.freeze({
    storageKey,
    createDefaultSettings,
    validateSettings,
    getSettings,
    getActionPermission,
    saveSettings
  });
})();

// Module: immersive-garden.js
"use strict";

(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isSmallScreen = window.matchMedia("(max-width: 760px)").matches;

  if (!reducedMotion) {
    const atmosphere = document.createElement("div");
    atmosphere.className = "garden-atmosphere";
    atmosphere.setAttribute("aria-hidden", "true");

    const petalCount = isSmallScreen ? 6 : 11;
    const petalColors = ["#ff91ad", "#ffd84d", "#63b9f2", "#65c98a", "#ffbdca"];
    for (let index = 0; index < petalCount; index += 1) {
      const petal = document.createElement("span");
      petal.className = "garden-petal";
      petal.style.left = `${(index * 37 + 8) % 96}%`;
      petal.style.setProperty("--petal-size", `${7 + (index % 5)}px`);
      petal.style.setProperty("--petal-color", petalColors[index % petalColors.length]);
      petal.style.setProperty("--petal-opacity", `${0.32 + (index % 4) * 0.08}`);
      petal.style.setProperty("--petal-duration", `${12 + (index % 7) * 1.8}s`);
      petal.style.setProperty("--petal-delay", `${-1 * (index * 2.9)}s`);
      petal.style.setProperty("--petal-drift", `${20 + (index % 4) * 13}px`);
      petal.style.setProperty("--petal-depth", `${-60 + (index % 3) * 55}px`);
      atmosphere.appendChild(petal);
    }

    // Butterflies are intentionally omitted from the foreground atmosphere:
    // they must never overlap or obstruct readable page content.
    document.body.appendChild(atmosphere);
  }

  const gardenScene = document.querySelector(".garden-scene");
  if (gardenScene && !reducedMotion) {
    const sceneArt = gardenScene.querySelector(".scene-art");
    let sceneFrame = 0;
    let sceneTargetX = 0;
    let sceneTargetY = 0;

    gardenScene.addEventListener("pointermove", (event) => {
      const rect = gardenScene.getBoundingClientRect();
      sceneTargetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      sceneTargetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      if (sceneFrame) return;
      sceneFrame = window.requestAnimationFrame(() => {
        gardenScene.style.transform =
          `rotateY(${-3 + sceneTargetX * 3.2}deg) rotateX(${1 - sceneTargetY * 2.2}deg)`;
        if (sceneArt) {
          sceneArt.style.transform =
            `translate3d(${sceneTargetX * -4}px, ${sceneTargetY * -3}px, 18px) scale(1.012)`;
        }
        sceneFrame = 0;
      });
    });
    gardenScene.addEventListener("pointerleave", () => {
      gardenScene.style.transform = "rotateY(-3deg) rotateX(1deg)";
      if (sceneArt) sceneArt.style.transform = "";
    });
  }

  if (!reducedMotion && !isSmallScreen) {
    document.querySelectorAll(
      ".concept-card, .participant-mission-card, .mission-one-member-card, " +
      ".mission-two-companion-card"
    ).forEach((card) => {
      let frame = 0;
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          card.style.transform =
            `translateY(-5px) perspective(900px) rotateX(${y * -2.4}deg) rotateY(${x * 3.2}deg)`;
          frame = 0;
        });
      });
      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
      });
    });
  }

  if (!reducedMotion) {
    document.querySelectorAll("a[data-page-transition]").forEach((link) => {
      link.addEventListener("click", (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey ||
          event.altKey || event.button !== 0 || link.target === "_blank") return;

        const cover = document.createElement("div");
        cover.className = "garden-page-transition";
        cover.setAttribute("aria-hidden", "true");
        for (let index = 0; index < 7; index += 1) {
          const petal = document.createElement("span");
          petal.style.left = `${index * 14}%`;
          petal.style.top = `${18 + (index % 3) * 22}%`;
          petal.style.setProperty("--petal-x", `${35 + index * 9}vw`);
          petal.style.animationDelay = `${index * 24}ms`;
          cover.appendChild(petal);
        }
        document.body.appendChild(cover);
      });
    });
  }

  const grandRevealButton = document.querySelector("#participant-grand-reveal-button");
  if (grandRevealButton && !reducedMotion) {
    grandRevealButton.addEventListener("click", () => {
      window.setTimeout(() => {
        const result = document.querySelector("#participant-grand-reveal-result");
        if (!result || result.hidden) return;

        const flower = document.querySelector("#participant-grand-reveal-flower");
        const flowerName = document.querySelector("#participant-grand-reveal-flower-name");
        const zoneName = document.querySelector("#participant-grand-reveal-zone-name");

        const cinema = document.createElement("div");
        cinema.className = "grand-reveal-cinema";
        cinema.setAttribute("role", "dialog");
        cinema.setAttribute("aria-modal", "true");
        cinema.setAttribute("aria-label", "Pengalaman Grand Reveal BLOOMS");
        cinema.innerHTML = `
          <div class="cinema-sun" aria-hidden="true"></div>
          <div class="cinema-skyline" aria-hidden="true">
            <span class="cinema-hill cinema-hill-a"></span>
            <span class="cinema-hill cinema-hill-b"></span>
          </div>
          <div class="cinema-ground" aria-hidden="true"></div>
          <div class="grand-reveal-cinema-stage">
            <div class="cinema-growth" aria-hidden="true">
              <span class="cinema-seed"></span>
              <span class="cinema-stem"></span>
              <span class="cinema-leaf cinema-leaf-a"></span>
              <span class="cinema-leaf cinema-leaf-b"></span>
              <div class="cinema-bloom" data-flower-preset="${flower ? flower.dataset.flowerPreset || "" : ""}">
                <span class="cinema-petal cinema-petal-1"></span>
                <span class="cinema-petal cinema-petal-2"></span>
                <span class="cinema-petal cinema-petal-3"></span>
                <span class="cinema-petal cinema-petal-4"></span>
                <span class="cinema-petal cinema-petal-5"></span>
                <span class="cinema-petal cinema-petal-6"></span>
                <span class="cinema-petal cinema-petal-7"></span>
                <span class="cinema-petal cinema-petal-8"></span>
                <span class="cinema-bloom-core"></span>
              </div>
            </div>
            <p class="grand-reveal-cinema-label"></p>
            <h2 class="grand-reveal-cinema-title"></h2>
          </div>
        `;
        document.body.appendChild(cinema);

        const color = result.dataset.color;
        cinema.style.setProperty("--cinema-accent",
          color === "yellow" ? "#f1be48" : color === "blue" ? "#78b6df" : "#ed7898");

        const label = cinema.querySelector(".grand-reveal-cinema-label");
        const title = cinema.querySelector(".grand-reveal-cinema-title");
        label.textContent = "THE GARDEN AWAKENS";
        title.textContent = "";

        window.setTimeout(() => {
          cinema.classList.add("is-seed");
          label.textContent = "A SEED TAKES ROOT";
        }, 900);
        window.setTimeout(() => {
          cinema.classList.add("is-sprout");
          label.textContent = "THE FIRST BLOOM";
        }, 1900);
        window.setTimeout(() => {
          cinema.classList.add("is-bloom");
          label.textContent = zoneName && zoneName.textContent ? zoneName.textContent : "GARDEN ZONE";
          title.textContent = flowerName && flowerName.textContent ? flowerName.textContent : "Your Garden Flower";
        }, 3100);
        window.setTimeout(() => {
          cinema.remove();
          result.classList.remove("is-revealing");
          void result.offsetWidth;
          result.classList.add("is-revealing");
          result.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 5600);
      }, 80);
    });
  }
})();

// Module: script.js
"use strict";
const menuToggle = document.querySelector(".menu-toggle");
const navMenu = document.querySelector(".nav-menu");

if (menuToggle && navMenu) {
  const closeMenu = () => {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Buka menu navigasi");
    navMenu.classList.remove("is-open");
  };

  menuToggle.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    menuToggle.setAttribute("aria-label", isExpanded ? "Buka menu navigasi" : "Tutup menu navigasi");
    navMenu.classList.toggle("is-open", !isExpanded);
  });

  navMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  document.addEventListener("click", (event) => {
    if (!navMenu.contains(event.target) && !menuToggle.contains(event.target)) closeMenu();
  });
}

const revealElements = document.querySelectorAll(".reveal");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if ("IntersectionObserver" in window && !prefersReducedMotion) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.16 });

  revealElements.forEach((element) => revealObserver.observe(element));
} else {
  revealElements.forEach((element) => element.classList.add("is-visible"));
}

document.querySelectorAll("a[data-page-transition]").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      link.target === "_blank"
    ) return;

    event.preventDefault();
    const destination = link.href;

    if (prefersReducedMotion) {
      window.location.assign(destination);
      return;
    }

    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign(destination), 180);
  });
});

const participantPinForm = document.querySelector("#participant-login-form");

if (participantPinForm) {
  const participantPin = participantPinForm.querySelector("#participant-pin");
  const pinFeedback = participantPinForm.querySelector("#pin-feedback");

  participantPinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    participantPinForm.classList.remove("has-error");
    pinFeedback.classList.remove("is-error");

    const pin = participantPin.value.trim();
    if (!pin) {
      participantPinForm.classList.add("has-error");
      participantPin.setAttribute("aria-invalid", "true");
      pinFeedback.classList.add("is-error");
      pinFeedback.textContent = "Masukkan PIN unikmu untuk melanjutkan.";
      participantPin.focus();
      return;
    }

    const result = window.BloonsParticipantAuth.authenticate(pin);
    if (!result.success) {
      participantPinForm.classList.add("has-error");
      participantPin.setAttribute("aria-invalid", "true");
      pinFeedback.classList.add("is-error");
      let participantCount = 0;
      try {
        const savedParticipants = JSON.parse(localStorage.getItem("bloons.participants.v1") || "null");
        participantCount = savedParticipants && Array.isArray(savedParticipants.participants)
          ? savedParticipants.participants.length
          : 0;
      } catch (error) {
        participantCount = -1;
      }
      const messages = {
        "pin-not-found": participantCount === 0
          ? "Belum ada data peserta aktif di browser ini. Admin perlu menambahkan peserta terlebih dahulu atau memulihkan data backup."
          : "PIN tidak ditemukan. Periksa kembali PIN-mu, lalu coba lagi.",
        "participant-inactive": "Status peserta ini tidak aktif. Hubungi panitia.",
        "participant-data-unavailable": "Data peserta tidak tersedia. Hubungi panitia.",
        "session-storage-unavailable": "Sesi peserta tidak dapat dimulai. Periksa izin penyimpanan browser, lalu coba lagi."
      };
      pinFeedback.textContent = messages[result.reason] || "Kamu belum dapat masuk. Silakan coba lagi.";
      participantPin.focus();
      return;
    }

    participantPin.setAttribute("aria-invalid", "false");
    pinFeedback.classList.add("is-info");
    pinFeedback.textContent = "Selamat datang di kebunmu! Dasbor sedang dibuka.";
    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign("participant-dashboard.html"), 180);
  });

  participantPin.addEventListener("input", () => {
    participantPinForm.classList.remove("has-error");
    participantPin.removeAttribute("aria-invalid");
    pinFeedback.classList.remove("is-error");
    pinFeedback.classList.remove("is-info");
    pinFeedback.textContent = "";
  });
}

const participantPinVisibility = document.querySelector(".participant-pin-visibility");

if (participantPinVisibility) {
  const participantPin = document.querySelector("#participant-pin");

  participantPinVisibility.addEventListener("click", () => {
    const isPinHidden = participantPin.type === "password";
    participantPin.type = isPinHidden ? "text" : "password";
    participantPinVisibility.setAttribute("aria-pressed", String(isPinHidden));
    participantPinVisibility.setAttribute("aria-label", isPinHidden ? "Sembunyikan PIN" : "Tampilkan PIN");
    participantPinVisibility.textContent = isPinHidden ? "Sembunyikan" : "Tampilkan";
  });
}

const adminLoginForm = document.querySelector("#admin-login-form");

if (adminLoginForm) {
  const adminFeedback = adminLoginForm.querySelector("#admin-feedback");
  const emailInput = adminLoginForm.querySelector("#admin-email");
  const passwordInput = adminLoginForm.querySelector("#admin-password");
  const emailField = adminLoginForm.querySelector('[data-admin-field="email"]');
  const passwordField = adminLoginForm.querySelector('[data-admin-field="password"]');

  adminLoginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    adminFeedback.classList.remove("is-info");

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) {
      adminFeedback.textContent = "Masukkan email dan password Garden Keeper.";
      if (!email) {
        emailField.classList.add("is-error");
        emailInput.setAttribute("aria-invalid", "true");
        emailInput.focus();
      } else {
        passwordField.classList.add("is-error");
        passwordInput.setAttribute("aria-invalid", "true");
        passwordInput.focus();
      }
      return;
    }

    const submitButton = adminLoginForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    let result;
    try {
      result = await window.BloonsAdminAuth.authenticate(email, password);
    } catch (error) {
      console.error("Could not submit Garden Keeper login.", error);
      result = { authenticated: false, reason: "supabase-unavailable" };
    }
    submitButton.disabled = false;

    if (!result.authenticated) {
      emailField.classList.add("is-error");
      passwordField.classList.add("is-error");
      emailInput.setAttribute("aria-invalid", "true");
      passwordInput.setAttribute("aria-invalid", "true");
      const messages = {
        "invalid-credentials": "Email atau password tidak sesuai.",
        "not-admin": "Akun sudah ada, tetapi belum didaftarkan di tabel admin_users.",
        "session-storage-unavailable": "Sesi browser tidak dapat dimulai. Periksa izin penyimpanan.",
        "supabase-unavailable": "Supabase tidak dapat dihubungi. Periksa koneksi dan konfigurasi."
      };
      adminFeedback.textContent = messages[result.reason] || "Login gagal. Silakan coba lagi.";
      passwordInput.focus();
      return;
    }

    emailField.classList.remove("is-error");
    passwordField.classList.remove("is-error");
    emailInput.setAttribute("aria-invalid", "false");
    passwordInput.setAttribute("aria-invalid", "false");
    adminFeedback.classList.add("is-info");
    adminFeedback.textContent = "Login berhasil. Dasbor sedang dibuka.";
    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign("admin-dashboard.html"), 180);
  });

  adminLoginForm.querySelectorAll("input").forEach((input) => input.addEventListener("input", () => {
    const field = input.closest(".admin-field");
    if (field) field.classList.remove("is-error");
    input.removeAttribute("aria-invalid");
    adminFeedback.textContent = "";
    adminFeedback.classList.remove("is-info");
  }));
}

const passwordToggle = document.querySelector(".password-toggle");

if (passwordToggle) {
  const adminPin = document.querySelector("#admin-password");

  passwordToggle.addEventListener("click", () => {
    const isPinHidden = adminPin.type === "password";
    adminPin.type = isPinHidden ? "text" : "password";
    passwordToggle.setAttribute("aria-pressed", String(isPinHidden));
    passwordToggle.setAttribute("aria-label", isPinHidden ? "Sembunyikan password" : "Tampilkan password");
  });
}

const dashboardMenuToggle = document.querySelector(".dashboard-menu-toggle");
const dashboardSidebar = document.querySelector(".dashboard-sidebar");
const dashboardBackdrop = document.querySelector(".dashboard-backdrop");

if (dashboardMenuToggle && dashboardSidebar && dashboardBackdrop) {
  const closeDashboardMenu = () => {
    dashboardMenuToggle.setAttribute("aria-expanded", "false");
    dashboardMenuToggle.setAttribute("aria-label", "Buka menu navigasi");
    dashboardSidebar.classList.remove("is-open");
    dashboardBackdrop.classList.remove("is-visible");
    document.body.classList.remove("dashboard-menu-open");
  };

  dashboardMenuToggle.addEventListener("click", () => {
    const isExpanded = dashboardMenuToggle.getAttribute("aria-expanded") === "true";
    dashboardMenuToggle.setAttribute("aria-expanded", String(!isExpanded));
    dashboardMenuToggle.setAttribute("aria-label", isExpanded ? "Buka menu navigasi" : "Tutup menu navigasi");
    dashboardSidebar.classList.toggle("is-open", !isExpanded);
    dashboardBackdrop.classList.toggle("is-visible", !isExpanded);
    document.body.classList.toggle("dashboard-menu-open", !isExpanded);
  });

  dashboardBackdrop.addEventListener("click", closeDashboardMenu);
  dashboardSidebar.querySelectorAll(".dashboard-nav-link").forEach((link) => {
    link.addEventListener("click", closeDashboardMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDashboardMenu();
  });
}

const dashboardViewControls = document.querySelectorAll("[data-dashboard-view]");
const dashboardNavigationControls = document.querySelectorAll(".dashboard-nav-link[data-dashboard-view]");
const overviewPanels = document.querySelectorAll("[data-overview-panel]");
const participantsView = document.querySelector("#participants-view");
const groupsView = document.querySelector("#groups-view");
const missionsView = document.querySelector("#missions-view");
const companionAssignmentsView = document.querySelector("#companion-assignments-view");
const mission01ProgressView = document.querySelector("#mission-01-progress-view");
const mission02ProgressView = document.querySelector("#mission-02-progress-view");
const photoMonitoringView = document.querySelector("#photo-monitoring-view");
const gameProgressView = document.querySelector("#game-progress-view");
const eventControlView = document.querySelector("#event-control-view");
const grandRevealView = document.querySelector("#grand-reveal-view");
const journeyToolbar = document.querySelector("#journey-toolbar");
const dashboardCurrentTitle = document.querySelector("#dashboard-current-title");

if (dashboardViewControls.length && participantsView && groupsView && missionsView &&
  companionAssignmentsView && mission01ProgressView && mission02ProgressView && photoMonitoringView &&
  gameProgressView && eventControlView && grandRevealView &&
  dashboardCurrentTitle) {
  const setDashboardView = (viewName) => {
    const showOverview = viewName === "overview";
    const showParticipants = viewName === "participants";
    const showGroups = viewName === "groups";
    const showMissions = viewName === "missions";
    const showCompanionAssignments = viewName === "companion-assignments";
    const showMission01Progress = viewName === "mission-01-progress";
    const showMission02Progress = viewName === "mission-02-progress";
    const showPhotoMonitoring = viewName === "photo-monitoring";
    const showGameProgress = viewName === "game-progress";
    const showEventControl = viewName === "event-control";
    const showGrandReveal = viewName === "grand-reveal";
    const showJourney = showMissions || showCompanionAssignments || showMission01Progress ||
      showMission02Progress || showPhotoMonitoring || showGameProgress;
    overviewPanels.forEach((panel) => {
      panel.hidden = !showOverview;
    });
    participantsView.hidden = !showParticipants;
    groupsView.hidden = !showGroups;
    missionsView.hidden = !showMissions;
    companionAssignmentsView.hidden = !showCompanionAssignments;
    mission01ProgressView.hidden = !showMission01Progress;
    mission02ProgressView.hidden = !showMission02Progress;
    photoMonitoringView.hidden = !showPhotoMonitoring;
    gameProgressView.hidden = !showGameProgress;
    eventControlView.hidden = !showEventControl;
    grandRevealView.hidden = !showGrandReveal;
    if (journeyToolbar) journeyToolbar.hidden = !showJourney;
    const pageTitle = showParticipants ? "Participant Management" :
      showGroups ? "Group Management" : showMissions ? "Mission Management" :
        showCompanionAssignments ? "Companion Assignment" :
          showMission01Progress ? "Mission 01 Progress" :
            showMission02Progress ? "Progress Mission 02" :
              showPhotoMonitoring ? "Pemantauan Foto" :
                showGameProgress ? "Game Progress" :
                  showEventControl ? "Event Control" :
                    showGrandReveal ? "The Grand Reveal" : "Ringkasan";
    dashboardCurrentTitle.textContent = pageTitle;
    const documentTitle = showParticipants ? "Participants" :
      showGroups ? "Groups" : showMissions ? "Missions" :
        showCompanionAssignments ? "Companions" :
          showMission01Progress ? "Mission 01 Progress" :
            showMission02Progress ? "Progress Mission 02" :
              showPhotoMonitoring ? "Pemantauan Foto" :
                showGameProgress ? "Game Progress" :
                  showEventControl ? "Event Control" :
                    showGrandReveal ? "The Grand Reveal" : "Ringkasan";
    document.title = `${documentTitle} — BLOOMS Garden Keeper`;

    dashboardNavigationControls.forEach((control) => {
      const controlView = control.dataset.dashboardView;
      const isJourneyControl = ["missions", "mission-01-progress", "mission-02-progress",
        "companion-assignments", "photo-monitoring", "game-progress"].includes(controlView);
      const isActive = controlView === viewName ||
        (controlView === "missions" && showJourney);
      control.classList.toggle("is-active", isActive);
      if (isActive) {
        control.setAttribute("aria-current", "page");
      } else {
        control.removeAttribute("aria-current");
      }
    });
    if (journeyToolbar) {
      journeyToolbar.querySelectorAll("[data-dashboard-view]").forEach((control) => {
        const isActive = control.dataset.dashboardView === viewName;
        control.classList.toggle("is-active", isActive);
        if (isActive) control.setAttribute("aria-current", "page");
        else control.removeAttribute("aria-current");
      });
    }
  };

  dashboardViewControls.forEach((control) => {
    control.addEventListener("click", (event) => {
      event.preventDefault();
      setDashboardView(control.dataset.dashboardView);
    });
  });
}

(() => {
  const readJson = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  };

  const setText = (id, value) => {
    const element = document.querySelector(id);
    if (element) element.textContent = String(value);
  };

  function renderOverviewSummary() {
    const participantsData = readJson("bloons.participants.v1", null);
    const groupsData = readJson("bloons.groups.v1", null);
    const missionsData = readJson("bloons.missions.v1", null);
    const mission01Data = readJson("bloons.mission-progress.v1", null);
    const mission02Data = readJson("bloons.mission-02-progress.v1", null);
    const assignmentData = readJson("bloons.companion-assignments.v1", null);
    const photoData = readJson("bloons.photo-submissions.v1", null);
    const eventData = readJson("bloons.event-control.v1", null);

    const participants = participantsData && Array.isArray(participantsData.participants)
      ? participantsData.participants : [];
    const activeParticipants = participants.filter((participant) => participant.status === "active");
    const activeIds = new Set(activeParticipants.map((participant) => participant.id));
    const groups = groupsData && Array.isArray(groupsData.groups) ? groupsData.groups : [];
    const missions = missionsData && Array.isArray(missionsData.missions) ? missionsData.missions : [];
    const mission01 = mission01Data && Array.isArray(mission01Data.progress)
      ? mission01Data.progress : [];
    const mission02 = mission02Data && Array.isArray(mission02Data.progress)
      ? mission02Data.progress : [];
    const assignments = assignmentData && Array.isArray(assignmentData.assignments)
      ? assignmentData.assignments : [];
    const submissions = photoData && Array.isArray(photoData.submissions)
      ? photoData.submissions : [];

    const mission01Complete = mission01.filter((record) =>
      activeIds.has(record.participantId) && record.completionStatus === "completed").length;
    const mission02Complete = mission02.filter((record) =>
      activeIds.has(record.participantId) && record.completedAt &&
      record.completionStatus === "completed").length;
    const companionsAssigned = assignments.filter((assignment) =>
      assignment.status === "assigned" && activeIds.has(assignment.participantId)).length;
    const waitingPhotos = submissions.filter((submission) =>
      submission.submissionStatus === "waiting-for-confirmation" &&
      activeIds.has(submission.participantId)).length;
    const activeMissionCount = missions.filter((mission) => mission.status === "active").length ||
      (missions.length ? 0 : eventData && eventData.missions
        ? Object.values(eventData.missions).filter(Boolean).length : 2);
    const completeBoth = activeParticipants.filter((participant) =>
      mission01.some((record) => record.participantId === participant.id &&
        record.completionStatus === "completed") &&
      mission02.some((record) => record.participantId === participant.id &&
        record.completionStatus === "completed")).length;

    setText("#overview-participant-total", activeParticipants.length);
    setText("#overview-participant-note", `${participants.length} tercatat · ${activeParticipants.length} aktif`);
    setText("#overview-group-total", groups.length);
    setText("#overview-mission-total", activeMissionCount);
    setText("#overview-complete-total", completeBoth);
    setText("#overview-complete-note", "Peserta aktif menyelesaikan dua misi");
    setText("#overview-companion-total", companionsAssigned);
    setText("#overview-companion-note", `${Math.max(activeParticipants.length - companionsAssigned, 0)} belum ditentukan`);
    setText("#overview-mission-01-total", mission01Complete);
    setText("#overview-mission-02-total", mission02Complete);
    setText("#overview-photo-total", waitingPhotos);
  }

  renderOverviewSummary();
  ["bloons:participants-changed", "bloons:groups-changed", "bloons:mission-progress-changed",
    "bloons:mission-02-progress-changed", "bloons:companion-assignments-changed",
    "bloons:photo-submissions-changed", "bloons:event-control-changed"].forEach((eventName) => {
    document.addEventListener(eventName, renderOverviewSummary);
  });
  window.addEventListener("storage", renderOverviewSummary);
})();

const dashboardToast = document.querySelector("#dashboard-toast");
let dashboardToastTimer;

if (dashboardToast) {
  window.showBloonsDashboardToast = (message) => {
    dashboardToast.textContent = message;
    dashboardToast.classList.add("is-visible");
    window.clearTimeout(dashboardToastTimer);
    dashboardToastTimer = window.setTimeout(() => {
      dashboardToast.classList.remove("is-visible");
    }, 3600);
  };

  document.querySelectorAll("[data-coming-soon]").forEach((control) => {
    control.addEventListener("click", () => {
      window.showBloonsDashboardToast("Fitur ini masih dikembangkan dan akan tersedia pada tahap berikutnya.");

      if (dashboardMenuToggle) {
        dashboardMenuToggle.setAttribute("aria-expanded", "false");
        dashboardMenuToggle.setAttribute("aria-label", "Buka menu navigasi");
        dashboardSidebar.classList.remove("is-open");
        dashboardBackdrop.classList.remove("is-visible");
        document.body.classList.remove("dashboard-menu-open");
      }
    });
  });
}

const dashboardLogout = document.querySelector(".dashboard-logout");

if (dashboardLogout) {
  dashboardLogout.addEventListener("click", async () => {
    if (!window.confirm("Yakin ingin keluar dari dasbor Garden Keeper?")) return;

    dashboardLogout.disabled = true;
    if (!await window.BloonsAdminAuth.endSession()) {
      dashboardLogout.disabled = false;
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast("Sesi Supabase tidak dapat diakhiri. Silakan coba lagi.");
      }
      return;
    }

    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign("admin.html"), 180);
  });
}

// Module: participant-management.js
"use strict";

(() => {
  const participantStorageKey = "bloons.participants.v1";
  const managementView = document.querySelector("#participants-view");
  const participantRows = document.querySelector("#participant-rows");
  const summary = document.querySelector("#participant-summary");
  const storageError = document.querySelector("#participant-storage-error");
  const emptyState = document.querySelector("#participant-empty-state");
  const noResultsState = document.querySelector("#participant-no-results");
  const tableScroll = document.querySelector("#participant-table-scroll");
  const searchInput = document.querySelector("#participant-search");
  const divisionFilter = document.querySelector("#participant-division-filter");
  const statusFilter = document.querySelector("#participant-status-filter");
  const sortSelect = document.querySelector("#participant-sort");
  const pinToggle = document.querySelector("#participant-pin-toggle");
  const addButton = document.querySelector("[data-add-participant]");
  const formDialog = document.querySelector("#participant-form-dialog");
  const participantForm = document.querySelector("#participant-form");
  const formTitle = document.querySelector("#participant-form-title");
  const formFeedback = document.querySelector("#participant-form-feedback");
  const detailsDialog = document.querySelector("#participant-details-dialog");
  const detailsContent = document.querySelector("#participant-details-content");
  const deleteDialog = document.querySelector("#participant-delete-dialog");
  const deleteName = document.querySelector("#participant-delete-name");
  const deleteFeedback = document.querySelector("#participant-delete-feedback");
  const divisionManagementButton = document.querySelector("#division-management-button");
  const divisionManagementDialog = document.querySelector("#division-management-dialog");
  const divisionManagementClose = document.querySelector("#division-management-close");
  const divisionNewName = document.querySelector("#division-new-name");
  const divisionAddButton = document.querySelector("#division-add-button");
  const divisionManagementFeedback = document.querySelector("#division-management-feedback");
  const divisionManagementList = document.querySelector("#division-management-list");
  const overviewParticipantTotal = document.querySelector("#overview-participant-total");
  const overviewParticipantNote = document.querySelector("#overview-participant-note");

  if (!managementView) return;
  if (!managementView || !participantRows || !summary || !participantForm || !formDialog) {
    throw new Error("Participant Management markup is incomplete.");
  }

  const fields = {
    fullName: participantForm.elements.namedItem("fullName"),
    placeOfBirth: participantForm.elements.namedItem("placeOfBirth"),
    dateOfBirth: participantForm.elements.namedItem("dateOfBirth"),
    pin: participantForm.elements.namedItem("pin"),
    division: participantForm.elements.namedItem("division"),
    status: participantForm.elements.namedItem("status")
  };
  const localToday = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  };

  function isValidDateOnly(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  const normalizePin = (value) => value.trim().toLocaleUpperCase("en-US");
  const divisionStorageKey = "bloons.divisions.v1";

  function readDivisionRegistry() {
    const savedValue = localStorage.getItem(divisionStorageKey);
    if (savedValue !== null) {
      const parsed = JSON.parse(savedValue);
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.divisions)) {
        throw new Error("Format data divisi tersimpan tidak didukung.");
      }
      return [...new Set(parsed.divisions
        .filter((division) => typeof division === "string" && division.trim())
        .map((division) => division.trim()))]
        .sort((left, right) => left.localeCompare(right, "id", { sensitivity: "base" }));
    }
    return [];
  }

  function getUsedDivisions() {
    return [...new Set(participants.map((participant) => participant.division.trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right, "id", { sensitivity: "base" }));
  }

  function getManagedDivisions() {
    let divisions = [];
    try {
      divisions = readDivisionRegistry();
    } catch (error) {
      console.error("Could not load division registry.", error);
    }
    const merged = [...new Set([...divisions, ...getUsedDivisions()])]
      .sort((left, right) => left.localeCompare(right, "id", { sensitivity: "base" }));
    try {
      localStorage.setItem(divisionStorageKey, JSON.stringify({
        schemaVersion: 1,
        divisions: merged
      }));
    } catch (error) {
      console.error("Could not initialize division registry.", error);
    }
    return merged;
  }

  function saveDivisionRegistry(divisions) {
    localStorage.setItem(divisionStorageKey, JSON.stringify({
      schemaVersion: 1,
      divisions: [...new Set(divisions)].sort((left, right) =>
        left.localeCompare(right, "id", { sensitivity: "base" }))
    }));
  }

  function removeDivisionIfUnused(nextParticipants, division) {
    if (!division) return;
    const stillUsed = nextParticipants.some((participant) =>
      participant.division.trim() === division);
    if (!stillUsed) {
      saveDivisionRegistry(getManagedDivisions().filter((item) => item !== division));
    }
  }

  function renderDivisionSelect(selectedDivision = "") {
    const divisions = getManagedDivisions();
    fields.division.innerHTML = `<option value="">Pilih divisi</option>${divisions.map((division) =>
      `<option value="${escapeHtml(division)}">${escapeHtml(division)}</option>`
    ).join("")}`;
    fields.division.value = divisions.includes(selectedDivision) ? selectedDivision : "";
  }

  const participantRepository = {
    load() {
      const savedValue = localStorage.getItem(participantStorageKey);
      if (savedValue === null) return [];

      const parsed = JSON.parse(savedValue);
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
        throw new Error("Format data peserta tersimpan tidak didukung.");
      }

      const knownPins = new Set();
      return parsed.participants.map((participant, index) => {
        if (!participant || typeof participant !== "object" || Array.isArray(participant)) {
          throw new Error(`Data peserta tersimpan nomor ${index + 1} tidak valid.`);
        }

        const textFields = ["id", "fullName", "placeOfBirth", "dateOfBirth", "pin", "division", "createdAt", "updatedAt"];
        if (textFields.some((field) => typeof participant[field] !== "string")) {
          throw new Error(`Data peserta tersimpan nomor ${index + 1} tidak lengkap.`);
        }
        if (!/^[\w-]{1,100}$/.test(participant.id) || !participant.fullName.trim() ||
          !participant.placeOfBirth.trim() || !participant.division.trim() ||
          !isValidDateOnly(participant.dateOfBirth) ||
          !["active", "inactive"].includes(participant.status)) {
          throw new Error(`Data peserta tersimpan nomor ${index + 1} tidak valid.`);
        }

        const normalizedPin = normalizePin(participant.pin);
        if (normalizedPin && knownPins.has(normalizedPin)) {
          throw new Error("Data peserta tersimpan memiliki PIN duplikat.");
        }
        if (normalizedPin) knownPins.add(normalizedPin);

        return {
          id: participant.id,
          fullName: participant.fullName.trim(),
          placeOfBirth: participant.placeOfBirth.trim(),
          dateOfBirth: participant.dateOfBirth,
          pin: participant.pin.trim(),
          division: participant.division.trim(),
          status: participant.status,
          createdAt: participant.createdAt,
          updatedAt: participant.updatedAt
        };
      });
    },
    save(participants) {
      // localStorage is temporary development storage and will be replaced by Supabase.
      localStorage.setItem(participantStorageKey, JSON.stringify({
        schemaVersion: 1,
        participants
      }));
    }
  };

  let participants = [];
  let participantLoadError = "";
  let showPins = false;
  let editingParticipantId = "";
  let pendingDeleteId = "";

  try {
    participants = participantRepository.load();
  } catch (error) {
    participantLoadError = "Data peserta tidak dapat dibaca dari browser ini. Pengelolaan dihentikan sementara untuk melindungi data yang tersimpan.";
    console.error("Could not load participant data from localStorage.", error);
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "\"": "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function makeParticipantId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function formatDate(value) {
    if (!isValidDateOnly(value)) return "—";
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("id-ID", {
      year: "numeric",
      month: "short",
      day: "numeric"
    }).format(new Date(year, month - 1, day));
  }

  function renderOverviewTotal() {
    if (!overviewParticipantTotal) return;
    overviewParticipantTotal.textContent = participantLoadError ? "—" : String(participants.length);
    if (overviewParticipantNote) {
      overviewParticipantNote.textContent = participantLoadError ? "Penyimpanan tidak tersedia" : "Tersimpan di browser ini";
    }
  }

  function renderSummary() {
    if (participantLoadError) {
      summary.innerHTML = ["Jumlah peserta", "Peserta aktif", "Peserta dengan PIN", "Peserta tanpa PIN"]
        .map((label, index) => `
          <article class="participant-summary-card">
            <span class="participant-summary-icon" aria-hidden="true">${["♧", "✿", "⌑", "○"][index]}</span>
            <div class="participant-summary-copy"><p>${label}</p><strong>—</strong></div>
          </article>
        `).join("");
      return;
    }

    const assignedPins = participants.filter((participant) => participant.pin.trim()).length;
    const statistics = [
      { label: "Jumlah peserta", value: participants.length, icon: "♧" },
      { label: "Peserta aktif", value: participants.filter((participant) => participant.status === "active").length, icon: "✿" },
      { label: "Peserta dengan PIN", value: assignedPins, icon: "⌑" },
      { label: "Peserta tanpa PIN", value: participants.length - assignedPins, icon: "○" }
    ];

    summary.innerHTML = statistics.map((statistic) => `
      <article class="participant-summary-card">
        <span class="participant-summary-icon" aria-hidden="true">${statistic.icon}</span>
        <div class="participant-summary-copy"><p>${statistic.label}</p><strong>${statistic.value}</strong></div>
      </article>
    `).join("");
  }

  function renderDivisionOptions() {
    const selectedDivision = divisionFilter.value;
    const divisions = getManagedDivisions();
    divisionFilter.innerHTML = `<option value="">Semua divisi</option>${divisions.map((division) =>
      `<option value="${escapeHtml(division)}">${escapeHtml(division)}</option>`
    ).join("")}`;
    divisionFilter.value = divisions.includes(selectedDivision) ? selectedDivision : "";
  }

  function getVisibleParticipants() {
    const searchTerm = searchInput.value.trim().toLocaleLowerCase("en-US");
    const selectedDivision = divisionFilter.value;
    const selectedStatus = statusFilter.value;
    const direction = sortSelect.value === "desc" ? -1 : 1;

    return participants
      .filter((participant) => {
        const matchesSearch = !searchTerm ||
          participant.fullName.toLocaleLowerCase("en-US").includes(searchTerm) ||
            participant.pin.toLocaleLowerCase("en-US").includes(searchTerm);
        const matchesDivision = !selectedDivision || participant.division === selectedDivision;
        const matchesStatus = !selectedStatus || participant.status === selectedStatus;
        return matchesSearch && matchesDivision && matchesStatus;
      })
      .sort((left, right) => direction * left.fullName.localeCompare(right.fullName, "id", { sensitivity: "base" }));
  }

  function renderRows() {
    const visibleParticipants = getVisibleParticipants();
    const hasParticipants = participants.length > 0;
    emptyState.hidden = participantLoadError || hasParticipants;
    noResultsState.hidden = participantLoadError || !hasParticipants || visibleParticipants.length > 0;
    tableScroll.hidden = participantLoadError || visibleParticipants.length === 0;

    if (participantLoadError) {
      participantRows.innerHTML = "";
      return;
    }

    participantRows.innerHTML = visibleParticipants.map((participant, index) => {
      const pinDisplay = participant.pin
        ? (showPins ? escapeHtml(participant.pin) : `<span aria-label="PIN disembunyikan" title="PIN disembunyikan">${"•".repeat(Math.min(participant.pin.length, 12))}</span>`)
        : "Belum diatur";
      const statusLabel = participant.status === "active" ? "Aktif" : "Tidak aktif";
      return `
        <tr>
          <td>${index + 1}</td>
          <td class="participant-name-cell">${escapeHtml(participant.fullName)}</td>
          <td>${escapeHtml(participant.placeOfBirth)}</td>
          <td>${formatDate(participant.dateOfBirth)}</td>
          <td class="participant-pin-cell">${pinDisplay}</td>
          <td>${escapeHtml(participant.division)}</td>
          <td><span class="participant-status-badge${participant.status === "inactive" ? " is-inactive" : ""}">${statusLabel}</span></td>
          <td>
            <div class="participant-row-actions">
              <button class="participant-row-action participant-action-view" type="button" data-participant-action="view" data-participant-id="${escapeHtml(participant.id)}">Lihat detail</button>
              <button class="participant-row-action participant-action-edit" type="button" data-participant-action="edit" data-participant-id="${escapeHtml(participant.id)}">Ubah</button>
              <button class="participant-row-action participant-action-delete" type="button" data-participant-action="delete" data-participant-id="${escapeHtml(participant.id)}">Hapus</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderParticipantManagement() {
    storageError.hidden = !participantLoadError;
    storageError.textContent = participantLoadError;
    addButton.disabled = Boolean(participantLoadError);
    renderSummary();
    renderDivisionOptions();
    renderRows();
    renderOverviewTotal();
  }

  function showNotice(message) {
    if (typeof window.showBloonsDashboardToast === "function") {
      window.showBloonsDashboardToast(message);
    }
  }

  function clearFormFeedback() {
    formFeedback.textContent = "";
    Object.values(fields).forEach((field) => field.removeAttribute("aria-invalid"));
  }

  function openParticipantForm(participantId = "") {
    if (participantLoadError) return;
    participantForm.reset();
    clearFormFeedback();
    editingParticipantId = participantId;
    formTitle.textContent = participantId ? "Ubah Peserta" : "Tambah Peserta";
    fields.dateOfBirth.max = localToday();
    fields.status.value = "active";
    renderDivisionSelect("");

    if (participantId) {
      const participant = participants.find((entry) => entry.id === participantId);
      if (!participant) {
        showNotice("Data peserta tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
        return;
      }
      fields.fullName.value = participant.fullName;
      fields.placeOfBirth.value = participant.placeOfBirth;
      fields.dateOfBirth.value = participant.dateOfBirth;
      fields.pin.value = participant.pin;
      fields.division.value = participant.division;
      fields.status.value = participant.status;
    }

    formDialog.showModal();
    window.setTimeout(() => fields.fullName.focus(), 0);
  }

  function openParticipantDetails(participantId) {
    const participant = participants.find((entry) => entry.id === participantId);
    if (!participant) {
      showNotice("Data peserta tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
      return;
    }

    detailsContent.innerHTML = `
      <div class="participant-details-grid">
        <div class="participant-detail-item"><span>Nama lengkap</span><strong>${escapeHtml(participant.fullName)}</strong></div>
        <div class="participant-detail-item"><span>Tempat lahir</span><strong>${escapeHtml(participant.placeOfBirth)}</strong></div>
        <div class="participant-detail-item"><span>Tanggal lahir</span><strong>${formatDate(participant.dateOfBirth)}</strong></div>
        <div class="participant-detail-item"><span>PIN peserta</span><strong>${participant.pin ? escapeHtml(participant.pin) : "Belum diatur"}</strong></div>
        <div class="participant-detail-item"><span>Divisi</span><strong>${escapeHtml(participant.division)}</strong></div>
        <div class="participant-detail-item"><span>Status</span><strong>${participant.status === "active" ? "Aktif" : "Tidak aktif"}</strong></div>
      </div>
    `;
    detailsDialog.showModal();
  }

  function openDeleteConfirmation(participantId) {
    const participant = participants.find((entry) => entry.id === participantId);
    if (!participant) {
      showNotice("Data peserta tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
      return;
    }

    pendingDeleteId = participantId;
    deleteName.textContent = participant.fullName;
    deleteFeedback.textContent = "";
    deleteDialog.showModal();
  }

  function renderDivisionManagement() {
    const usedDivisions = new Set(getUsedDivisions());
    const divisions = getManagedDivisions();
    divisionManagementFeedback.textContent = "";
    divisionManagementList.innerHTML = divisions.map((division) => {
      const used = usedDivisions.has(division);
      return `
        <div class="division-management-item">
          <strong title="${escapeHtml(division)}">${escapeHtml(division)}</strong>
          <button class="division-delete-button" type="button" data-delete-division="${escapeHtml(division)}"${used ? " disabled" : ""}>${used ? "Sedang dipakai" : "Hapus"}</button>
        </div>
      `;
    }).join("") || `<p class="division-management-feedback">Belum ada divisi. Tambahkan divisi baru di atas.</p>`;
  }

  function openDivisionManagement() {
    renderDivisionManagement();
    divisionNewName.value = "";
    divisionManagementDialog.showModal();
  }

  function validateForm() {
    const errors = [];
    Object.values(fields).forEach((field) => field.removeAttribute("aria-invalid"));

    if (!fields.fullName.value.trim()) {
      errors.push({ field: fields.fullName, message: "Masukkan nama lengkap peserta." });
    }
    if (!fields.placeOfBirth.value.trim()) {
      errors.push({ field: fields.placeOfBirth, message: "Masukkan tempat lahir peserta." });
    }
    if (!isValidDateOnly(fields.dateOfBirth.value) || fields.dateOfBirth.value > localToday()) {
      errors.push({ field: fields.dateOfBirth, message: "Masukkan tanggal lahir yang valid dan tidak melebihi hari ini." });
    }
    if (!fields.division.value.trim()) {
      errors.push({ field: fields.division, message: "Masukkan divisi peserta." });
    }
    if (!["active", "inactive"].includes(fields.status.value)) {
      errors.push({ field: fields.status, message: "Pilih status peserta yang valid." });
    }

    const normalizedPin = normalizePin(fields.pin.value);
    if (normalizedPin && participants.some((participant) =>
      participant.id !== editingParticipantId && normalizePin(participant.pin) === normalizedPin
    )) {
      errors.push({ field: fields.pin, message: "PIN tersebut sudah digunakan. Masukkan PIN lain atau kosongkan kolom ini." });
    }

    errors.forEach((error) => error.field.setAttribute("aria-invalid", "true"));
    if (errors.length) {
      formFeedback.textContent = errors.map((error) => error.message).join(" ");
      errors[0].field.focus();
      return false;
    }

    formFeedback.textContent = "";
    return true;
  }

  participantForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (participantLoadError || !validateForm()) return;

    const now = new Date().toISOString();
    const existing = participants.find((participant) => participant.id === editingParticipantId);
    const participant = {
      id: existing ? existing.id : makeParticipantId(),
      fullName: fields.fullName.value.trim(),
      placeOfBirth: fields.placeOfBirth.value.trim(),
      dateOfBirth: fields.dateOfBirth.value,
      pin: fields.pin.value.trim(),
      division: fields.division.value.trim(),
      status: fields.status.value,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };
    const nextParticipants = existing
      ? participants.map((entry) => entry.id === existing.id ? participant : entry)
      : [...participants, participant];

    try {
      participantRepository.save(nextParticipants);
    } catch (error) {
      console.error("Could not save participant data to localStorage.", error);
      formFeedback.textContent = "Data peserta tidak dapat disimpan di browser ini. Periksa ruang penyimpanan, lalu coba lagi.";
      return;
    }

    participants = nextParticipants;
    if (existing && existing.division !== participant.division) {
      removeDivisionIfUnused(nextParticipants, existing.division);
    }
    renderParticipantManagement();
    document.dispatchEvent(new CustomEvent("bloons:participants-changed"));
    formDialog.close();
    showNotice(existing ? "Data peserta berhasil diperbarui." : "Peserta berhasil ditambahkan.");
  });

  participantRows.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-participant-action]");
    if (!actionButton) return;
    const { participantAction, participantId } = actionButton.dataset;

    if (participantAction === "view") openParticipantDetails(participantId);
    if (participantAction === "edit") openParticipantForm(participantId);
    if (participantAction === "delete") openDeleteConfirmation(participantId);
  });

  document.querySelectorAll("[data-close-participant-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });

  document.querySelector("[data-add-participant]").addEventListener("click", () => openParticipantForm());
  participantForm.addEventListener("input", (event) => {
    if (event.target.matches("input, select")) {
      event.target.removeAttribute("aria-invalid");
      formFeedback.textContent = "";
    }
  });
  searchInput.addEventListener("input", renderRows);
  divisionFilter.addEventListener("change", renderRows);
  statusFilter.addEventListener("change", renderRows);
  sortSelect.addEventListener("change", renderRows);
  pinToggle.addEventListener("click", () => {
    showPins = !showPins;
    pinToggle.setAttribute("aria-pressed", String(showPins));
    pinToggle.textContent = showPins ? "Sembunyikan PIN" : "Tampilkan PIN";
    renderRows();
  });
  divisionManagementButton.addEventListener("click", openDivisionManagement);
  divisionManagementClose.addEventListener("click", () => divisionManagementDialog.close());
  divisionAddButton.addEventListener("click", () => {
    const division = divisionNewName.value.trim();
    if (!division) {
      divisionManagementFeedback.textContent = "Masukkan nama divisi baru.";
      divisionNewName.focus();
      return;
    }
    const divisions = getManagedDivisions();
    if (divisions.some((item) => item.toLocaleLowerCase("id-ID") === division.toLocaleLowerCase("id-ID"))) {
      divisionManagementFeedback.textContent = "Nama divisi tersebut sudah ada.";
      divisionNewName.focus();
      return;
    }
    try {
      saveDivisionRegistry([...divisions, division]);
      divisionNewName.value = "";
      renderDivisionOptions();
      renderDivisionSelect("");
      renderDivisionManagement();
      showNotice(`Divisi "${division}" berhasil ditambahkan.`);
    } catch (error) {
      console.error("Could not add division.", error);
      divisionManagementFeedback.textContent = "Divisi tidak dapat disimpan di browser ini.";
    }
  });
  divisionNewName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      divisionAddButton.click();
    }
  });
  divisionManagementList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete-division]");
    if (!button || button.disabled) return;
    const division = button.dataset.deleteDivision;
    if (!window.confirm(`Hapus divisi "${division}"? Divisi ini saat ini tidak digunakan oleh peserta.`)) return;
    try {
      saveDivisionRegistry(getManagedDivisions().filter((item) => item !== division));
      renderDivisionOptions();
      renderDivisionSelect("");
      renderDivisionManagement();
      showNotice(`Divisi "${division}" berhasil dihapus.`);
    } catch (error) {
      console.error("Could not delete division.", error);
      divisionManagementFeedback.textContent = "Divisi tidak dapat dihapus di browser ini.";
    }
  });

  document.querySelector("#participant-confirm-delete").addEventListener("click", () => {
    const participant = participants.find((entry) => entry.id === pendingDeleteId);
    if (!participant) {
      deleteFeedback.textContent = "Data peserta tidak ditemukan. Tutup dialog ini dan muat ulang halaman.";
      return;
    }

    const nextParticipants = participants.filter((entry) => entry.id !== pendingDeleteId);
    try {
      participantRepository.save(nextParticipants);
    } catch (error) {
      console.error("Could not delete participant from localStorage.", error);
      deleteFeedback.textContent = "Data peserta tidak dapat dihapus di browser ini. Periksa ruang penyimpanan, lalu coba lagi.";
      return;
    }

    participants = nextParticipants;
    removeDivisionIfUnused(nextParticipants, participant.division);
    pendingDeleteId = "";
    renderParticipantManagement();
    document.dispatchEvent(new CustomEvent("bloons:participants-changed"));
    deleteDialog.close();
    showNotice("Peserta berhasil dihapus.");
  });

  renderParticipantManagement();
})();

// Module: group-management.js
"use strict";

(() => {
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const groupColors = {
    pink: { label: "Merah muda", accent: "#ff4f81", pale: "#fff0f4" },
    yellow: { label: "Kuning cerah", accent: "#e5b72d", pale: "#fff8dc" },
    green: { label: "Hijau segar", accent: "#48a96a", pale: "#edf8e9" },
    blue: { label: "Biru langit", accent: "#4b9fd2", pale: "#eaf6fd" },
    purple: { label: "Ungu lembut", accent: "#9b7ede", pale: "#f3effd" },
    orange: { label: "Oranye hangat", accent: "#f29a52", pale: "#fff1e4" }
  };
  const groupView = document.querySelector("#groups-view");
  if (!groupView) return;

  const groupSummary = document.querySelector("#group-summary");
  const groupGrid = document.querySelector("#groups-grid");
  const groupStorageError = document.querySelector("#group-storage-error");
  const groupsEmptyState = document.querySelector("#groups-empty-state");
  const groupsNoResults = document.querySelector("#groups-no-results");
  const groupSearch = document.querySelector("#group-search");
  const sizeFilter = document.querySelector("#group-size-filter");
  const divisionFilter = document.querySelector("#group-division-filter");
  const capacityFilter = document.querySelector("#group-capacity-filter");
  const createGroupButton = document.querySelector("[data-create-group]");
  const unassignedList = document.querySelector("#unassigned-list");
  const unassignedCount = document.querySelector("#unassigned-count");
  const unassignedEmpty = document.querySelector("#unassigned-empty");
  const groupFormDialog = document.querySelector("#group-form-dialog");
  const groupForm = document.querySelector("#group-form");
  const groupFormTitle = document.querySelector("#group-form-title");
  const groupFormFeedback = document.querySelector("#group-form-feedback");
  const groupNameInput = document.querySelector("#group-name");
  const groupDescriptionInput = document.querySelector("#group-description");
  const groupCapacityInput = document.querySelector("#group-capacity");
  const groupMembersDialog = document.querySelector("#group-members-dialog");
  const groupMembersTitle = document.querySelector("#group-members-title");
  const groupMembersCapacity = document.querySelector("#group-members-capacity");
  const groupUnassignedOptions = document.querySelector("#group-unassigned-options");
  const groupUnassignedSearch = document.querySelector("#group-unassigned-search");
  const groupCurrentMembers = document.querySelector("#group-current-members");
  const groupTransferList = document.querySelector("#group-transfer-list");
  const groupTransferSearch = document.querySelector("#group-transfer-search");
  const groupUnassignedCount = document.querySelector("#group-unassigned-count");
  const groupCurrentCount = document.querySelector("#group-current-count");
  const groupMembersFeedback = document.querySelector("#group-members-feedback");
  const groupViewDialog = document.querySelector("#group-view-dialog");
  const groupViewTitle = document.querySelector("#group-view-title");
  const groupViewContent = document.querySelector("#group-view-content");
  const groupDeleteDialog = document.querySelector("#group-delete-dialog");
  const groupDeleteName = document.querySelector("#group-delete-name");
  const groupDeleteFeedback = document.querySelector("#group-delete-feedback");
  const groupConfirmDelete = document.querySelector("#group-confirm-delete");
  const overviewGroupTotal = document.querySelector("#overview-group-total");

  if (!groupSummary || !groupGrid || !groupStorageError || !groupForm || !groupMembersDialog) {
    throw new Error("Group Management markup is incomplete.");
  }

  let groups = [];
  let participants = [];
  let dataError = "";
  let editingGroupId = "";
  let activeGroupId = "";
  let pendingDeleteGroupId = "";

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
  const normalizeText = (value) => value.trim().toLocaleLowerCase("id-ID");

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `grp-${window.crypto.randomUUID()}`;
    }
    return `grp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  function readParticipants() {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
      throw new Error("Participant storage uses an unsupported format.");
    }
    const ids = new Set();
    return parsed.participants.map((participant, index) => {
      if (!participant || typeof participant !== "object" || typeof participant.id !== "string" ||
        typeof participant.fullName !== "string" || typeof participant.division !== "string" ||
        !participant.id.trim() || !participant.fullName.trim() || !participant.division.trim()) {
        throw new Error(`Participant record ${index + 1} is invalid.`);
      }
      if (ids.has(participant.id)) throw new Error("Participant storage contains duplicate IDs.");
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        division: participant.division.trim()
      };
    });
  }

  function readGroups() {
    const savedValue = localStorage.getItem(groupStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.groups)) {
      throw new Error("Group storage uses an unsupported format.");
    }
    if (localStorage.getItem(participantStorageKey) === null &&
      parsed.groups.some((group) => group && Array.isArray(group.memberIds) && group.memberIds.length > 0)) {
      throw new Error("Participant data is missing; saved group memberships were left unchanged.");
    }

    const groupIds = new Set();
    const assignedParticipantIds = new Set();
    const participantIds = new Set(participants.map((participant) => participant.id));
    return parsed.groups.map((group, index) => {
      if (!group || typeof group !== "object" || Array.isArray(group)) {
        throw new Error(`Group record ${index + 1} is invalid.`);
      }
      const requiredStrings = ["id", "name", "description", "color", "createdAt", "updatedAt"];
      if (requiredStrings.some((key) => typeof group[key] !== "string") ||
        !Number.isInteger(group.capacity) || group.capacity < 1 || group.capacity > 100 ||
        !Array.isArray(group.memberIds) || !["pink", "yellow", "green", "blue", "purple", "orange"].includes(group.color) ||
        !group.id.trim() || !group.name.trim()) {
        throw new Error(`Group record ${index + 1} contains invalid data.`);
      }
      if (groupIds.has(group.id)) throw new Error("Group storage contains duplicate IDs.");
      groupIds.add(group.id);

      const memberIds = group.memberIds.filter((participantId) => {
        if (typeof participantId !== "string" || !participantId.trim()) {
          throw new Error(`Group "${group.name}" contains an invalid participant ID.`);
        }
        if (!participantIds.has(participantId)) return false;
        if (assignedParticipantIds.has(participantId)) {
          throw new Error("A participant is assigned to more than one group.");
        }
        assignedParticipantIds.add(participantId);
        return true;
      });
      if (memberIds.length > group.capacity) {
        throw new Error(`Group "${group.name}" has more members than its saved capacity.`);
      }

      return {
        id: group.id,
        name: group.name.trim(),
        description: group.description.trim(),
        color: group.color,
        capacity: group.capacity,
        memberIds,
        createdAt: group.createdAt,
        updatedAt: group.updatedAt
      };
    });
  }

  function persistGroups(nextGroups) {
    // localStorage is temporary development storage and will be replaced by Supabase.
    localStorage.setItem(groupStorageKey, JSON.stringify({
      schemaVersion: 1,
      groups: nextGroups
    }));
    document.dispatchEvent(new CustomEvent("bloons:groups-changed"));
  }

  function getParticipantsById() {
    return new Map(participants.map((participant) => [participant.id, participant]));
  }

  function getGroupMembers(group) {
    const participantMap = getParticipantsById();
    return group.memberIds.map((participantId) => participantMap.get(participantId)).filter(Boolean);
  }

  function getAssignedIds() {
    return new Set(groups.flatMap((group) => group.memberIds));
  }

  function getUnassignedParticipants() {
    const assignedIds = getAssignedIds();
    return participants.filter((participant) => !assignedIds.has(participant.id));
  }

  function saveAndRender(nextGroups) {
    try {
      persistGroups(nextGroups);
    } catch (error) {
      console.error("Could not save group data to localStorage.", error);
      dataError = "Perubahan kelompok tidak dapat disimpan di browser ini. Periksa ruang penyimpanan, lalu coba lagi.";
      renderGroups();
      return false;
    }
    groups = nextGroups;
    dataError = "";
    renderGroups();
    return true;
  }

  function updateParticipantsAndGroups() {
    try {
      participants = readParticipants();
      const existingGroups = groups;
      groups = readGroups();
      if (groups.some((group, index) => group.memberIds.length !== existingGroups[index]?.memberIds.length)) {
        persistGroups(groups);
      }
      dataError = "";
    } catch (error) {
      dataError = "Data peserta atau kelompok tidak dapat dibaca. Pengelolaan dihentikan sementara untuk melindungi data yang tersimpan.";
      console.error("Could not load group or participant data from localStorage.", error);
    }
    renderGroups();
  }

  function displayGroupCard(group) {
    const color = groupColors[group.color];
    const members = getGroupMembers(group);
    const full = members.length >= group.capacity;
    const divisionCounts = new Map();
    members.forEach((participant) => divisionCounts.set(participant.division, (divisionCounts.get(participant.division) || 0) + 1));
    const memberNames = members.length
      ? members.slice(0, 4).map((participant) => `<li title="${escapeHtml(participant.fullName)}">${escapeHtml(participant.fullName)}</li>`).join("")
      : `<li class="group-no-members">Belum ada anggota</li>`;
    const extraMembers = members.length > 4 ? `<li class="group-extra-members">+${members.length - 4} anggota lainnya</li>` : "";
    const divisions = [...divisionCounts.entries()].map(([division, count]) =>
      `<span class="group-division-chip">${escapeHtml(division)} <b>${count}</b></span>`
    ).join("");

    return `
      <article class="group-card group-color-${group.color}" style="--group-accent:${color.accent};--group-pale:${color.pale}" data-group-id="${escapeHtml(group.id)}">
        <div class="group-card-top">
          <span class="group-color-mark" aria-hidden="true">✿</span>
          <span class="group-capacity-badge${full ? " is-full" : ""}">${members.length}/${group.capacity} anggota${full ? " · Penuh" : ""}</span>
        </div>
        <h3>${escapeHtml(group.name)}</h3>
        <p class="group-card-id">ID KELOMPOK <span>${escapeHtml(group.id)}</span></p>
        <p class="group-card-description">${group.description ? escapeHtml(group.description) : "Kelompok kecil yang siap bertumbuh bersama."}</p>
        <div class="group-capacity-track" role="progressbar" aria-label="Kapasitas kelompok ${escapeHtml(group.name)}" aria-valuemin="0" aria-valuemax="${group.capacity}" aria-valuenow="${members.length}">
          <span style="width:${Math.min(100, members.length / group.capacity * 100)}%"></span>
        </div>
        <div class="group-roster-heading"><strong>Anggota</strong><span>${members.length} / ${group.capacity}</span></div>
        <ul class="group-member-preview">${memberNames}${extraMembers}</ul>
        <div class="group-division-summary">${divisions || `<span class="group-no-divisions">Komposisi divisi akan muncul setelah anggota ditambahkan.</span>`}</div>
        <div class="group-card-actions">
          <button type="button" class="group-action group-action-view" data-group-action="view" data-group-id="${escapeHtml(group.id)}">Lihat kelompok</button>
          <button type="button" class="group-action group-action-manage" data-group-action="manage" data-group-id="${escapeHtml(group.id)}">Atur anggota</button>
          <button type="button" class="group-action group-action-edit" data-group-action="edit" data-group-id="${escapeHtml(group.id)}" aria-label="Ubah ${escapeHtml(group.name)}">Ubah</button>
          <button type="button" class="group-action group-action-delete" data-group-action="delete" data-group-id="${escapeHtml(group.id)}" aria-label="Hapus ${escapeHtml(group.name)}">Hapus</button>
        </div>
      </article>
    `;
  }

  function getVisibleGroups() {
    const term = normalizeText(groupSearch.value);
    return groups.filter((group) => {
      const members = getGroupMembers(group);
      const matchesSearch = !term || normalizeText(group.name).includes(term) ||
        members.some((participant) => normalizeText(participant.fullName).includes(term));
      const matchesSize = matchesSizeFilter(members.length, sizeFilter.value);
      const matchesDivision = !divisionFilter.value || members.some((participant) => participant.division === divisionFilter.value);
      const isFull = members.length >= group.capacity;
      const matchesCapacity = !capacityFilter.value ||
        (capacityFilter.value === "full" ? isFull : !isFull);
      return matchesSearch && matchesSize && matchesDivision && matchesCapacity;
    });
  }

  function matchesSizeFilter(memberCount, size) {
    if (!size) return true;
    if (size === "empty") return memberCount === 0;
    if (size === "small") return memberCount >= 1 && memberCount <= 3;
    if (size === "medium") return memberCount >= 4 && memberCount <= 6;
    return memberCount >= 7;
  }

  function renderGroupSummary() {
    const assignedCount = getAssignedIds().size;
    const average = groups.length ? (assignedCount / groups.length).toFixed(1).replace(/\.0$/, "") : "0";
    const statistics = [
      { title: "Jumlah kelompok", value: dataError ? "—" : groups.length, icon: "❀", color: "pink" },
      { title: "Peserta dalam kelompok", value: dataError ? "—" : assignedCount, icon: "♧", color: "green" },
      { title: "Peserta belum berkelompok", value: dataError ? "—" : participants.length - assignedCount, icon: "○", color: "blue" },
      { title: "Rata-rata anggota per kelompok", value: dataError ? "—" : average, icon: "✿", color: "yellow" }
    ];
    groupSummary.innerHTML = statistics.map((statistic) => `
      <article class="group-summary-card group-summary-${statistic.color}">
        <span class="group-summary-icon" aria-hidden="true">${statistic.icon}</span>
        <div><p>${statistic.title}</p><strong>${statistic.value}</strong></div>
      </article>
    `).join("");
    if (overviewGroupTotal) overviewGroupTotal.textContent = dataError ? "—" : String(groups.length);
  }

  function renderDivisionOptions() {
    const currentValue = divisionFilter.value;
    const divisions = [...new Set(participants.map((participant) => participant.division))]
      .sort((left, right) =>       left.localeCompare(right, "id", { sensitivity: "base" }));
    divisionFilter.innerHTML = `<option value="">Semua divisi</option>${divisions.map((division) =>
      `<option value="${escapeHtml(division)}">${escapeHtml(division)}</option>`
    ).join("")}`;
    divisionFilter.value = divisions.includes(currentValue) ? currentValue : "";
  }

  function renderUnassigned() {
    if (dataError) {
      unassignedCount.textContent = "—";
      unassignedList.innerHTML = "";
      unassignedEmpty.hidden = true;
      return;
    }
    const unassigned = getUnassignedParticipants().sort((left, right) =>
      left.fullName.localeCompare(right.fullName, "id", { sensitivity: "base" }));
    unassignedCount.textContent = `${unassigned.length} peserta`;
    unassignedEmpty.hidden = unassigned.length > 0;
    unassignedList.innerHTML = unassigned.slice(0, 12).map((participant) => `
      <article class="unassigned-participant">
        <span class="unassigned-avatar" aria-hidden="true">${escapeHtml(participant.fullName.charAt(0).toLocaleUpperCase("en-US"))}</span>
        <span><strong>${escapeHtml(participant.fullName)}</strong><small>${escapeHtml(participant.division)}</small></span>
      </article>
    `).join("");
    if (unassigned.length > 12) {
      unassignedList.insertAdjacentHTML("beforeend", `<p class="unassigned-more">dan ${unassigned.length - 12} peserta lainnya belum berkelompok.</p>`);
    }
  }

  function renderGroups() {
    groupStorageError.hidden = !dataError;
    groupStorageError.textContent = dataError;
    createGroupButton.disabled = Boolean(dataError);
    renderGroupSummary();
    renderDivisionOptions();
    renderUnassigned();

    groupsEmptyState.hidden = dataError || groups.length > 0;
    const visibleGroups = getVisibleGroups();
    groupsNoResults.hidden = dataError || groups.length === 0 || visibleGroups.length > 0;
    groupGrid.hidden = dataError || visibleGroups.length === 0;
    groupGrid.innerHTML = dataError ? "" : visibleGroups.map(displayGroupCard).join("");

    if (activeGroupId && groupMembersDialog.open) renderMemberManager();
  }

  function clearFormError() {
    groupFormFeedback.textContent = "";
    groupNameInput.removeAttribute("aria-invalid");
    groupDescriptionInput.removeAttribute("aria-invalid");
    groupCapacityInput.removeAttribute("aria-invalid");
  }

  function openGroupForm(groupId = "") {
    if (dataError) return;
    groupForm.reset();
    clearFormError();
    editingGroupId = groupId;
    groupFormTitle.textContent = groupId ? "Ubah Kelompok" : "Buat Kelompok";
    groupCapacityInput.value = "6";

    if (groupId) {
      const group = groups.find((entry) => entry.id === groupId);
      if (!group) return notify("Kelompok tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
      groupNameInput.value = group.name;
      groupDescriptionInput.value = group.description;
      groupCapacityInput.value = String(group.capacity);
      const colorRadio = groupForm.querySelector(`input[name="color"][value="${group.color}"]`);
      if (colorRadio) colorRadio.checked = true;
    } else {
      groupForm.querySelector('input[name="color"][value="green"]').checked = true;
    }

    groupFormDialog.showModal();
    window.setTimeout(() => groupNameInput.focus(), 0);
  }

  function notify(message) {
    if (typeof window.showBloonsDashboardToast === "function") window.showBloonsDashboardToast(message);
  }

  function groupFormIsValid() {
    clearFormError();
    const name = groupNameInput.value.trim();
    const capacity = Number(groupCapacityInput.value);
    const color = groupForm.querySelector('input[name="color"]:checked')?.value || "";
    const errors = [];
    if (!name) errors.push({ input: groupNameInput, message: "Masukkan nama kelompok." });
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
      errors.push({ input: groupCapacityInput, message: "Jumlah anggota maksimal harus berupa bilangan bulat antara 1 dan 100." });
    }
    if (!groupColors[color]) errors.push({ input: groupForm.querySelector('input[name="color"]'), message: "Pilih warna kelompok." });

    const existing = groups.find((group) => group.id === editingGroupId);
    if (existing && capacity < getGroupMembers(existing).length) {
      errors.push({ input: groupCapacityInput, message: `Kelompok ini sudah memiliki ${getGroupMembers(existing).length} anggota. Kapasitas tidak boleh lebih kecil dari jumlah tersebut.` });
    }
    if (errors.length) {
      errors.forEach((error) => error.input?.setAttribute("aria-invalid", "true"));
      groupFormFeedback.textContent = errors.map((error) => error.message).join(" ");
      errors[0].input?.focus();
      return false;
    }
    return true;
  }

  groupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (dataError || !groupFormIsValid()) return;

    const existing = groups.find((group) => group.id === editingGroupId);
    let id = existing ? existing.id : makeId();
    if (!existing) {
      while (groups.some((group) => group.id === id)) id = makeId();
    }
    const now = new Date().toISOString();
    const updatedGroup = {
      id,
      name: groupNameInput.value.trim(),
      description: groupDescriptionInput.value.trim(),
      color: groupForm.querySelector('input[name="color"]:checked').value,
      capacity: Number(groupCapacityInput.value),
      memberIds: existing ? existing.memberIds : [],
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };
    const nextGroups = existing
      ? groups.map((group) => group.id === existing.id ? updatedGroup : group)
      : [...groups, updatedGroup];

    if (saveAndRender(nextGroups)) {
      groupFormDialog.close();
      notify(existing ? "Data kelompok berhasil diperbarui." : "Kelompok baru berhasil dibuat.");
    }
  });

  function openGroupView(groupId) {
    const group = groups.find((entry) => entry.id === groupId);
    if (!group) return notify("Kelompok tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
    const members = getGroupMembers(group).sort((left, right) =>
      left.fullName.localeCompare(right.fullName, "id", { sensitivity: "base" }));
    const divisionCounts = new Map();
    members.forEach((participant) => divisionCounts.set(participant.division, (divisionCounts.get(participant.division) || 0) + 1));
    const color = groupColors[group.color];
    groupViewTitle.textContent = group.name;

    const divisionSummary = divisionCounts.size
      ? [...divisionCounts.entries()].map(([division, count], index) =>
        `<span class="group-composition-chip group-composition-${index % 4}"><b>${count}</b> ${escapeHtml(division)}</span>`
      ).join("")
      : `<p class="group-view-empty">Belum ada komposisi divisi. Tambahkan anggota untuk melihat rinciannya.</p>`;
    const roster = members.length
      ? members.map((participant) => `
        <li class="group-view-member">
          <span class="unassigned-avatar" aria-hidden="true">${escapeHtml(participant.fullName.charAt(0).toLocaleUpperCase("en-US"))}</span>
          <span><strong>${escapeHtml(participant.fullName)}</strong><small>${escapeHtml(participant.division)}</small></span>
        </li>
      `).join("")
      : `<li class="group-view-empty">Kelompok ini belum memiliki anggota.</li>`;

    groupViewContent.innerHTML = `
      <div class="group-view-banner" style="--group-accent:${color.accent};--group-pale:${color.pale}">
        <span class="group-color-mark" aria-hidden="true">✿</span>
        <div><p>ID KELOMPOK <span>${escapeHtml(group.id)}</span></p><strong>${members.length} / ${group.capacity} anggota</strong></div>
      </div>
      ${group.description ? `<p class="group-view-description">${escapeHtml(group.description)}</p>` : ""}
      <section class="group-composition">
        <h3>Komposisi divisi <span>${members.length} anggota</span></h3>
        <div class="group-composition-list">${divisionSummary}</div>
      </section>
      <section class="group-view-roster">
        <h3>Anggota <span>${members.length}</span></h3>
        <ul>${roster}</ul>
      </section>
    `;
    groupViewDialog.showModal();
  }

  function openDeleteDialog(groupId) {
    const group = groups.find((entry) => entry.id === groupId);
    if (!group) return notify("Kelompok tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
    pendingDeleteGroupId = groupId;
    groupDeleteName.textContent = group.name;
    groupDeleteFeedback.textContent = "";
    groupDeleteDialog.showModal();
  }

  groupConfirmDelete.addEventListener("click", () => {
    const group = groups.find((entry) => entry.id === pendingDeleteGroupId);
    if (!group) {
      groupDeleteFeedback.textContent = "Kelompok tidak ditemukan. Muat ulang halaman, lalu coba lagi.";
      return;
    }
    const nextGroups = groups.filter((entry) => entry.id !== group.id);
    if (saveAndRender(nextGroups)) {
      pendingDeleteGroupId = "";
      groupDeleteDialog.close();
      notify(`Kelompok "${group.name}" berhasil dihapus. Pesertanya kini belum tergabung dalam kelompok.`);
    }
  });

  function selectedGroup() {
    return groups.find((group) => group.id === activeGroupId);
  }

  function getUnassignedForActiveGroup() {
    const searchTerm = normalizeText(groupUnassignedSearch.value);
    return getUnassignedParticipants()
      .filter((participant) => !searchTerm || normalizeText(participant.fullName).includes(searchTerm) ||
        normalizeText(participant.division).includes(searchTerm))
      .sort((left, right) => left.fullName.localeCompare(right.fullName, "id", { sensitivity: "base" }));
  }

  function getTransferCandidates(group) {
    const searchTerm = normalizeText(groupTransferSearch.value);
    const assignedToOtherGroups = groups
      .filter((entry) => entry.id !== group.id)
      .flatMap((entry) => entry.memberIds.map((participantId) => ({
        group: entry,
        participant: getParticipantsById().get(participantId)
      })))
      .filter((entry) => entry.participant);
    return assignedToOtherGroups.filter(({ group: sourceGroup, participant }) =>
      !searchTerm || normalizeText(participant.fullName).includes(searchTerm) ||
      normalizeText(participant.division).includes(searchTerm) ||
      normalizeText(sourceGroup.name).includes(searchTerm)
    ).sort((left, right) => left.participant.fullName.localeCompare(right.participant.fullName, "id", { sensitivity: "base" }));
  }

  function renderMemberManager() {
    const group = selectedGroup();
    if (!group) {
      if (groupMembersDialog.open) groupMembersDialog.close();
      return;
    }
    const members = getGroupMembers(group).sort((left, right) =>
      left.fullName.localeCompare(right.fullName, "id", { sensitivity: "base" }));
    const unassigned = getUnassignedForActiveGroup();
    const full = members.length >= group.capacity;
    groupMembersTitle.textContent = `Atur Anggota · ${group.name}`;
    groupMembersCapacity.textContent = full
      ? `${members.length}/${group.capacity} anggota · Kelompok ini penuh. Hapus anggota sebelum menambah atau memindahkan peserta ke sini.`
      : `${members.length}/${group.capacity} anggota · Tersedia ${group.capacity - members.length} tempat.`;
    groupMembersCapacity.classList.toggle("is-full", full);
    groupUnassignedCount.textContent = String(unassigned.length);
    groupCurrentCount.textContent = String(members.length);
    groupUnassignedOptions.innerHTML = unassigned.length
      ? unassigned.map((participant) => `
        <label class="group-member-option">
          <input type="checkbox" value="${escapeHtml(participant.id)}"${full ? " disabled" : ""}>
          <span><strong>${escapeHtml(participant.fullName)}</strong><small>${escapeHtml(participant.division)}</small></span>
        </label>
      `).join("")
      : `<p class="group-member-list-empty">Tidak ada peserta belum berkelompok yang sesuai dengan pencarian ini.</p>`;
    groupCurrentMembers.innerHTML = members.length
      ? members.map((participant) => {
        const otherGroups = groups.filter((entry) => entry.id !== group.id && entry.memberIds.length < entry.capacity);
        const destinationOptions = otherGroups.map((entry) =>
          `<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.name)}</option>`
        ).join("");
        return `
          <article class="group-current-member" data-participant-id="${escapeHtml(participant.id)}">
            <span><strong>${escapeHtml(participant.fullName)}</strong><small>${escapeHtml(participant.division)}</small></span>
            <div class="group-current-member-actions">
              <select aria-label="Pindahkan ${escapeHtml(participant.fullName)} ke kelompok lain"${otherGroups.length ? "" : " disabled"}>
                <option value="">Pindahkan ke…</option>${destinationOptions}
              </select>
              <button type="button" class="group-member-remove" data-remove-member="${escapeHtml(participant.id)}">Keluarkan</button>
            </div>
          </article>
        `;
      }).join("")
      : `<p class="group-member-list-empty">Kelompok ini belum memiliki anggota.</p>`;

    const candidates = getTransferCandidates(group);
    groupTransferList.innerHTML = candidates.length
      ? candidates.map(({ group: sourceGroup, participant }) => `
        <article class="group-transfer-member">
          <span><strong>${escapeHtml(participant.fullName)}</strong><small>${escapeHtml(participant.division)} · dari ${escapeHtml(sourceGroup.name)}</small></span>
          <button type="button" class="group-member-move" data-move-member="${escapeHtml(participant.id)}" data-source-group="${escapeHtml(sourceGroup.id)}"${full ? " disabled" : ""}>Pindahkan ke sini</button>
        </article>
      `).join("")
      : `<p class="group-member-list-empty">Tidak ada anggota dari kelompok lain yang sesuai dengan pencarian ini.</p>`;
    document.querySelector("#group-add-members").disabled = full || unassigned.length === 0;
  }

  function openMembersDialog(groupId) {
    if (dataError) return;
    if (!groups.some((group) => group.id === groupId)) return notify("Kelompok tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
    activeGroupId = groupId;
    groupMembersFeedback.textContent = "";
    groupUnassignedSearch.value = "";
    groupTransferSearch.value = "";
    renderMemberManager();
    groupMembersDialog.showModal();
  }

  function updateMembership(groupId, participantId, action, destinationGroupId = "") {
    const sourceGroup = groups.find((group) => group.id === groupId);
    const participant = participants.find((entry) => entry.id === participantId);
    if (!sourceGroup || !participant) {
      groupMembersFeedback.textContent = "Kelompok atau peserta tidak ditemukan. Muat ulang halaman, lalu coba lagi.";
      return false;
    }
    const sourceIds = new Set(sourceGroup.memberIds);
    const assignedIds = getAssignedIds();
    const targetGroup = destinationGroupId
      ? groups.find((group) => group.id === destinationGroupId)
      : sourceGroup;

    if (action === "add" && (assignedIds.has(participantId) || sourceIds.has(participantId))) {
      groupMembersFeedback.textContent = "Peserta ini sudah tergabung dalam kelompok.";
      return false;
    }
    if (action === "move" && (!assignedIds.has(participantId) || sourceGroup.id === targetGroup?.id)) {
      groupMembersFeedback.textContent = "Peserta ini tidak dapat dipindahkan dari kelompok yang dipilih.";
      return false;
    }
    if (action === "move" && (!targetGroup || !groups.some((group) => group.id === targetGroup.id))) {
      groupMembersFeedback.textContent = "Pilih kelompok tujuan yang valid.";
      return false;
    }
    if (action !== "remove" && !targetGroup) {
      groupMembersFeedback.textContent = "Pilih kelompok tujuan yang valid.";
      return false;
    }

    const destinationMemberIds = action === "move"
      ? targetGroup.memberIds
      : sourceGroup.memberIds;
    const alreadyThere = action === "move"
      ? destinationMemberIds.includes(participantId)
      : sourceIds.has(participantId);
    if (action !== "remove" && !alreadyThere && destinationMemberIds.length >= targetGroup.capacity) {
      groupMembersFeedback.textContent = `Kelompok "${targetGroup.name}" penuh (${targetGroup.memberIds.length}/${targetGroup.capacity}). Tambah kapasitas atau kosongkan satu tempat terlebih dahulu.`;
      return false;
    }

    const now = new Date().toISOString();
    const nextGroups = groups.map((group) => {
      let nextMemberIds = group.memberIds;
      if (action === "add" && group.id === sourceGroup.id) {
        nextMemberIds = [...group.memberIds, participantId];
      } else if (action === "remove" && group.id === sourceGroup.id) {
        nextMemberIds = group.memberIds.filter((id) => id !== participantId);
      } else if (action === "move" && group.id === sourceGroup.id) {
        nextMemberIds = group.memberIds.filter((id) => id !== participantId);
      } else if (action === "move" && group.id === targetGroup.id) {
        nextMemberIds = [...group.memberIds, participantId];
      }
      return nextMemberIds === group.memberIds ? group : { ...group, memberIds: nextMemberIds, updatedAt: now };
    });

    if (!saveAndRender(nextGroups)) {
      groupMembersFeedback.textContent = dataError;
      return false;
    }
    groupMembersFeedback.textContent = action === "remove"
      ? `${participant.fullName} kini belum tergabung dalam kelompok.`
      : action === "move"
        ? `${participant.fullName} berhasil dipindahkan ke kelompok "${targetGroup.name}".`
        : `${participant.fullName} berhasil ditambahkan ke kelompok "${sourceGroup.name}".`;
    renderMemberManager();
    return true;
  }

  groupGrid.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-group-action]");
    if (!actionButton) return;
    const { groupAction, groupId } = actionButton.dataset;
    if (groupAction === "view") openGroupView(groupId);
    if (groupAction === "edit") openGroupForm(groupId);
    if (groupAction === "delete") openDeleteDialog(groupId);
    if (groupAction === "manage") openMembersDialog(groupId);
  });

  document.querySelector("#group-add-members").addEventListener("click", () => {
    const group = selectedGroup();
    if (!group) return;
    const selectedIds = [...groupUnassignedOptions.querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
    if (!selectedIds.length) {
      groupMembersFeedback.textContent = "Pilih setidaknya satu peserta yang belum berkelompok.";
      return;
    }
    if (group.memberIds.length + selectedIds.length > group.capacity) {
      groupMembersFeedback.textContent = `Kelompok ini hanya dapat menampung ${Math.max(0, group.capacity - group.memberIds.length)} peserta tambahan.`;
      return;
    }
    let updated = true;
    for (const participantId of selectedIds) {
      updated = updateMembership(group.id, participantId, "add") && updated;
      if (!updated) break;
    }
  });

  groupCurrentMembers.addEventListener("click", (event) => {
    const removeButton = event.target.closest("[data-remove-member]");
    if (!removeButton) return;
    updateMembership(activeGroupId, removeButton.dataset.removeMember, "remove");
  });

  groupCurrentMembers.addEventListener("change", (event) => {
    const destinationSelect = event.target.closest("select");
    if (!destinationSelect || !destinationSelect.value) return;
    const participantId = destinationSelect.closest(".group-current-member").dataset.participantId;
    updateMembership(activeGroupId, participantId, "move", destinationSelect.value);
  });

  groupTransferList.addEventListener("click", (event) => {
    const moveButton = event.target.closest("[data-move-member]");
    if (!moveButton) return;
    updateMembership(moveButton.dataset.sourceGroup, moveButton.dataset.moveMember, "move", activeGroupId);
  });

  groupSearch.addEventListener("input", renderGroups);
  sizeFilter.addEventListener("change", renderGroups);
  divisionFilter.addEventListener("change", renderGroups);
  capacityFilter.addEventListener("change", renderGroups);
  groupUnassignedSearch.addEventListener("input", renderMemberManager);
  groupTransferSearch.addEventListener("input", renderMemberManager);

  groupForm.addEventListener("input", (event) => {
    event.target.removeAttribute("aria-invalid");
    groupFormFeedback.textContent = "";
  });
  groupForm.addEventListener("change", (event) => {
    if (event.target.name === "color") groupFormFeedback.textContent = "";
  });

  document.querySelectorAll("[data-close-group-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  createGroupButton.addEventListener("click", () => openGroupForm());
  groupMembersDialog.addEventListener("close", () => {
    activeGroupId = "";
    groupMembersFeedback.textContent = "";
  });

  window.addEventListener("storage", (event) => {
    if (event.key === participantStorageKey || event.key === groupStorageKey) {
      updateParticipantsAndGroups();
    }
  });
  document.addEventListener("bloons:participants-changed", updateParticipantsAndGroups);

  try {
    participants = readParticipants();
    groups = readGroups();
    const validParticipantIds = new Set(participants.map((participant) => participant.id));
    const normalizedGroups = groups.map((group) => ({
      ...group,
      memberIds: group.memberIds.filter((participantId) => validParticipantIds.has(participantId))
    }));
    if (normalizedGroups.some((group, index) => group.memberIds.length !== groups[index].memberIds.length)) {
      persistGroups(normalizedGroups);
      groups = normalizedGroups;
    }
  } catch (error) {
    dataError = "Data peserta atau kelompok tidak dapat dibaca. Pengelolaan dihentikan sementara untuk melindungi data yang tersimpan.";
    console.error("Could not load group or participant data from localStorage.", error);
  }
  renderGroups();
})();

// Module: mission-management.js
"use strict";

(() => {
  const storageKey = "bloons.missions.v1";
  const missionsView = document.querySelector("#missions-view");
  if (!missionsView) return;

  const missionGrid = document.querySelector("#mission-config-grid");
  const storageError = document.querySelector("#mission-storage-error");
  const editorDialog = document.querySelector("#mission-edit-dialog");
  const editorForm = document.querySelector("#mission-edit-form");
  const editorTitle = document.querySelector("#mission-edit-title");
  const fixedRule = document.querySelector("#mission-fixed-rule");
  const formFeedback = document.querySelector("#mission-form-feedback");
  const resetButton = document.querySelector("#mission-reset-button");
  const overviewMissionTotal = document.querySelector("#overview-mission-total");
  const fields = {
    title: editorForm && editorForm.elements.namedItem("title"),
    subtitle: editorForm && editorForm.elements.namedItem("subtitle"),
    description: editorForm && editorForm.elements.namedItem("description"),
    objective: editorForm && editorForm.elements.namedItem("objective"),
    participantInstructions: editorForm && editorForm.elements.namedItem("participantInstructions"),
    questionPrompt: editorForm && editorForm.elements.namedItem("questionPrompt"),
    status: editorForm && editorForm.elements.namedItem("status"),
    displayOrder: editorForm && editorForm.elements.namedItem("displayOrder")
  };
  const missionIdentity = {
    "mission-01": { number: "01", rule: "Identitas misi tetap: peserta saling mengenal dalam kelompok awal yang telah ditentukan." },
    "mission-02": { number: "02", rule: "Identitas misi tetap: temukan companion, verifikasi PIN, unggah foto, dan dapatkan persetujuan companion." }
  };
  const defaultMissions = [
    {
      id: "mission-01",
      displayOrder: 1,
      title: "GETTING TO KNOW YOU",
      subtitle: "Know Your Garden",
      description: "Kenali teman-teman yang tergabung dalam kelompok kebunmu.",
      objective: "Peserta saling mengenal anggota kelompok awal yang telah ditentukan panitia.",
      participantInstructions: "Temui kelompok awalmu yang terdiri atas sekitar 5–6 peserta dari divisi yang berbeda. Bergantianlah menanyakan nama lengkap, tempat lahir, dan tanggal lahir setiap anggota kelompok.",
      questionPrompt: "Apa nama lengkap, tempat lahir, dan tanggal lahir setiap anggota kelompokmu?",
      status: "active"
    },
    {
      id: "mission-02",
      displayOrder: 2,
      title: "FIND YOUR COMPANION",
      subtitle: "Meet Your Companion",
      description: "Temukan companion yang telah ditentukan untukmu dan verifikasi PIN miliknya.",
      objective: "Setiap peserta memiliki satu companion dari kelompok awal yang berbeda.",
      participantInstructions: "Temui companion yang telah ditentukan untukmu dan mintalah PIN peserta miliknya secara langsung. Masukkan PIN tersebut di situs web untuk diperiksa.",
      questionPrompt: "PIN apa yang tercantum pada kartu peserta companion-mu?",
      status: "active"
    }
  ];
  const coreMissionIds = new Set(defaultMissions.map((mission) => mission.id));
  let missions = [];
  let editingMissionId = "";

  if (!missionGrid || !storageError || !editorDialog || !editorForm || !editorTitle ||
    !fixedRule || !formFeedback || !resetButton ||
    Object.values(fields).some((field) => !field)) {
    throw new Error("Mission Management markup is incomplete.");
  }

  function validateMissions(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.missions) ||
      value.missions.filter((mission) => mission && mission.id !== "mission-03").length < 2) {
      throw new Error("Mission settings use an unsupported format.");
    }

    const ids = new Set();
    const orders = new Set();
    const normalized = value.missions.filter((mission) => mission && mission.id !== "mission-03").map((mission, index) => {
      if (!mission || typeof mission !== "object" || Array.isArray(mission) ||
        typeof mission.id !== "string" || !coreMissionIds.has(mission.id) ||
        !Number.isInteger(mission.displayOrder) || mission.displayOrder < 1 ||
        mission.displayOrder > defaultMissions.length ||
        !["active", "inactive"].includes(mission.status)) {
        throw new Error(`Mission record ${index + 1} contains invalid data.`);
      }
      if (ids.has(mission.id) || orders.has(mission.displayOrder)) {
        throw new Error("Mission settings contain a duplicate ID or display order.");
      }
      ids.add(mission.id);
      orders.add(mission.displayOrder);

      const textFields = [
        "title",
        "subtitle",
        "description",
        "objective",
        "participantInstructions",
        "questionPrompt"
      ];
      if (textFields.some((field) => typeof mission[field] !== "string" || !mission[field].trim())) {
        throw new Error(`Mission "${mission.id}" is missing required text.`);
      }

      return {
        id: mission.id,
        displayOrder: mission.displayOrder,
        title: mission.title.trim(),
        subtitle: mission.subtitle.trim(),
        description: mission.description.trim(),
        objective: mission.objective.trim(),
        participantInstructions: mission.participantInstructions.trim(),
        questionPrompt: mission.questionPrompt.trim(),
        status: mission.status
      };
    });

    if (ids.size !== coreMissionIds.size) {
      throw new Error("Mission settings must contain all three core missions.");
    }
    return normalized.sort((first, second) => first.displayOrder - second.displayOrder);
  }

  function persistMissions(nextMissions) {
    const normalized = validateMissions({ schemaVersion: 1, missions: nextMissions });
    localStorage.setItem(storageKey, JSON.stringify({
      schemaVersion: 1,
      missions: normalized
    }));
    missions = normalized;
    renderMissions();
  }

  function loadMissions() {
    const savedValue = localStorage.getItem(storageKey);
    if (savedValue === null) {
      const defaults = validateMissions({ schemaVersion: 1, missions: defaultMissions });
      localStorage.setItem(storageKey, JSON.stringify({
        schemaVersion: 1,
        missions: defaults
      }));
      return defaults;
    }
    return validateMissions(JSON.parse(savedValue));
  }

  function createTextElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function renderMissions() {
    missionGrid.replaceChildren();
    missions.forEach((mission) => {
      const identity = missionIdentity[mission.id];
      const card = document.createElement("article");
      card.className = "mission-config-card";

      const top = document.createElement("div");
      top.className = "mission-config-top";
      top.append(
        createTextElement("span", "mission-number-pill", `MISSION ${identity.number}`),
        createTextElement("span", `mission-status-pill is-${mission.status}`, mission.status === "active" ? "Aktif" : "Tidak aktif")
      );

      const order = createTextElement("p", "mission-display-order", `Urutan tampilan ${String(mission.displayOrder).padStart(2, "0")}`);
      const title = createTextElement("h3", "", mission.title);
      const subtitle = createTextElement("p", "mission-config-subtitle", mission.subtitle);
      const description = createTextElement("p", "mission-config-description", mission.description);
      const actions = document.createElement("div");
      actions.className = "mission-config-actions";
      const editButton = createTextElement("button", "button button-yellow mission-edit-button", "Edit misi");
      editButton.type = "button";
      editButton.dataset.editMission = mission.id;
      actions.append(editButton);

      card.append(top, order, title, subtitle, description, actions);
      missionGrid.append(card);
    });

    if (overviewMissionTotal) {
      overviewMissionTotal.textContent = String(missions.filter((mission) => mission.status === "active").length);
    }
  }

  function showStorageError(message) {
    storageError.textContent = message;
    storageError.hidden = false;
    missionGrid.replaceChildren(
      createTextElement("p", "mission-empty-error", "Pengaturan misi tidak tersedia. Tidak ada perubahan yang dilakukan.")
    );
    if (overviewMissionTotal) overviewMissionTotal.textContent = "—";
    console.error("Could not load or save BLOOMS mission settings.", message);
  }

  function showFeedback(message, isError) {
    formFeedback.textContent = message;
    formFeedback.classList.toggle("is-error", Boolean(isError));
  }

  function openEditor(missionId) {
    const mission = missions.find((entry) => entry.id === missionId);
    if (!mission) return;

    editingMissionId = mission.id;
    editorTitle.textContent = `Edit Mission ${missionIdentity[mission.id].number}`;
    fixedRule.textContent = missionIdentity[mission.id].rule;
    fields.title.value = mission.title;
    fields.subtitle.value = mission.subtitle;
    fields.description.value = mission.description;
    fields.objective.value = mission.objective;
    fields.participantInstructions.value = mission.participantInstructions;
    fields.questionPrompt.value = mission.questionPrompt;
    fields.status.value = mission.status;
    fields.displayOrder.value = String(mission.displayOrder);
    showFeedback("", false);
    editorDialog.showModal();
  }

  function closeEditor() {
    if (editorDialog.open) editorDialog.close();
    editingMissionId = "";
    showFeedback("", false);
  }

  function buildNextMission(missionId, changes, targetOrder) {
    const current = missions.find((mission) => mission.id === missionId);
    if (!current) throw new Error("Misi tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
    const next = missions.map((mission) => ({ ...mission }));
    const edited = next.find((mission) => mission.id === missionId);
    const previousOrder = current.displayOrder;
    const otherAtTarget = next.find((mission) =>
      mission.id !== missionId && mission.displayOrder === targetOrder
    );

    if (otherAtTarget) otherAtTarget.displayOrder = previousOrder;
    Object.assign(edited, changes, { displayOrder: targetOrder });
    return next;
  }

  missionGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-edit-mission]");
    if (button) openEditor(button.dataset.editMission);
  });

  editorForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!editorForm.reportValidity()) return;

    const changes = {
      title: fields.title.value.trim(),
      subtitle: fields.subtitle.value.trim(),
      description: fields.description.value.trim(),
      objective: fields.objective.value.trim(),
      participantInstructions: fields.participantInstructions.value.trim(),
      questionPrompt: fields.questionPrompt.value.trim(),
      status: fields.status.value
    };
    if (Object.values(changes).some((value) => !value)) {
      showFeedback("Lengkapi semua kolom wajib sebelum menyimpan.", true);
      return;
    }

    try {
      const next = buildNextMission(editingMissionId, changes, Number(fields.displayOrder.value));
      persistMissions(next);
      closeEditor();
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast("Perubahan misi berhasil disimpan di browser ini.");
      }
    } catch (error) {
      console.error("Could not save mission changes.", error);
      showFeedback("Perubahan tidak dapat disimpan. Periksa penyimpanan browser, lalu coba lagi.", true);
    }
  });

  document.querySelectorAll("[data-close-mission-dialog]").forEach((button) => {
    button.addEventListener("click", closeEditor);
  });
  editorDialog.addEventListener("close", () => {
    editingMissionId = "";
    showFeedback("", false);
  });

  resetButton.addEventListener("click", () => {
    const defaultMission = defaultMissions.find((mission) => mission.id === editingMissionId);
    const current = missions.find((mission) => mission.id === editingMissionId);
    const resetMissionId = editingMissionId;
    if (!defaultMission || !current) {
      showFeedback("Misi tidak ditemukan. Muat ulang halaman, lalu coba lagi.", true);
      return;
    }
    if (!window.confirm(`Kembalikan Mission ${missionIdentity[resetMissionId].number} ke pengaturan awal?`)) return;

    try {
      const resetMission = { ...defaultMission };
      const next = buildNextMission(resetMissionId, resetMission, defaultMission.displayOrder);
      persistMissions(next);
      closeEditor();
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast(`Pengaturan awal Mission ${missionIdentity[resetMissionId].number} berhasil dipulihkan.`);
      }
    } catch (error) {
      console.error("Could not reset mission settings.", error);
      showFeedback("Pengaturan misi tidak dapat dipulihkan. Periksa penyimpanan browser, lalu coba lagi.", true);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey) return;
    try {
      missions = loadMissions();
      storageError.hidden = true;
      renderMissions();
    } catch (error) {
      showStorageError("Pengaturan misi tidak dapat dibaca dan tidak diubah.");
    }
  });

  try {
    missions = loadMissions();
    renderMissions();
  } catch (error) {
    showStorageError("Pengaturan misi tidak dapat dibaca dan tidak diubah.");
  }
})();

// Module: companion-assignment.js
"use strict";

(() => {
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const assignmentStorageKey = "bloons.companion-assignments.v1";
  const assignmentView = document.querySelector("#companion-assignments-view");
  if (!assignmentView) return;

  const storageError = document.querySelector("#companion-storage-error");
  const summary = document.querySelector("#companion-summary");
  const reviewAlert = document.querySelector("#companion-review-alert");
  const reviewCopy = document.querySelector("#companion-review-copy");
  const orphanList = document.querySelector("#companion-orphan-list");
  const searchInput = document.querySelector("#companion-search");
  const groupFilter = document.querySelector("#companion-group-filter");
  const divisionFilter = document.querySelector("#companion-division-filter");
  const statusFilter = document.querySelector("#companion-status-filter");
  const emptyState = document.querySelector("#companion-empty-state");
  const noResultsState = document.querySelector("#companion-no-results");
  const tableScroll = document.querySelector("#companion-table-scroll");
  const assignmentRows = document.querySelector("#companion-assignment-rows");
  const generateButton = document.querySelector("#companion-generate-button");
  const assignmentDialog = document.querySelector("#companion-assignment-dialog");
  const assignmentForm = document.querySelector("#companion-assignment-form");
  const assignmentDialogTitle = document.querySelector("#companion-assignment-dialog-title");
  const sourceName = document.querySelector("#companion-source-name");
  const sourceGroup = document.querySelector("#companion-source-group");
  const sourceDivision = document.querySelector("#companion-source-division");
  const targetSelect = document.querySelector("#companion-target-select");
  const targetHelp = document.querySelector("#companion-target-help");
  const assignmentFeedback = document.querySelector("#companion-form-feedback");
  const saveAssignmentButton = document.querySelector("#companion-save-button");
  const autoDialog = document.querySelector("#companion-auto-dialog");
  const autoForm = document.querySelector("#companion-auto-form");
  const autoWarning = document.querySelector("#companion-auto-warning");
  const autoFeedback = document.querySelector("#companion-auto-feedback");
  const autoResult = document.querySelector("#companion-auto-result");
  const autoResultCopy = document.querySelector("#companion-auto-result-copy");
  const autoUnassigned = document.querySelector("#companion-auto-unassigned");
  const autoDistribution = document.querySelector("#companion-auto-distribution");
  const autoResultClose = document.querySelector("#companion-result-close");
  const summaryFields = {
    participants: "companion-total-participants",
    assigned: "companion-assigned-participants",
    unassigned: "companion-unassigned-participants",
    assignmentCount: "companion-total-assignments",
    completeness: "companion-assignment-completeness",
    completenessNote: "companion-completeness-note"
  };
  const summaryElements = Object.fromEntries(Object.entries(summaryFields).map(([key, id]) => [
    key,
    document.getElementById(id)
  ]));

  if (!storageError || !summary || !reviewAlert || !reviewCopy || !orphanList ||
    !searchInput || !groupFilter || !divisionFilter || !statusFilter ||
    !emptyState || !noResultsState || !tableScroll || !assignmentRows || !generateButton ||
    !assignmentDialog || !assignmentForm || !assignmentDialogTitle || !sourceName ||
    !sourceGroup || !sourceDivision || !targetSelect || !targetHelp || !assignmentFeedback ||
    !saveAssignmentButton || !autoDialog || !autoForm || !autoWarning || !autoFeedback ||
    !autoResult || !autoResultCopy || !autoUnassigned || !autoDistribution || !autoResultClose ||
    Object.values(summaryElements).some((element) => !element)) {
    throw new Error("Companion Assignment markup is incomplete.");
  }

  let model = null;
  let editingParticipantId = "";
  let loadError = "";

  function readParticipants() {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
      throw new Error("Participant storage uses an unsupported format.");
    }

    const ids = new Set();
    return parsed.participants.map((participant, index) => {
      if (!participant || typeof participant !== "object" || Array.isArray(participant) ||
        typeof participant.id !== "string" || !/^[\w-]{1,100}$/.test(participant.id) ||
        typeof participant.fullName !== "string" || !participant.fullName.trim() ||
        typeof participant.division !== "string" || !participant.division.trim() ||
        !["active", "inactive"].includes(participant.status)) {
        throw new Error(`Participant record ${index + 1} is invalid.`);
      }
      if (ids.has(participant.id)) throw new Error("Participant storage contains duplicate IDs.");
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        division: participant.division.trim(),
        status: participant.status
      };
    });
  }

  function readGroups(participants) {
    const savedValue = localStorage.getItem(groupStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.groups)) {
      throw new Error("Group storage uses an unsupported format.");
    }

    const participantIds = new Set(participants.map((participant) => participant.id));
    const groupIds = new Set();
    const memberIds = new Set();
    return parsed.groups.map((group, index) => {
      if (!group || typeof group !== "object" || Array.isArray(group) ||
        typeof group.id !== "string" || !group.id.trim() ||
        typeof group.name !== "string" || !group.name.trim() ||
        typeof group.description !== "string" ||
        typeof group.color !== "string" ||
        !["pink", "yellow", "green", "blue"].includes(group.color) ||
        !Number.isInteger(group.capacity) || group.capacity < 1 ||
        !Array.isArray(group.memberIds)) {
        throw new Error(`Group record ${index + 1} is invalid.`);
      }
      if (groupIds.has(group.id)) throw new Error("Group storage contains duplicate IDs.");
      groupIds.add(group.id);

      group.memberIds.forEach((participantId) => {
        if (typeof participantId !== "string" || !participantIds.has(participantId)) {
          throw new Error(`Group "${group.name}" refers to a missing participant.`);
        }
        if (memberIds.has(participantId)) {
          throw new Error("A participant is assigned to more than one group.");
        }
        memberIds.add(participantId);
      });

      if (group.memberIds.length > group.capacity) {
        throw new Error(`Group "${group.name}" exceeds its saved capacity.`);
      }
      return {
        id: group.id,
        name: group.name.trim(),
        color: group.color,
        memberIds: [...group.memberIds]
      };
    });
  }

  function normalizeAssignments(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.assignments)) {
      throw new Error("Companion assignment storage uses an unsupported format.");
    }

    const ids = new Set();
    const participantIds = new Set();
    const pairs = new Set();
    return value.assignments.map((assignment, index) => {
      if (!assignment || typeof assignment !== "object" || Array.isArray(assignment) ||
        typeof assignment.id !== "string" || !assignment.id.trim() ||
        typeof assignment.participantId !== "string" || !assignment.participantId.trim() ||
        typeof assignment.targetParticipantId !== "string" || !assignment.targetParticipantId.trim() ||
        typeof assignment.createdAt !== "string" || !Number.isFinite(Date.parse(assignment.createdAt)) ||
        typeof assignment.updatedAt !== "string" || !Number.isFinite(Date.parse(assignment.updatedAt)) ||
        !["assigned", "needs-review"].includes(assignment.status) ||
        !(assignment.lockedAt === null ||
          (typeof assignment.lockedAt === "string" && Number.isFinite(Date.parse(assignment.lockedAt))))) {
        throw new Error(`Companion assignment record ${index + 1} is invalid.`);
      }
      if (ids.has(assignment.id)) throw new Error("Companion assignments contain duplicate IDs.");
      if (participantIds.has(assignment.participantId)) {
        throw new Error("A participant has more than one companion assignment.");
      }
      const pair = `${assignment.participantId}\u0000${assignment.targetParticipantId}`;
      if (pairs.has(pair)) throw new Error("Companion assignments contain a duplicate participant-target pair.");
      ids.add(assignment.id);
      participantIds.add(assignment.participantId);
      pairs.add(pair);
      return {
        id: assignment.id,
        participantId: assignment.participantId,
        targetParticipantId: assignment.targetParticipantId,
        createdAt: assignment.createdAt,
        updatedAt: assignment.updatedAt,
        status: assignment.status,
        lockedAt: assignment.lockedAt
      };
    });
  }

  function readAssignments() {
    const savedValue = localStorage.getItem(assignmentStorageKey);
    if (savedValue === null) {
      const initialValue = JSON.stringify({ schemaVersion: 1, assignments: [] });
      localStorage.setItem(assignmentStorageKey, initialValue);
      return [];
    }
    return normalizeAssignments(JSON.parse(savedValue));
  }

  function saveAssignments(assignments) {
    const normalized = normalizeAssignments({ schemaVersion: 1, assignments });
    localStorage.setItem(assignmentStorageKey, JSON.stringify({
      schemaVersion: 1,
      assignments: normalized
    }));
    document.dispatchEvent(new CustomEvent("bloons:companion-assignments-changed"));
    return normalized;
  }

  function getDataSnapshot() {
    return JSON.stringify([
      localStorage.getItem(participantStorageKey),
      localStorage.getItem(groupStorageKey),
      localStorage.getItem(assignmentStorageKey)
    ]);
  }

  function createIndexes(participants, groups) {
    const participantById = new Map(participants.map((participant) => [participant.id, participant]));
    const groupById = new Map(groups.map((group) => [group.id, group]));
    const groupByParticipantId = new Map();
    groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        groupByParticipantId.set(participantId, group);
      });
    });
    return { participantById, groupById, groupByParticipantId };
  }

  function getAssignmentIssue(assignment, indexes) {
    const participant = indexes.participantById.get(assignment.participantId);
    const target = indexes.participantById.get(assignment.targetParticipantId);
    if (!participant) return "Data peserta yang ditentukan tidak tersedia.";
    if (!target) return "Data companion tidak tersedia.";
    if (participant.id === target.id) return "Peserta tidak dapat menjadi companion bagi dirinya sendiri.";
    if (participant.status !== "active") return "Status peserta yang ditentukan tidak aktif.";
    if (target.status !== "active") return "Status companion tidak aktif.";
    const participantGroup = indexes.groupByParticipantId.get(participant.id);
    const targetGroup = indexes.groupByParticipantId.get(target.id);
    if (!participantGroup) return "Peserta yang ditentukan tidak lagi tergabung dalam kelompok awal.";
    if (!targetGroup) return "Companion tidak lagi tergabung dalam kelompok awal.";
    if (participantGroup.id === targetGroup.id) return "Kedua peserta kini tergabung dalam kelompok awal yang sama.";
    return "";
  }

  function loadModel() {
    const participants = readParticipants();
    const groups = readGroups(participants);
    const indexes = createIndexes(participants, groups);
    const assignments = readAssignments();
    return { participants, groups, assignments, ...indexes };
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `cmp-${window.crypto.randomUUID()}`;
    }
    return `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  function randomNumber() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const value = new Uint32Array(1);
      window.crypto.getRandomValues(value);
      return value[0] / 0x100000000;
    }
    return Math.random();
  }

  function shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(randomNumber() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }

  function createTextElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function getAssignmentForParticipant(participantId) {
    return model.assignments.find((assignment) => assignment.participantId === participantId) || null;
  }

  function getAssignmentState(assignment) {
    if (!assignment) return { value: "unassigned", reason: "" };
    const issue = getAssignmentIssue(assignment, model);
    if (issue || assignment.status === "needs-review") {
      return {
        value: "needs-review",
        reason: issue || "Penentuan ini ditandai dan perlu dikonfirmasi admin."
      };
    }
    return { value: "assigned", reason: "" };
  }

  function isCurrentlyValid(assignment) {
    return Boolean(assignment && assignment.status === "assigned" &&
      !getAssignmentIssue(assignment, model));
  }

  function updateFilterOptions(select, options, placeholder) {
    const currentValue = select.value;
    const fragment = document.createDocumentFragment();
    const placeholderOption = createTextElement("option", "", placeholder);
    placeholderOption.value = "";
    fragment.append(placeholderOption);
    options.forEach((option) => {
      const element = createTextElement("option", "", option.label);
      element.value = option.value;
      fragment.append(element);
    });
    select.replaceChildren(fragment);
    if ([...select.options].some((option) => option.value === currentValue)) {
      select.value = currentValue;
    }
  }

  function renderFilters() {
    const groupOptions = model.groups
      .map((group) => ({ value: group.id, label: group.name }))
      .sort((first, second) => first.label.localeCompare(second.label));
    groupOptions.unshift({ value: "__unassigned__", label: "Belum memiliki kelompok awal" });
    updateFilterOptions(groupFilter, groupOptions, "Semua kelompok");
    const divisions = [...new Set(model.participants.map((participant) => participant.division))]
      .sort((first, second) => first.localeCompare(second))
      .map((division) => ({ value: division, label: division }));
    updateFilterOptions(divisionFilter, divisions, "Semua divisi");
  }

  function renderSummary() {
    const participantIdsWithAssignments = new Set(model.assignments
      .filter((assignment) => model.participantById.has(assignment.participantId))
      .map((assignment) => assignment.participantId));
    const eligible = model.participants.filter((participant) =>
      participant.status === "active" && model.groupByParticipantId.has(participant.id)
    );
    const validAssignments = eligible.filter((participant) =>
      isCurrentlyValid(getAssignmentForParticipant(participant.id))
    ).length;
    const reviewCount = model.assignments.filter((assignment) =>
      getAssignmentState(assignment).value === "needs-review"
    ).length;
    const orphanCount = model.assignments.filter((assignment) =>
      !model.participantById.has(assignment.participantId)
    ).length;
    const assignedCount = participantIdsWithAssignments.size;
    const unassignedCount = model.participants.length - assignedCount;

    summaryElements.participants.textContent = String(model.participants.length);
    summaryElements.assigned.textContent = String(assignedCount);
    summaryElements.unassigned.textContent = String(unassignedCount);
    summaryElements.assignmentCount.textContent = String(model.assignments.length);
    if (!model.participants.length) {
      summaryElements.completeness.textContent = "Belum dimulai";
      summaryElements.completenessNote.textContent = "Tambahkan peserta dan kelompok awal terlebih dahulu.";
    } else if (!eligible.length) {
      summaryElements.completeness.textContent = "Belum siap";
      summaryElements.completenessNote.textContent = "Belum ada peserta aktif yang tergabung dalam kelompok awal.";
    } else {
      summaryElements.completeness.textContent = validAssignments === eligible.length && !reviewCount
        ? "Lengkap"
        : reviewCount ? "Perlu ditinjau" : "Sedang berjalan";
      summaryElements.completenessNote.textContent =
        `${validAssignments} dari ${eligible.length} peserta yang memenuhi syarat memiliki companion yang sesuai.`;
    }
    summaryElements.completeness.closest(".companion-summary-card")
      .classList.toggle("is-attention", Boolean(reviewCount || orphanCount || unassignedCount));
  }

  function renderReviewAlert() {
    const reviewAssignments = model.assignments.filter((assignment) =>
      getAssignmentState(assignment).value === "needs-review"
    );
    const orphanAssignments = reviewAssignments.filter((assignment) =>
      !model.participantById.has(assignment.participantId)
    );
    const knownReviewCount = reviewAssignments.length - orphanAssignments.length;
    reviewCopy.textContent = `${knownReviewCount} penentuan mungkin tidak lagi memenuhi ketentuan peserta, status aktif, atau kelompok. ${orphanAssignments.length} penentuan tanpa data peserta tetap disimpan.`;
    orphanList.replaceChildren();
    orphanAssignments.forEach((assignment) => {
      const item = document.createElement("li");
      item.append(createTextElement("span", "", `Penentuan ${assignment.id} merujuk ke peserta yang sudah tidak tersedia.`));
      if (assignment.lockedAt) {
        item.append(createTextElement("span", "companion-lock-note", "Penentuan terkunci dan tidak dapat dihapus."));
      } else {
        const removeButton = createTextElement("button", "companion-orphan-remove", "Hapus penentuan tanpa peserta");
        removeButton.type = "button";
        removeButton.dataset.removeOrphan = assignment.id;
        item.append(removeButton);
      }
      orphanList.append(item);
    });
    reviewAlert.hidden = reviewAssignments.length === 0;
  }

  function getFilteredParticipants() {
    const query = searchInput.value.trim().toLocaleLowerCase("id-ID");
    const groupValue = groupFilter.value;
    const divisionValue = divisionFilter.value;
    const statusValue = statusFilter.value;
    return [...model.participants]
      .sort((first, second) => first.fullName.localeCompare(second.fullName))
      .filter((participant) => {
        const group = model.groupByParticipantId.get(participant.id);
        const assignment = getAssignmentForParticipant(participant.id);
        const target = assignment && model.participantById.get(assignment.targetParticipantId);
        const state = getAssignmentState(assignment).value;
        const matchesQuery = !query ||
          participant.fullName.toLocaleLowerCase("id-ID").includes(query) ||
          (target && target.fullName.toLocaleLowerCase("id-ID").includes(query));
        const matchesGroup = !groupValue ||
          (groupValue === "__unassigned__" ? !group : group && group.id === groupValue);
        const matchesDivision = !divisionValue || participant.division === divisionValue;
        const matchesStatus = !statusValue || state === statusValue;
        return matchesQuery && matchesGroup && matchesDivision && matchesStatus;
      });
  }

  function appendActionButton(container, action, participantId, label, disabled) {
    const button = createTextElement("button", "companion-row-action", label);
    button.type = "button";
    button.dataset.companionAction = action;
    button.dataset.participantId = participantId;
    button.disabled = Boolean(disabled);
    container.append(button);
  }

  function renderRows() {
    assignmentRows.replaceChildren();
    if (!model || loadError) {
      emptyState.hidden = true;
      noResultsState.hidden = true;
      tableScroll.hidden = true;
      return;
    }
    const participants = getFilteredParticipants();
    participants.forEach((participant, index) => {
      const assignment = getAssignmentForParticipant(participant.id);
      const target = assignment && model.participantById.get(assignment.targetParticipantId);
      const participantGroup = model.groupByParticipantId.get(participant.id);
      const targetGroup = target && model.groupByParticipantId.get(target.id);
      const state = getAssignmentState(assignment);
      const row = document.createElement("tr");
      row.classList.toggle("is-unassigned", state.value === "unassigned");
      row.classList.toggle("is-needs-review", state.value === "needs-review");
      const values = [
        String(index + 1),
        participant.fullName,
        participantGroup ? participantGroup.name : "Belum memiliki kelompok awal",
        participant.division,
        assignment ? target ? target.fullName : "Peserta tidak ditemukan" : "—",
        assignment ? targetGroup ? targetGroup.name : "Kelompok tidak tersedia" : "—",
        assignment && target ? target.division : "—"
      ];
      values.forEach((value, valueIndex) => {
        const cell = document.createElement("td");
        if (valueIndex === 0) cell.className = "companion-row-number";
        cell.textContent = value;
        row.append(cell);
      });

      const statusCell = document.createElement("td");
      const status = createTextElement(
        "span",
        `companion-status-badge is-${state.value}`,
        state.value === "needs-review" ? "Perlu ditinjau" :
          state.value === "assigned" ? "Sudah ditentukan" : "Belum ditentukan"
      );
      if (state.reason) status.title = state.reason;
      statusCell.append(status);
      if (assignment && assignment.lockedAt) {
        statusCell.append(createTextElement("small", "companion-locked-label", "Terkunci"));
      }
      row.append(statusCell);

      const actionsCell = document.createElement("td");
      actionsCell.className = "companion-actions-cell";
      const isLocked = Boolean(assignment && assignment.lockedAt);
      appendActionButton(actionsCell, assignment ? "edit" : "assign", participant.id,
        assignment ? "Ubah" : "Tentukan", isLocked);
      if (assignment) appendActionButton(actionsCell, "remove", participant.id, "Hapus", isLocked);
      row.append(actionsCell);
      assignmentRows.append(row);
    });

    const hasParticipants = model.participants.length > 0;
    emptyState.hidden = hasParticipants;
    noResultsState.hidden = !hasParticipants || participants.length > 0;
    tableScroll.hidden = !hasParticipants || participants.length === 0;
  }

  function render() {
    loadError = "";
    storageError.hidden = true;
    renderFilters();
    renderSummary();
    renderReviewAlert();
    renderRows();
  }

  function showStorageError(error) {
    loadError = "Data peserta, kelompok, atau penentuan companion tidak dapat dibaca. Perubahan dihentikan sementara untuk melindungi data.";
    storageError.textContent = loadError;
    storageError.hidden = false;
    console.error("Could not load companion assignment data.", error);
    generateButton.disabled = true;
    assignmentRows.replaceChildren();
    tableScroll.hidden = true;
    reviewAlert.hidden = true;
    Object.values(summaryElements).forEach((element) => {
      element.textContent = "—";
    });
  }

  function refresh() {
    try {
      model = loadModel();
      generateButton.disabled = false;
      render();
    } catch (error) {
      showStorageError(error);
    }
  }

  function getEligibleTargets(participant, currentModel) {
    const participantGroup = currentModel.groupByParticipantId.get(participant.id);
    if (participant.status !== "active" || !participantGroup) return [];
    return currentModel.participants.filter((target) => {
      const targetGroup = currentModel.groupByParticipantId.get(target.id);
      return target.id !== participant.id && target.status === "active" &&
        targetGroup && targetGroup.id !== participantGroup.id;
    });
  }

  function setAssignmentFeedback(message, isError) {
    assignmentFeedback.textContent = message;
    assignmentFeedback.classList.toggle("is-error", Boolean(isError));
  }

  function openAssignmentDialog(participantId) {
    if (loadError) return;
    try {
      model = loadModel();
    } catch (error) {
      showStorageError(error);
      return;
    }
    const participant = model.participantById.get(participantId);
    if (!participant) return;
    const assignment = getAssignmentForParticipant(participant.id);
    const participantGroup = model.groupByParticipantId.get(participant.id);
    const candidates = getEligibleTargets(participant, model);
    editingParticipantId = participant.id;
    assignmentDialogTitle.textContent = assignment ? "Ubah Penentuan Companion" : "Tentukan Companion";
    sourceName.textContent = participant.fullName;
    sourceGroup.textContent = participantGroup
      ? `Kelompok awal: ${participantGroup.name}`
      : "Kelompok awal: belum ditentukan";
    sourceDivision.textContent = `Divisi: ${participant.division}`;
    targetSelect.replaceChildren(createTextElement("option", "", "Pilih companion yang memenuhi syarat"));
    candidates
      .sort((first, second) => first.fullName.localeCompare(second.fullName, "id"))
      .forEach((candidate) => {
        const candidateGroup = model.groupByParticipantId.get(candidate.id);
        const option = createTextElement(
          "option",
          "",
          `${candidate.fullName} · ${candidateGroup.name} · ${candidate.division}`
        );
        option.value = candidate.id;
        targetSelect.append(option);
      });
    if (assignment && candidates.some((candidate) => candidate.id === assignment.targetParticipantId)) {
      targetSelect.value = assignment.targetParticipantId;
    }

    const locked = Boolean(assignment && assignment.lockedAt);
    targetSelect.disabled = locked || !candidates.length;
    saveAssignmentButton.disabled = locked || !candidates.length;
    if (locked) {
      targetHelp.textContent = "Penentuan ini terkunci dan tidak dapat diubah.";
      setAssignmentFeedback("Companion ini terkunci untuk rangkaian perjalanan saat ini.", true);
    } else if (participant.status !== "active") {
      targetHelp.textContent = "Hanya peserta aktif yang dapat memiliki companion.";
      setAssignmentFeedback("Aktifkan status peserta ini sebelum menentukan companion.", true);
    } else if (!participantGroup) {
      targetHelp.textContent = "Masukkan peserta ini ke kelompok awal terlebih dahulu.";
      setAssignmentFeedback("Peserta harus tergabung dalam kelompok sebelum companion dapat ditentukan.", true);
    } else if (!candidates.length) {
      targetHelp.textContent = "Belum ada peserta aktif dari kelompok awal yang berbeda.";
      setAssignmentFeedback("Belum ada companion yang memenuhi syarat dari kelompok lain.", true);
    } else {
      targetHelp.textContent = "Hanya peserta aktif dari kelompok awal yang berbeda yang memenuhi syarat.";
      setAssignmentFeedback("", false);
    }
    assignmentDialog.showModal();
  }

  function validateManualAssignment(participant, target, indexes) {
    if (!participant || !indexes.participantById.has(participant.id)) {
      return "Peserta yang dipilih tidak ditemukan.";
    }
    if (!target || !indexes.participantById.has(target.id)) {
      return "Pilih companion yang valid dari daftar.";
    }
    if (participant.id === target.id) return "Peserta tidak dapat menjadi companion bagi dirinya sendiri.";
    if (participant.status !== "active" || target.status !== "active") {
      return "Kedua peserta harus berstatus aktif.";
    }
    const participantGroup = indexes.groupByParticipantId.get(participant.id);
    const targetGroup = indexes.groupByParticipantId.get(target.id);
    if (!participantGroup || !targetGroup) return "Kedua peserta harus tergabung dalam kelompok awal.";
    if (participantGroup.id === targetGroup.id) {
      return "Companion-mu harus berasal dari kelompok awal yang berbeda.";
    }
    return "";
  }

  function closeAssignmentDialog() {
    if (assignmentDialog.open) assignmentDialog.close();
    editingParticipantId = "";
    setAssignmentFeedback("", false);
  }

  assignmentForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!assignmentForm.reportValidity() || loadError) return;
    const targetParticipantId = targetSelect.value;
    if (!targetParticipantId) {
      setAssignmentFeedback("Pilih satu companion yang memenuhi syarat sebelum menyimpan.", true);
      return;
    }

    try {
      model = loadModel();
      const participant = model.participantById.get(editingParticipantId);
      const target = model.participantById.get(targetParticipantId);
      const existing = getAssignmentForParticipant(editingParticipantId);
      if (existing && existing.lockedAt) {
        setAssignmentFeedback("Penentuan ini terkunci dan tidak dapat diubah.", true);
        return;
      }
      const issue = validateManualAssignment(participant, target, model);
      if (issue) {
        setAssignmentFeedback(issue, true);
        return;
      }
      const targetLabel = `${target.fullName} (${model.groupByParticipantId.get(target.id).name})`;
      const actionLabel = existing ? "Ubah" : "Tentukan";
      const snapshot = getDataSnapshot();
      if (!window.confirm(`${actionLabel} companion untuk ${participant.fullName} menjadi ${targetLabel}?`)) return;
      if (getDataSnapshot() !== snapshot) {
        const participantIdToReopen = editingParticipantId;
        model = loadModel();
        render();
        assignmentDialog.addEventListener("close", () => {
          openAssignmentDialog(participantIdToReopen);
          setAssignmentFeedback("Data peserta atau kelompok berubah di tab lain. Periksa pilihan terbaru sebelum menyimpan.", true);
        }, { once: true });
        assignmentDialog.close();
        return;
      }

      const now = new Date().toISOString();
      const nextAssignment = {
        id: existing ? existing.id : makeId(),
        participantId: participant.id,
        targetParticipantId: target.id,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
        status: "assigned",
        lockedAt: existing ? existing.lockedAt : null
      };
      const nextAssignments = existing
        ? model.assignments.map((assignment) =>
          assignment.participantId === participant.id ? nextAssignment : assignment
        )
        : [...model.assignments, nextAssignment];
      model.assignments = saveAssignments(nextAssignments);
      closeAssignmentDialog();
      render();
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast(existing ? "Penentuan companion berhasil diperbarui." : "Companion berhasil ditentukan.");
      }
    } catch (error) {
      console.error("Could not save companion assignment.", error);
      setAssignmentFeedback("Penentuan tidak dapat disimpan. Periksa penyimpanan browser, lalu coba lagi.", true);
    }
  });

  function removeAssignment(assignment, reason) {
    if (loadError || !assignment || assignment.lockedAt) return;
    const participant = model.participantById.get(assignment.participantId);
    const label = participant ? participant.fullName : "peserta yang sudah tidak tersedia";
    try {
      const snapshot = getDataSnapshot();
      if (!window.confirm(`Hapus penentuan companion untuk ${label}${reason ? ` (${reason})` : ""}? Data peserta dan kelompok tidak akan berubah.`)) return;
      if (getDataSnapshot() !== snapshot) {
        refresh();
        return;
      }
      const currentAssignment = model.assignments.find((entry) => entry.id === assignment.id);
      if (!currentAssignment || currentAssignment.updatedAt !== assignment.updatedAt) {
        refresh();
        return;
      }
      model.assignments = saveAssignments(model.assignments.filter((entry) => entry.id !== assignment.id));
      render();
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast("Penentuan companion berhasil dihapus. Data peserta tetap tersimpan.");
      }
    } catch (error) {
      console.error("Could not remove companion assignment.", error);
      storageError.textContent = "Penentuan tidak dapat dihapus. Periksa penyimpanan browser, lalu coba lagi.";
      storageError.hidden = false;
    }
  }

  assignmentRows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-companion-action]");
    if (!button || button.disabled) return;
    const participantId = button.dataset.participantId;
    if (button.dataset.companionAction === "assign" || button.dataset.companionAction === "edit") {
      openAssignmentDialog(participantId);
      return;
    }
    if (button.dataset.companionAction === "remove") {
      const assignment = getAssignmentForParticipant(participantId);
      if (assignment) removeAssignment(assignment, "admin requested removal");
    }
  });

  orphanList.addEventListener("click", (event) => {
    if (loadError || !model) return;
    const button = event.target.closest("[data-remove-orphan]");
    if (!button) return;
    const assignment = model.assignments.find((entry) => entry.id === button.dataset.removeOrphan);
    if (assignment) removeAssignment(assignment, "source participant record is missing");
  });

  function getEligibleSources(currentModel) {
    return currentModel.participants.filter((participant) =>
      participant.status === "active" && currentModel.groupByParticipantId.has(participant.id)
    );
  }

  function createAutomaticPlan(currentModel, mode) {
    const currentAssignments = currentModel.assignments;
    const lockedAssignments = currentAssignments.filter((assignment) => assignment.lockedAt);
    const fixedAssignments = mode === "fill-unassigned" ? currentAssignments : lockedAssignments;
    const fixedSourceIds = new Set(fixedAssignments.map((assignment) => assignment.participantId));
    const sources = getEligibleSources(currentModel)
      .filter((participant) => !fixedSourceIds.has(participant.id));
    if (!sources.length) {
      return {
        ok: false,
        reason: mode === "fill-unassigned"
          ? "Semua peserta yang memenuhi syarat sudah memiliki companion atau belum ada peserta aktif dalam kelompok awal."
          : "Tidak ada peserta yang memenuhi syarat untuk ditentukan companion-nya."
      };
    }

    const targets = getEligibleSources(currentModel);
    const candidateMap = new Map(sources.map((participant) => [
      participant.id,
      getEligibleTargets(participant, currentModel)
    ]));
    const blockedSources = sources.filter((participant) => candidateMap.get(participant.id).length === 0);
    if (blockedSources.length) {
      const names = blockedSources.map((participant) => participant.fullName).join(", ");
      return {
        ok: false,
        reason: `Tidak ada companion yang sesuai dari kelompok berbeda untuk ${names}. Tidak ada penentuan yang dibuat. Tambahkan peserta aktif ke kelompok awal lain terlebih dahulu.`
      };
    }

    const incomingCounts = new Map(targets.map((target) => [target.id, 0]));
    const targetGroupCounts = new Map(currentModel.groups.map((group) => [group.id, 0]));
    fixedAssignments.forEach((assignment) => {
      const source = currentModel.participantById.get(assignment.participantId);
      const target = currentModel.participantById.get(assignment.targetParticipantId);
      if (!source || !target || getAssignmentIssue(assignment, currentModel)) return;
      incomingCounts.set(target.id, (incomingCounts.get(target.id) || 0) + 1);
      const group = currentModel.groupByParticipantId.get(target.id);
      targetGroupCounts.set(group.id, (targetGroupCounts.get(group.id) || 0) + 1);
    });

    const orderedSources = shuffle(sources).sort((first, second) =>
      candidateMap.get(first.id).length - candidateMap.get(second.id).length
    );
    const generated = [];
    orderedSources.forEach((source) => {
      let candidates = candidateMap.get(source.id);
      const lowestIncoming = candidates.reduce((lowest, target) =>
        Math.min(lowest, incomingCounts.get(target.id) || 0), Number.POSITIVE_INFINITY);
      candidates = candidates.filter((target) => (incomingCounts.get(target.id) || 0) === lowestIncoming);
      const diverseCandidates = candidates.filter((target) =>
        target.division.toLocaleLowerCase("id-ID") !== source.division.toLocaleLowerCase("id-ID")
      );
      if (diverseCandidates.length) candidates = diverseCandidates;
      const lowestGroupLoad = candidates.reduce((lowest, target) =>
        Math.min(lowest, targetGroupCounts.get(currentModel.groupByParticipantId.get(target.id).id) || 0),
      Number.POSITIVE_INFINITY);
      candidates = candidates.filter((target) =>
        (targetGroupCounts.get(currentModel.groupByParticipantId.get(target.id).id) || 0) === lowestGroupLoad
      );
      const target = candidates[Math.floor(randomNumber() * candidates.length)];
      const now = new Date().toISOString();
      generated.push({
        id: makeId(),
        participantId: source.id,
        targetParticipantId: target.id,
        createdAt: now,
        updatedAt: now,
        status: "assigned",
        lockedAt: null
      });
      incomingCounts.set(target.id, (incomingCounts.get(target.id) || 0) + 1);
      const groupId = currentModel.groupByParticipantId.get(target.id).id;
      targetGroupCounts.set(groupId, (targetGroupCounts.get(groupId) || 0) + 1);
    });

    return {
      ok: true,
      generated,
      nextAssignments: [...fixedAssignments, ...generated],
      fixedCount: fixedAssignments.length
    };
  }

  function updateAutoWarning() {
    const mode = new FormData(autoForm).get("generationMode");
    const lockedCount = model ? model.assignments.filter((assignment) => assignment.lockedAt).length : 0;
    if (mode === "regenerate-unlocked") {
      autoWarning.textContent = `Semua penentuan yang tidak terkunci akan diganti setelah dua kali konfirmasi. ${lockedCount} penentuan terkunci akan dipertahankan.`;
      autoWarning.classList.add("is-destructive");
    } else {
      autoWarning.textContent = "Penentuan yang ada akan dipertahankan. Companion hanya akan ditentukan bagi peserta yang memenuhi syarat dan belum memilikinya.";
      autoWarning.classList.remove("is-destructive");
    }
  }

  function openAutomaticDialog() {
    if (loadError) return;
    try {
      model = loadModel();
    } catch (error) {
      showStorageError(error);
      return;
    }
    autoForm.reset();
    autoFeedback.textContent = "";
    autoFeedback.classList.remove("is-error");
    updateAutoWarning();
    autoDialog.showModal();
  }

  function describeUnassigned(participant) {
    if (participant.status !== "active") return "inactive";
    if (!model.groupByParticipantId.has(participant.id)) return "needs a starting group";
    const assignment = getAssignmentForParticipant(participant.id);
    const state = getAssignmentState(assignment);
    if (state.value === "needs-review") return `needs review: ${state.reason}`;
    if (!assignment) return "no assignment";
    return "";
  }

  function renderAutomaticResult(generatedCount, mode, note) {
    autoUnassigned.replaceChildren();
    autoDistribution.replaceChildren();
    const missing = model.participants
      .map((participant) => ({ participant, reason: describeUnassigned(participant) }))
      .filter((entry) => entry.reason);
    const activeGroupCount = new Set(getEligibleSources(model)
      .map((participant) => model.groupByParticipantId.get(participant.id).id)).size;
    const groupConstraintNote = activeGroupCount === 2
      ? " Hanya ada dua kelompok aktif, sehingga peserta dari setiap kelompok hanya dapat memiliki companion dari kelompok lainnya."
      : "";
    autoResultCopy.textContent = note ||
      `${generatedCount} penentuan berhasil dibuat${mode === "regenerate-unlocked" ? " dengan mempertahankan data yang terkunci" : " tanpa mengubah penentuan yang sudah ada"}. ${missing.length} peserta belum memiliki companion yang sesuai.${groupConstraintNote}`;
    if (!missing.length) {
      autoUnassigned.append(createTextElement("li", "", "Tidak ada — semua peserta sudah memiliki companion yang sesuai."));
    } else {
      missing.forEach(({ participant, reason }) => {
        autoUnassigned.append(createTextElement("li", "", `${participant.fullName} — ${reason}`));
      });
    }

    const counts = new Map(model.participants.map((participant) => [participant.id, 0]));
    model.assignments.forEach((assignment) => {
      if (counts.has(assignment.targetParticipantId)) {
        counts.set(assignment.targetParticipantId, counts.get(assignment.targetParticipantId) + 1);
      }
    });
    const targets = getEligibleSources(model)
      .sort((first, second) => {
        const firstGroup = model.groupByParticipantId.get(first.id).name;
        const secondGroup = model.groupByParticipantId.get(second.id).name;
        return firstGroup.localeCompare(secondGroup) || first.fullName.localeCompare(second.fullName);
      });
    if (!targets.length) {
      autoDistribution.append(createTextElement("li", "", "Belum ada peserta aktif dalam kelompok yang dapat menjadi companion."));
    } else {
      targets.forEach((target) => {
        const group = model.groupByParticipantId.get(target.id);
        autoDistribution.append(createTextElement(
          "li",
          "",
          `${target.fullName} · ${group.name} · ${target.division}: ${counts.get(target.id) || 0}`
        ));
      });
    }
    autoResult.hidden = false;
  }

  autoForm.addEventListener("change", (event) => {
    if (event.target.name === "generationMode") updateAutoWarning();
  });
  autoForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (loadError) return;
    const mode = new FormData(autoForm).get("generationMode");
    if (mode !== "fill-unassigned" && mode !== "regenerate-unlocked") return;
    if (mode === "regenerate-unlocked" &&
      !window.confirm("Perhatian: semua penentuan companion yang tidak terkunci, termasuk untuk peserta yang sudah tidak memenuhi syarat, akan diganti. Lanjutkan?")) {
      return;
    }

    let plan;
    try {
      model = loadModel();
      plan = createAutomaticPlan(model, mode);
    } catch (error) {
      console.error("Could not prepare automatic companion assignments.", error);
      autoFeedback.textContent = "Data penentuan tidak dapat dibaca. Tidak ada penentuan yang dibuat.";
      autoFeedback.classList.add("is-error");
      return;
    }
    if (!plan.ok) {
      autoFeedback.textContent = plan.reason;
      autoFeedback.classList.add("is-error");
      renderAutomaticResult(0, mode, `${plan.reason} Penentuan yang sudah ada tidak diubah.`);
      return;
    }
    if (!plan.generated.length) {
      autoFeedback.textContent = "Tidak ada peserta baru yang memenuhi syarat untuk ditentukan companion-nya.";
      autoFeedback.classList.remove("is-error");
      return;
    }
    const snapshot = getDataSnapshot();
    if (mode === "regenerate-unlocked" &&
      !window.confirm(`Konfirmasi pembaruan penuh: buat ${plan.generated.length} penentuan baru dan ganti semua penentuan yang tidak terkunci?`)) {
      return;
    }
    if (mode === "fill-unassigned" &&
      !window.confirm(`Tentukan ${plan.generated.length} companion baru untuk peserta yang belum memilikinya? Penentuan yang sudah ada tidak akan diubah.`)) {
      return;
    }

    try {
      if (getDataSnapshot() !== snapshot) {
        model = loadModel();
        render();
        autoFeedback.textContent = "Data peserta, kelompok, atau penentuan berubah di tab lain. Periksa halaman terbaru, lalu coba lagi.";
        autoFeedback.classList.add("is-error");
        return;
      }
      model.assignments = saveAssignments(plan.nextAssignments);
      render();
      autoDialog.close();
      renderAutomaticResult(plan.generated.length, mode, "");
      if (typeof window.showBloonsDashboardToast === "function") {
        window.showBloonsDashboardToast(`${plan.generated.length} companion assignment${plan.generated.length === 1 ? "" : "s"} generated.`);
      }
    } catch (error) {
      console.error("Could not save generated companion assignments.", error);
      autoFeedback.textContent = "Penentuan baru tidak dapat disimpan. Data yang sudah ada tetap tidak berubah.";
      autoFeedback.classList.add("is-error");
    }
  });

  generateButton.addEventListener("click", openAutomaticDialog);
  autoResultClose.addEventListener("click", () => {
    autoResult.hidden = true;
  });

  document.querySelectorAll("[data-close-companion-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      if (assignmentDialog.open) assignmentDialog.close();
    });
  });
  document.querySelectorAll("[data-close-companion-auto-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      if (autoDialog.open) autoDialog.close();
    });
  });
  assignmentDialog.addEventListener("close", () => {
    editingParticipantId = "";
    setAssignmentFeedback("", false);
  });
  searchInput.addEventListener("input", renderRows);
  groupFilter.addEventListener("change", renderRows);
  divisionFilter.addEventListener("change", renderRows);
  statusFilter.addEventListener("change", renderRows);

  window.addEventListener("storage", (event) => {
    if ([participantStorageKey, groupStorageKey, assignmentStorageKey].includes(event.key)) refresh();
  });
  document.addEventListener("bloons:participants-changed", refresh);
  document.addEventListener("bloons:groups-changed", refresh);

  refresh();
})();

// Module: mission-01.js
"use strict";

(() => {
  const storageKey = "bloons.mission-progress.v1";
  const missionId = "mission-01";
  const idPattern = /^[\w-]{1,100}$/;

  function isValidTimestamp(value) {
    return typeof value === "string" && Number.isFinite(Date.parse(value));
  }

  function validateProgress(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.progress)) {
      throw new Error("Format progres misi tidak dikenali.");
    }

    const progressIds = new Set();
    const participantMissions = new Set();
    return value.progress.map((record, index) => {
      if (!record || typeof record !== "object" || Array.isArray(record) ||
        typeof record.progressId !== "string" || !/^[\w-]{1,180}$/.test(record.progressId) ||
        typeof record.participantId !== "string" || !idPattern.test(record.participantId) ||
        typeof record.missionId !== "string" || !/^mission-\d{2}$/.test(record.missionId) ||
        !Array.isArray(record.identifiedMemberIds) ||
        !["in-progress", "completed"].includes(record.completionStatus) ||
        !isValidTimestamp(record.startedAt) ||
        !(record.completedAt === null || isValidTimestamp(record.completedAt)) ||
        !isValidTimestamp(record.updatedAt)) {
        throw new Error(`Catatan progres misi nomor ${index + 1} tidak valid.`);
      }

      const identifiedMemberIds = new Set();
      record.identifiedMemberIds.forEach((memberId) => {
        if (typeof memberId !== "string" || !idPattern.test(memberId) ||
          memberId === record.participantId || identifiedMemberIds.has(memberId)) {
          throw new Error(`Catatan progres misi nomor ${index + 1} memiliki ID anggota yang tidak valid.`);
        }
        identifiedMemberIds.add(memberId);
      });

      if ((record.completionStatus === "completed") !== Boolean(record.completedAt)) {
        throw new Error(`Status penyelesaian catatan progres misi nomor ${index + 1} tidak sesuai.`);
      }
      if (progressIds.has(record.progressId)) {
        throw new Error("Ada ID catatan progres misi yang tercatat lebih dari sekali.");
      }
      const participantMission = `${record.participantId}\u0000${record.missionId}`;
      if (participantMissions.has(participantMission)) {
        throw new Error("Progres peserta untuk misi yang sama tercatat lebih dari sekali.");
      }
      progressIds.add(record.progressId);
      participantMissions.add(participantMission);

      return {
        progressId: record.progressId,
        participantId: record.participantId,
        missionId: record.missionId,
        identifiedMemberIds: [...record.identifiedMemberIds],
        completionStatus: record.completionStatus,
        pinVerified: record.pinVerified === true,
        startedAt: record.startedAt,
        completedAt: record.completedAt,
        updatedAt: record.updatedAt
      };
    });
  }

  function readAll() {
    const savedValue = localStorage.getItem(storageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    return validateProgress(parsed);
  }

  function requireCurrentParticipant() {
    if (!window.BloonsParticipantAuth) {
      throw new Error("Data autentikasi peserta tidak tersedia.");
    }
    const participant = window.BloonsParticipantAuth.getCurrentParticipant();
    if (!participant) throw new Error("Sesi peserta sudah berakhir.");
    return participant;
  }

  function getCurrent() {
    const participant = requireCurrentParticipant();
    return readAll().find((record) =>
      record.participantId === participant.id && record.missionId === missionId
    ) || null;
  }

  function getForAdmin() {
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      throw new Error("Akses Garden Keeper diperlukan untuk meninjau progres misi.");
    }
    return readAll();
  }

  function saveCurrent(progress) {
    const participant = requireCurrentParticipant();
    if (!progress || !Array.isArray(progress.identifiedMemberIds) ||
      typeof progress.completed !== "boolean") {
      throw new Error("Pembaruan progres misi tidak valid.");
    }

    const identifiedMemberIds = [...new Set(progress.identifiedMemberIds)];
    if (identifiedMemberIds.some((memberId) =>
      typeof memberId !== "string" || !idPattern.test(memberId) || memberId === participant.id
    )) {
      throw new Error("Progres misi memuat ID anggota kelompok yang tidak valid.");
    }

    const records = readAll();
    const existing = records.find((record) =>
      record.participantId === participant.id && record.missionId === missionId
    );
    const permission = window.BloonsEventControl.getActionPermission(
      missionId,
      existing ? "continue" : "start",
      Boolean(existing)
    );
    if (!permission.allowed) throw new Error(permission.message);
    const now = new Date().toISOString();
    const nextRecord = {
      progressId: existing ? existing.progressId : `progress-${missionId}-${participant.id}`,
      participantId: participant.id,
      missionId,
      identifiedMemberIds,
      completionStatus: progress.completed ? "completed" : "in-progress",
      startedAt: existing ? existing.startedAt : now,
      completedAt: progress.completed ? existing && existing.completedAt || now : null,
      updatedAt: now
    };
    const nextRecords = existing
      ? records.map((record) =>
        record.progressId === existing.progressId ? nextRecord : record
      )
      : [...records, nextRecord];
    const normalized = validateProgress({ schemaVersion: 1, progress: nextRecords });
    localStorage.setItem(storageKey, JSON.stringify({
      schemaVersion: 1,
      progress: normalized
    }));
    document.dispatchEvent(new CustomEvent("bloons:mission-progress-changed"));
    return nextRecord;
  }

  window.BloonsMission01Progress = Object.freeze({
    storageKey,
    getCurrent,
    getForAdmin,
    saveCurrent
  });
})();


"use strict";

(() => {
  const missionId = "mission-01";
  const missionStorageKey = "bloons.missions.v1";
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const errorMessage = document.querySelector("#mission-01-error");
  if (!errorMessage) return;
  const pageFeedback = document.querySelector("#mission-01-feedback");
  const pageTitle = document.querySelector("#mission-01-page-title");
  const pageSubtitle = document.querySelector("#mission-01-page-subtitle");
  const pageDescription = document.querySelector("#mission-01-page-description");
  const objective = document.querySelector("#mission-01-objective");
  const instructions = document.querySelector("#mission-01-instructions");
  const intro = document.querySelector("#mission-01-intro");
  const startButton = document.querySelector("#mission-01-start");
  const pausedNote = document.querySelector("#mission-01-paused-note");
  const groupRequired = document.querySelector("#mission-01-group-required");
  const groupSmall = document.querySelector("#mission-01-group-small");
  const workspace = document.querySelector("#mission-01-workspace");
  const workspacePaused = document.querySelector("#mission-01-workspace-paused");
  const groupName = document.querySelector("#mission-01-group-name");
  const countBadge = document.querySelector("#mission-01-count");
  const progressTrack = document.querySelector("#mission-01-progress-track");
  const progressCopy = document.querySelector("#mission-01-progress-copy");
  const reviewInstructions = document.querySelector("#mission-01-review-instructions");
  const memberList = document.querySelector("#mission-01-members");
  const completionPanel = document.querySelector("#mission-01-complete");
  const identifyDialog = document.querySelector("#mission-01-identify-dialog");
  const identifyForm = document.querySelector("#mission-01-identify-form");
  const identifyTitle = document.querySelector("#mission-01-identify-title");
  const formFeedback = document.querySelector("#mission-01-form-feedback");
  const closeDialogButton = document.querySelector("#mission-01-dialog-close");
  const cancelButton = document.querySelector("#mission-01-cancel");
  const fullNameInput = document.querySelector("#mission-01-full-name");
  const placeInput = document.querySelector("#mission-01-place-of-birth");
  const dateInput = document.querySelector("#mission-01-date-of-birth");
  let selectedMemberId = "";
  let missionConfiguration;

  if (!errorMessage || !pageFeedback || !pageTitle || !pageSubtitle || !pageDescription || !objective ||
    !instructions || !intro || !startButton || !pausedNote || !groupRequired ||
    !groupSmall || !workspace || !workspacePaused || !groupName || !countBadge ||
    !progressTrack || !progressCopy || !reviewInstructions || !memberList ||
    !completionPanel || !identifyDialog || !identifyForm || !identifyTitle ||
    !formFeedback || !closeDialogButton || !cancelButton || !fullNameInput ||
    !placeInput || !dateInput) {
    throw new Error("Struktur halaman Mission 01 belum lengkap.");
  }

  function readDivisionTerms() {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
      throw new Error("Format data peserta tidak dikenali.");
    }

    const terms = new Set();
    parsed.participants.forEach((participant, index) => {
      if (!participant || typeof participant.division !== "string" ||
        !participant.division.trim()) {
        throw new Error(`Data divisi peserta nomor ${index + 1} tidak valid.`);
      }
      const division = participant.division.trim();
      terms.add(division);
      const initials = division.split(/[\s&\/.-]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0))
        .join("");
      if (initials.length >= 2) terms.add(initials);
    });
    return [...terms].sort((first, second) => second.length - first.length);
  }

  function protectParticipantCopy(value, divisionTerms) {
    return divisionTerms.reduce((copy, term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const expression = new RegExp(`(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`, "gi");
      return copy.replace(expression, "$1kelompok lain");
    }, value).replace(/\b(?:divisions?|divisi(?:-divisi)?)\b/gi, "latar belakang");
  }

  function readMissionConfiguration() {
    const savedValue = localStorage.getItem(missionStorageKey);
    const defaults = {
      id: "mission-01",
      title: "GETTING TO KNOW YOU",
      subtitle: "Know Your Garden",
      description: "Kenali teman-teman yang tergabung dalam kelompok kebunmu.",
      objective: "Kenali anggota kelompok awal yang telah ditentukan panitia.",
      participantInstructions: "Temui kelompok awalmu yang terdiri atas sekitar 5–6 peserta dari divisi yang berbeda. Bergantianlah menanyakan nama lengkap, tempat lahir, dan tanggal lahir setiap anggota kelompok.",
      questionPrompt: "Apa nama lengkap, tempat lahir, dan tanggal lahir setiap anggota kelompokmu?",
      status: "active"
    };
    let mission = defaults;

    if (savedValue !== null) {
      const parsed = JSON.parse(savedValue);
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.missions)) {
        throw new Error("Format pengaturan misi tidak dikenali.");
      }
      mission = parsed.missions.find((entry) => entry && entry.id === "mission-01");
      if (!mission || ["title", "subtitle", "description", "objective",
        "participantInstructions", "questionPrompt"].some((field) =>
        typeof mission[field] !== "string" || !mission[field].trim()
      ) || !["active", "inactive"].includes(mission.status)) {
        throw new Error("Pengaturan Mission 01 belum lengkap.");
      }
    }

    const divisionTerms = readDivisionTerms();
    return {
      title: protectParticipantCopy(mission.title.trim(), divisionTerms),
      subtitle: protectParticipantCopy(mission.subtitle.trim(), divisionTerms),
      description: protectParticipantCopy(mission.description.trim(), divisionTerms),
      objective: protectParticipantCopy(mission.objective.trim(), divisionTerms),
      participantInstructions: protectParticipantCopy(mission.participantInstructions.trim(), divisionTerms),
      questionPrompt: protectParticipantCopy(mission.questionPrompt.trim(), divisionTerms),
      status: mission.status
    };
  }

  function getCurrentParticipant() {
    const participant = window.BloonsParticipantAuth.getCurrentParticipant();
    if (!participant) {
      window.BloonsParticipantAuth.requireAuthentication();
      return null;
    }
    return participant;
  }

  function getCurrentGroup(participantId) {
    const group = window.BloonsParticipantAuth.getGroupForParticipant(participantId);
    if (!group.available) throw new Error("Informasi kelompokmu sementara tidak tersedia.");
    const members = group.name ? group.members : [];
    if (!Array.isArray(members) || members.some((member) =>
      !member || typeof member.id !== "string" || typeof member.fullName !== "string"
    )) {
      throw new Error("Daftar anggota kelompokmu tidak valid.");
    }
    const ids = new Set();
    members.forEach((member) => {
      if (ids.has(member.id)) throw new Error("Ada anggota yang tercatat lebih dari sekali dalam kelompokmu.");
      ids.add(member.id);
    });
    return { name: group.name, members };
  }

  function readMemberDetails(memberId) {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) throw new Error("Informasi peserta tidak tersedia.");
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
      throw new Error("Format data peserta tidak dikenali.");
    }
    const matches = parsed.participants.filter((participant) =>
      participant && participant.id === memberId
    );
    if (matches.length !== 1) throw new Error("Anggota kelompok yang dipilih sudah tidak tersedia.");
    const member = matches[0];
    if (typeof member.fullName !== "string" || typeof member.placeOfBirth !== "string" ||
      typeof member.dateOfBirth !== "string") {
      throw new Error("Informasi anggota kelompok yang dipilih belum lengkap.");
    }
    return {
      fullName: member.fullName.trim(),
      placeOfBirth: member.placeOfBirth.trim(),
      dateOfBirth: member.dateOfBirth
    };
  }

  function normalizeAnswer(value) {
    return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
  }

  function renderMembers(participantId, members, identifiedIds, isActive) {
    memberList.replaceChildren();
    members.forEach((member) => {
      const item = document.createElement("li");
      item.className = "mission-one-member-card";
      const avatar = document.createElement("span");
      avatar.className = "mission-one-member-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = member.fullName.charAt(0).toLocaleUpperCase("id-ID");
      const name = document.createElement("strong");
      name.className = "mission-one-member-name";
      name.textContent = member.fullName;
      const memberContent = document.createElement("span");
      memberContent.className = "mission-one-member-content";
      memberContent.append(name);

      if (member.id === participantId) {
        const selfLabel = document.createElement("span");
        selfLabel.className = "mission-one-member-status is-you";
        selfLabel.textContent = "KAMU";
        memberContent.append(selfLabel);
      } else if (identifiedIds.has(member.id)) {
        const identifiedLabel = document.createElement("span");
        identifiedLabel.className = "mission-one-member-status is-recognized";
        identifiedLabel.textContent = "SUDAH DIKENALI";
        memberContent.append(identifiedLabel);
      } else if (isActive) {
        const identifyButton = document.createElement("button");
        identifyButton.className = "mission-one-identify-button";
        identifyButton.type = "button";
        identifyButton.dataset.memberId = member.id;
        identifyButton.textContent = "KENALI TEMAN";
        memberContent.append(identifyButton);
      } else {
        const pausedLabel = document.createElement("span");
        pausedLabel.className = "mission-one-member-status";
        pausedLabel.textContent = "BELUM DIKENALI";
        memberContent.append(pausedLabel);
      }

      item.append(avatar, memberContent);
      memberList.append(item);
    });
  }

  function renderPage() {
    errorMessage.hidden = true;
    errorMessage.textContent = "";
    pageFeedback.textContent = "";
    intro.hidden = true;
    groupRequired.hidden = true;
    groupSmall.hidden = true;
    workspace.hidden = true;
    completionPanel.hidden = true;

    const participant = getCurrentParticipant();
    if (!participant) return;

    try {
      missionConfiguration = readMissionConfiguration();
      pageTitle.textContent = missionConfiguration.title;
      pageSubtitle.textContent = missionConfiguration.subtitle;
      pageDescription.textContent = missionConfiguration.description;
      objective.textContent = missionConfiguration.objective;
      instructions.textContent = missionConfiguration.participantInstructions;
      reviewInstructions.textContent = missionConfiguration.questionPrompt;
      document.title = `${missionConfiguration.title} — BLOOMS`;

      const group = getCurrentGroup(participant.id);
      const eventSettings = window.BloonsEventControl.getSettings();
      const hasProgress = window.BloonsMission01Progress.getCurrent();
      const eventPermission = window.BloonsEventControl.getActionPermission(
        missionId,
        hasProgress ? "continue" : "start",
        Boolean(hasProgress)
      );
      const missionAvailable = eventSettings.missions[missionId] &&
        missionConfiguration.status === "active";
      const eventPaused = eventSettings.gameStatus === "paused";
      if (!group.name) {
        groupRequired.hidden = false;
        return;
      }

      const otherMembers = group.members.filter((member) => member.id !== participant.id);
      if (otherMembers.length === 0) {
        groupSmall.hidden = false;
        return;
      }

      let progress = window.BloonsMission01Progress.getCurrent();
      let identifiedIds = new Set(progress ? progress.identifiedMemberIds : []);
      const identifiedPeerCount = otherMembers.filter((member) =>
        identifiedIds.has(member.id)
      ).length;
      const isComplete = Boolean(progress && identifiedPeerCount === otherMembers.length);

      if (progress && (progress.completionStatus === "completed") !== isComplete) {
        if (missionAvailable && eventPermission.allowed) {
          progress = window.BloonsMission01Progress.saveCurrent({
            identifiedMemberIds: [...identifiedIds],
            completed: isComplete
          });
        }
      }

      if (!progress) {
        intro.hidden = false;
        startButton.hidden = !missionAvailable || !eventPermission.allowed;
        pausedNote.hidden = missionAvailable && eventPermission.allowed && !eventPaused;
        if (eventPaused) pausedNote.textContent = "Permainan sedang dihentikan sementara oleh panitia.";
        else if (!eventPermission.allowed) pausedNote.textContent = eventPermission.message;
        else if (!eventSettings.missions[missionId]) pausedNote.textContent = "Misi ini belum dibuka oleh panitia.";
        else if (missionConfiguration.status !== "active") pausedNote.textContent = "Misi ini sedang dijeda oleh panitia.";
        return;
      }

      workspace.hidden = false;
      groupName.textContent = group.name;
      const percentage = Math.round((identifiedPeerCount / otherMembers.length) * 100);
      countBadge.textContent = `${identifiedPeerCount} / ${otherMembers.length}`;
      progressCopy.textContent = `${identifiedPeerCount} dari ${otherMembers.length} anggota kelompok dikenali`;
      progressTrack.setAttribute("aria-valuenow", String(percentage));
      progressTrack.firstElementChild.style.width = `${percentage}%`;
      workspacePaused.hidden = missionAvailable && eventPermission.allowed && !eventPaused;
      if (eventPaused) workspacePaused.textContent = eventPermission.allowed
        ? "Permainan sedang dihentikan sementara oleh panitia. Progresmu tetap tersimpan dan misi yang sudah dimulai dapat dilanjutkan."
        : "Permainan sedang dihentikan sementara oleh panitia. Progresmu tetap tersimpan.";
      else if (!eventPermission.allowed) workspacePaused.textContent = eventPermission.message;
      else if (!eventSettings.missions[missionId]) workspacePaused.textContent = "Misi ini belum dibuka oleh panitia. Progresmu tetap tersimpan.";
      else if (missionConfiguration.status !== "active") workspacePaused.textContent = "Misi ini sedang dijeda oleh panitia. Progresmu tetap tersimpan.";
      renderMembers(
        participant.id,
        group.members,
        identifiedIds,
        missionAvailable && eventPermission.allowed
      );
      completionPanel.hidden = !isComplete;
    } catch (error) {
      console.error("Could not load Mission 01.", error);
      errorMessage.textContent = error.message || "Mission 01 tidak dapat dimuat. Silakan hubungi panitia.";
      errorMessage.hidden = false;
    }
  }

  function openIdentifyDialog(memberId) {
    try {
      const participant = getCurrentParticipant();
      if (!participant) return;
      const group = getCurrentGroup(participant.id);
      const member = group.members.find((entry) => entry.id === memberId);
      const progress = window.BloonsMission01Progress.getCurrent();
      const permission = window.BloonsEventControl.getActionPermission(
        missionId,
        progress ? "continue" : "start",
        Boolean(progress)
      );
      if (!permission.allowed) throw new Error(permission.message);
      if (!member || member.id === participant.id ||
        (progress && progress.identifiedMemberIds.includes(member.id))) {
        throw new Error("Anggota kelompok tersebut sudah tidak dapat dikenali.");
      }

      selectedMemberId = member.id;
      identifyTitle.textContent = `Kenali ${member.fullName}`;
      formFeedback.textContent = "";
      identifyForm.reset();
      identifyDialog.showModal();
      fullNameInput.focus();
    } catch (error) {
      console.error("Could not open the group member identification form.", error);
      pageFeedback.textContent = error.message || "Anggota kelompok tersebut tidak dapat dipilih.";
    }
  }

  function closeIdentifyDialog() {
    selectedMemberId = "";
    formFeedback.textContent = "";
    identifyForm.reset();
    identifyDialog.close();
  }

  function handleIdentification(event) {
    event.preventDefault();
    formFeedback.textContent = "";

    if (!identifyForm.checkValidity()) {
      formFeedback.textContent = "Lengkapi ketiga informasi sebelum memeriksa jawaban.";
      identifyForm.reportValidity();
      return;
    }

    if (!selectedMemberId) {
      formFeedback.textContent = "Pilih anggota kelompok sebelum memeriksa informasinya.";
      return;
    }

    try {
      const participant = getCurrentParticipant();
      if (!participant) return;
      const group = getCurrentGroup(participant.id);
      const member = group.members.find((entry) => entry.id === selectedMemberId);
      if (!member || member.id === participant.id) {
        throw new Error("Anggota tersebut sudah tidak tergabung dalam kelompok kebunmu.");
      }

      const expected = readMemberDetails(member.id);
      const mismatchedFields = [];
      if (normalizeAnswer(fullNameInput.value) !== normalizeAnswer(expected.fullName)) {
        mismatchedFields.push("nama lengkap");
      }
      if (normalizeAnswer(placeInput.value) !== normalizeAnswer(expected.placeOfBirth)) {
        mismatchedFields.push("tempat lahir");
      }
      if (dateInput.value !== expected.dateOfBirth) mismatchedFields.push("tanggal lahir");

      if (mismatchedFields.length) {
        formFeedback.textContent = `Informasi ${mismatchedFields.join(", ")} belum sesuai. Tanyakan kembali kepada temanmu, lalu coba lagi.`;
        return;
      }

      const progress = window.BloonsMission01Progress.getCurrent();
      const identifiedIds = new Set(progress ? progress.identifiedMemberIds : []);
      identifiedIds.add(member.id);
      const peerIds = group.members
        .filter((entry) => entry.id !== participant.id)
        .map((entry) => entry.id);
      const completed = peerIds.length > 0 && peerIds.every((id) => identifiedIds.has(id));
      window.BloonsMission01Progress.saveCurrent({
        identifiedMemberIds: [...identifiedIds],
        completed
      });
      closeIdentifyDialog();
      pageFeedback.textContent = "Teman berhasil dikenali! Kebunmu semakin semarak.";
      renderPage();
    } catch (error) {
      console.error("Could not check or save the group member's details.", error);
      formFeedback.textContent = error.message || "Jawaban tidak dapat diperiksa. Silakan coba lagi.";
    }
  }

  startButton.addEventListener("click", () => {
    if (missionConfiguration && missionConfiguration.status !== "active") return;
    try {
      const participant = getCurrentParticipant();
      if (!participant) return;
      const permission = window.BloonsEventControl.getActionPermission(missionId, "start", false);
      if (!permission.allowed) {
        pageFeedback.textContent = permission.message;
        renderPage();
        return;
      }
      const group = getCurrentGroup(participant.id);
      if (!group.name || !group.members.some((member) => member.id !== participant.id)) {
        renderPage();
        return;
      }
      window.BloonsMission01Progress.saveCurrent({
        identifiedMemberIds: [],
        completed: false
      });
      renderPage();
    } catch (error) {
      console.error("Could not start Mission 01.", error);
      errorMessage.textContent = error.message || "Mission 01 tidak dapat dimulai. Silakan coba lagi.";
      errorMessage.hidden = false;
    }
  });

  memberList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-member-id]");
    if (button) openIdentifyDialog(button.dataset.memberId);
  });
  identifyForm.addEventListener("submit", handleIdentification);
  closeDialogButton.addEventListener("click", closeIdentifyDialog);
  cancelButton.addEventListener("click", closeIdentifyDialog);
  identifyDialog.addEventListener("click", (event) => {
    if (event.target === identifyDialog) closeIdentifyDialog();
  });
  identifyForm.addEventListener("input", () => {
    formFeedback.textContent = "";
  });
  window.addEventListener("storage", (event) => {
    if ([missionStorageKey, participantStorageKey, groupStorageKey,
      window.BloonsMission01Progress.storageKey,
      window.BloonsEventControl.storageKey].includes(event.key)) {
      renderPage();
    }
  });
  ["bloons:participants-changed", "bloons:groups-changed",
    "bloons:mission-progress-changed", "bloons:event-control-changed"].forEach((eventName) => {
    document.addEventListener(eventName, renderPage);
  });

  renderPage();
})();


"use strict";

(() => {
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const progressStorageKey = window.BloonsMission01Progress.storageKey;
  const view = document.querySelector("#mission-01-progress-view");
  if (!view) return;

  const errorMessage = document.querySelector("#mission-01-admin-error");
  const orphanNote = document.querySelector("#mission-01-admin-orphan-note");
  const tableBody = document.querySelector("#mission-01-admin-rows");
  const emptyState = document.querySelector("#mission-01-admin-empty");
  const totalOutput = document.querySelector("#mission-01-admin-total");
  const startedOutput = document.querySelector("#mission-01-admin-started");
  const notStartedOutput = document.querySelector("#mission-01-admin-not-started");
  const inProgressOutput = document.querySelector("#mission-01-admin-in-progress");
  const completedOutput = document.querySelector("#mission-01-admin-completed");
  const rateOutput = document.querySelector("#mission-01-admin-rate");

  if (!errorMessage || !orphanNote || !tableBody || !emptyState ||
    !totalOutput || !startedOutput || !notStartedOutput || !inProgressOutput ||
    !completedOutput || !rateOutput) {
    throw new Error("Struktur pemantauan Mission 01 untuk admin belum lengkap.");
  }

  function readParticipants() {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) return [];
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.participants)) {
      throw new Error("Format penyimpanan data peserta tidak dikenali.");
    }

    const ids = new Set();
    return parsed.participants.map((participant, index) => {
      if (!participant || typeof participant !== "object" || Array.isArray(participant) ||
        typeof participant.id !== "string" || !participant.id.trim() ||
        typeof participant.fullName !== "string" || !participant.fullName.trim() ||
        typeof participant.division !== "string" || !participant.division.trim()) {
        throw new Error(`Data peserta nomor ${index + 1} tidak valid.`);
      }
      if (ids.has(participant.id)) throw new Error("Ada ID peserta yang tercatat lebih dari sekali.");
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        division: participant.division.trim()
      };
    });
  }

  function readGroups(participantIds) {
    const savedValue = localStorage.getItem(groupStorageKey);
    if (savedValue === null) {
      return {
        participantGroups: new Map(),
        groupParticipants: new Map()
      };
    }
    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.groups)) {
      throw new Error("Format penyimpanan kelompok tidak dikenali.");
    }

    const participantGroups = new Map();
    const groupParticipants = new Map();
    const groupIds = new Set();
    parsed.groups.forEach((group, index) => {
      if (!group || typeof group !== "object" || typeof group.id !== "string" ||
        !group.id.trim() || typeof group.name !== "string" ||
        !group.name.trim() || !Array.isArray(group.memberIds) ||
        group.memberIds.some((memberId) => typeof memberId !== "string")) {
        throw new Error(`Data kelompok nomor ${index + 1} tidak valid.`);
      }
      if (groupIds.has(group.id)) throw new Error("Ada ID kelompok yang tercatat lebih dari sekali.");
      groupIds.add(group.id);
      const currentMembers = group.memberIds.filter((memberId) => participantIds.has(memberId));
      const currentMemberIds = new Set();
      currentMembers.forEach((memberId) => {
        if (currentMemberIds.has(memberId) || participantGroups.has(memberId)) {
          throw new Error("Ada peserta yang tercatat dalam lebih dari satu kelompok.");
        }
        currentMemberIds.add(memberId);
        participantGroups.set(memberId, { id: group.id, name: group.name.trim() });
      });
      groupParticipants.set(group.id, currentMembers);
    });
    return { participantGroups, groupParticipants };
  }

  function createCell(text, className) {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    cell.textContent = text;
    return cell;
  }

  function renderRows(participants, progressRecords) {
    const participantIds = new Set(participants.map((participant) => participant.id));
    const groupInfo = readGroups(participantIds);
    const progressByParticipant = new Map(
      progressRecords
        .filter((record) => record.missionId === "mission-01" && participantIds.has(record.participantId))
        .map((record) => [record.participantId, record])
    );
    const sortedParticipants = [...participants].sort((first, second) =>
      first.fullName.localeCompare(second.fullName, "id")
    );
    const rows = sortedParticipants.map((participant, index) => {
      const assignedGroup = groupInfo.participantGroups.get(participant.id) || null;
      const group = assignedGroup ? assignedGroup.name : "";
      const memberIds = assignedGroup
        ? groupInfo.groupParticipants.get(assignedGroup.id) || []
        : [];
      const peerIds = memberIds.filter((memberId) => memberId !== participant.id);
      const record = progressByParticipant.get(participant.id) || null;
      const identifiedIds = new Set(record ? record.identifiedMemberIds : []);
      const identifiedCount = peerIds.filter((memberId) => identifiedIds.has(memberId)).length;
      const isComplete = Boolean(record && peerIds.length > 0 &&
        identifiedCount === peerIds.length);
      const statusKey = !record ? "not-started" : isComplete ? "completed" : "in-progress";
      const statusLabel = !record ? "Belum dimulai" : isComplete ? "Selesai" : "Sedang berjalan";
      const percentage = peerIds.length
        ? Math.round((identifiedCount / peerIds.length) * 100)
        : 0;
      const row = document.createElement("tr");
      row.append(
        createCell(String(index + 1), "mission-one-admin-number"),
        createCell(participant.fullName, "mission-one-admin-name"),
        createCell(group || "Belum ditentukan"),
        createCell(participant.division, "mission-one-admin-division"),
        createCell(`${identifiedCount} / ${peerIds.length}`),
        createCell(`${percentage}%`)
      );
      const statusCell = document.createElement("td");
      const statusBadge = document.createElement("span");
      statusBadge.className = `mission-one-admin-status is-${statusKey}`;
      statusBadge.textContent = statusLabel;
      statusCell.append(statusBadge);
      row.append(statusCell);
      row.dataset.status = statusKey;
      return { row, hasProgress: Boolean(record), isComplete };
    });

    tableBody.replaceChildren(...rows.map((entry) => entry.row));
    emptyState.hidden = participants.length > 0;
    const started = rows.filter((entry) => entry.hasProgress).length;
    const completed = rows.filter((entry) => entry.isComplete).length;
    totalOutput.textContent = String(participants.length);
    startedOutput.textContent = String(started);
    notStartedOutput.textContent = String(participants.length - started);
    inProgressOutput.textContent = String(started - completed);
    completedOutput.textContent = String(completed);
    rateOutput.textContent = `${participants.length ? Math.round((completed / participants.length) * 100) : 0}%`;

    const orphanCount = progressRecords.filter((record) =>
      record.missionId === "mission-01" && !participantIds.has(record.participantId)
    ).length;
    orphanNote.hidden = orphanCount === 0;
    orphanNote.textContent = orphanCount
      ? `${orphanCount} catatan progres Mission 01 tersimpan untuk peserta yang sudah tidak tercatat. Catatan tersebut tetap dipertahankan.`
      : "";
  }

  function showError(error) {
    console.error("Could not load Mission 01 Admin monitoring data.", error);
    errorMessage.textContent = error.message || "Progres misi tidak dapat dimuat.";
    errorMessage.hidden = false;
    orphanNote.hidden = true;
    tableBody.replaceChildren();
    emptyState.hidden = true;
    [totalOutput, startedOutput, notStartedOutput, inProgressOutput,
      completedOutput, rateOutput].forEach((output) => {
      output.textContent = "—";
    });
  }

  function render() {
    errorMessage.hidden = true;
    errorMessage.textContent = "";
    try {
      if (!window.BloonsAdminAuth.isAuthenticated()) {
        window.BloonsAdminAuth.requireAuthentication();
        return;
      }
      const participants = readParticipants();
      const progressRecords = window.BloonsMission01Progress.getForAdmin();
      renderRows(participants, progressRecords);
    } catch (error) {
      showError(error);
    }
  }

  window.addEventListener("storage", (event) => {
    if ([participantStorageKey, groupStorageKey, progressStorageKey].includes(event.key)) {
      render();
    }
  });
  ["bloons:participants-changed", "bloons:groups-changed",
    "bloons:mission-progress-changed"].forEach((eventName) => {
    document.addEventListener(eventName, render);
  });
  render();
})();


// Module: mission-02.js
"use strict";

(() => {
  const storageKey = "bloons.mission-02-progress.v1";
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const assignmentStorageKey = "bloons.companion-assignments.v1";
  const missionStorageKey = "bloons.missions.v1";
  const attemptStoragePrefix = "bloons.mission-02-attempts.v1.";
  const missionId = "mission-02";
  const participantIdPattern = /^[\w-]{1,100}$/;
  const assignmentIdPattern = /^[\w-]{1,200}$/;

  function isValidTimestamp(value) {
    return typeof value === "string" && Number.isFinite(Date.parse(value));
  }

  function parseStorage(storageKeyName, label) {
    const savedValue = localStorage.getItem(storageKeyName);
    if (savedValue === null) return null;
    try {
      return JSON.parse(savedValue);
    } catch (error) {
      throw new Error(`${label} datanya tidak bisa dibaca.`);
    }
  }

  function readParticipants() {
    const value = parseStorage(participantStorageKey, "Data peserta");
    if (value === null) return [];
    if (value.schemaVersion !== 1 || !Array.isArray(value.participants)) {
      throw new Error("Format data peserta tidak dikenali.");
    }

    const ids = new Set();
    return value.participants.map((participant, index) => {
      if (!participant || typeof participant !== "object" || Array.isArray(participant) ||
        typeof participant.id !== "string" || !participantIdPattern.test(participant.id) ||
        typeof participant.fullName !== "string" || !participant.fullName.trim() ||
        (participant.pin !== undefined && typeof participant.pin !== "string") ||
        typeof participant.division !== "string" || !participant.division.trim() ||
        !["active", "inactive"].includes(participant.status)) {
        throw new Error(`Data peserta nomor ${index + 1} tidak lengkap.`);
      }
      if (ids.has(participant.id)) throw new Error("Ada ID peserta yang tercatat lebih dari sekali.");
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        hasPin: participant.hasPin === true ||
          (typeof participant.pin === "string" && Boolean(normalizePin(participant.pin))),
        division: participant.division.trim(),
        status: participant.status
      };
    });
  }

  function readGroups(participantIds) {
    const value = parseStorage(groupStorageKey, "Data kelompok");
    if (value === null) return { groupByParticipantId: new Map(), groups: [] };
    if (value.schemaVersion !== 1 || !Array.isArray(value.groups)) {
      throw new Error("Format data kelompok tidak dikenali.");
    }

    const groupIds = new Set();
    const groupByParticipantId = new Map();
    const groups = value.groups.map((group, index) => {
      if (!group || typeof group !== "object" || Array.isArray(group) ||
        typeof group.id !== "string" || !participantIdPattern.test(group.id) ||
        typeof group.name !== "string" || !group.name.trim() ||
        !Array.isArray(group.memberIds) ||
        group.memberIds.some((participantId) =>
          typeof participantId !== "string" || !participantIdPattern.test(participantId)
        )) {
        throw new Error(`Data kelompok nomor ${index + 1} tidak lengkap.`);
      }
      if (groupIds.has(group.id)) throw new Error("Ada ID kelompok yang tercatat lebih dari sekali.");
      groupIds.add(group.id);
      const memberIds = [...new Set(group.memberIds)].filter((participantId) =>
        participantIds.has(participantId)
      );
      if (memberIds.length !== group.memberIds.length) {
        throw new Error(`Data anggota kelompok "${group.name}" perlu diperiksa.`);
      }
      memberIds.forEach((participantId) => {
        if (groupByParticipantId.has(participantId)) {
          throw new Error("Ada peserta yang tercatat di lebih dari satu kelompok.");
        }
        groupByParticipantId.set(participantId, group.id);
      });
      return {
        id: group.id,
        name: group.name.trim(),
        memberIds
      };
    });
    return { groupByParticipantId, groups };
  }

  function readAssignments() {
    const value = parseStorage(assignmentStorageKey, "Data companion");
    if (value === null) return [];
    if (value.schemaVersion !== 1 || !Array.isArray(value.assignments)) {
      throw new Error("Format data companion tidak dikenali.");
    }

    const ids = new Set();
    const sourceIds = new Set();
    return value.assignments.map((assignment, index) => {
      if (!assignment || typeof assignment !== "object" || Array.isArray(assignment) ||
        typeof assignment.id !== "string" || !assignmentIdPattern.test(assignment.id) ||
        typeof assignment.participantId !== "string" ||
        !participantIdPattern.test(assignment.participantId) ||
        typeof assignment.targetParticipantId !== "string" ||
        !participantIdPattern.test(assignment.targetParticipantId) ||
        !isValidTimestamp(assignment.createdAt) || !isValidTimestamp(assignment.updatedAt) ||
        !["assigned", "needs-review"].includes(assignment.status) ||
        !(assignment.lockedAt === null || isValidTimestamp(assignment.lockedAt))) {
        throw new Error(`Data companion nomor ${index + 1} tidak lengkap.`);
      }
      if (ids.has(assignment.id)) throw new Error("Ada ID assignment yang tercatat lebih dari sekali.");
      if (sourceIds.has(assignment.participantId)) {
        throw new Error("Ada peserta yang memiliki lebih dari satu assignment.");
      }
      ids.add(assignment.id);
      sourceIds.add(assignment.participantId);
      return {
        id: assignment.id,
        participantId: assignment.participantId,
        targetParticipantId: assignment.targetParticipantId,
        createdAt: assignment.createdAt,
        updatedAt: assignment.updatedAt,
        status: assignment.status,
        lockedAt: assignment.lockedAt
      };
    });
  }

  function validateProgress(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.progress)) {
      throw new Error("Format progress Mission 02 tidak dikenali.");
    }
    const progressIds = new Set();
    const participantMissions = new Set();
    return value.progress.map((record, index) => {
      if (!record || typeof record !== "object" || Array.isArray(record) ||
        typeof record.progressId !== "string" || !assignmentIdPattern.test(record.progressId) ||
        typeof record.participantId !== "string" || !participantIdPattern.test(record.participantId) ||
        record.missionId !== missionId ||
        typeof record.assignmentId !== "string" || !assignmentIdPattern.test(record.assignmentId) ||
        !isValidTimestamp(record.assignmentUpdatedAt) ||
        !["in-progress", "completed"].includes(record.completionStatus) ||
        (record.pinVerified !== undefined && typeof record.pinVerified !== "boolean") ||
        !isValidTimestamp(record.startedAt) ||
        !(record.completedAt === null || isValidTimestamp(record.completedAt)) ||
        !isValidTimestamp(record.updatedAt)) {
        throw new Error(`Progress Mission 02 nomor ${index + 1} tidak valid.`);
      }
      if ((record.completionStatus === "completed") !== Boolean(record.completedAt)) {
        throw new Error(`Status progress Mission 02 nomor ${index + 1} tidak sesuai.`);
      }
      if (progressIds.has(record.progressId)) {
        throw new Error("Ada ID progress Mission 02 yang tercatat lebih dari sekali.");
      }
      const participantMission = `${record.participantId}\u0000${record.missionId}`;
      if (participantMissions.has(participantMission)) {
        throw new Error("Progress Mission 02 peserta tercatat lebih dari sekali.");
      }
      progressIds.add(record.progressId);
      participantMissions.add(participantMission);
      return {
        progressId: record.progressId,
        participantId: record.participantId,
        missionId: record.missionId,
        assignmentId: record.assignmentId,
        assignmentUpdatedAt: record.assignmentUpdatedAt,
        completionStatus: record.completionStatus,
        pinVerified: record.pinVerified === true,
        startedAt: record.startedAt,
        completedAt: record.completedAt,
        updatedAt: record.updatedAt
      };
    });
  }

  function readProgress() {
    const value = parseStorage(storageKey, "Progress Mission 02");
    return value === null ? [] : validateProgress(value);
  }

  function saveProgress(records) {
    const normalized = validateProgress({ schemaVersion: 1, progress: records });
    localStorage.setItem(storageKey, JSON.stringify({
      schemaVersion: 1,
      progress: normalized
    }));
    document.dispatchEvent(new CustomEvent("bloons:mission-02-progress-changed"));
    return normalized;
  }

  function normalizePin(value) {
    return typeof value === "string" ? value.trim().toLocaleUpperCase("en-US") : "";
  }

  function requireCurrentParticipant() {
    if (!window.BloonsParticipantAuth) {
      throw new Error("Data login peserta tidak tersedia. Coba masuk kembali.");
    }
    const current = window.BloonsParticipantAuth.getCurrentParticipant();
    if (!current) throw new Error("Sesi peserta berakhir. Silakan masuk kembali.");
    const participants = readParticipants();
    const participant = participants.find((entry) => entry.id === current.id);
    if (!participant || participant.status !== "active") {
      throw new Error("Data peserta tidak aktif. Hubungi panitia.");
    }
    return { participant, participants };
  }

  function readMissionStatus(requestedMissionId) {
    const targetMissionId = requestedMissionId || missionId;
    const value = parseStorage(missionStorageKey, "Pengaturan misi");
    if (value === null) return { active: true };
    if (value.schemaVersion !== 1 || !Array.isArray(value.missions)) {
      throw new Error("Pengaturan misi tidak bisa dibaca. Hubungi panitia.");
    }
    const matches = value.missions.filter((mission) =>
      mission && mission.id === targetMissionId
    );
    if (matches.length !== 1 || !["active", "inactive"].includes(matches[0].status)) {
      throw new Error(`Pengaturan ${targetMissionId === missionId ? "Mission 02" : "Mission 03"} belum lengkap. Hubungi panitia.`);
    }
    return { active: matches[0].status === "active" };
  }

  function getEventPermission(targetMissionId, action, hasStarted) {
    if (!window.BloonsEventControl) {
      throw new Error("Pengaturan permainan tidak tersedia. Coba muat ulang halaman.");
    }
    return window.BloonsEventControl.getActionPermission(
      targetMissionId,
      action,
      hasStarted
    );
  }

  function hasCompletedMission01(participantId) {
    if (!window.BloonsMission01Progress || !window.BloonsParticipantAuth) {
      throw new Error("Data misi sebelumnya tidak tersedia.");
    }
    const group = window.BloonsParticipantAuth.getGroupForParticipant(participantId);
    if (!group.available) throw new Error("Data kelompok tidak bisa dibaca.");
    if (!group.name || !Array.isArray(group.members)) return false;
    const peerIds = group.members
      .filter((member) => member.id !== participantId)
      .map((member) => member.id);
    if (!peerIds.length) return false;
    const record = window.BloonsMission01Progress.getCurrent();
    const identifiedIds = new Set(record ? record.identifiedMemberIds : []);
    return peerIds.every((memberId) => identifiedIds.has(memberId));
  }

  function getCurrentAssignment(participant, participants) {
    const participantIds = new Set(participants.map((entry) => entry.id));
    const { groupByParticipantId } = readGroups(participantIds);
    const assignments = readAssignments();
    const participantAssignments = assignments.filter((entry) =>
      entry.participantId === participant.id
    );
    if (participantAssignments.length !== 1) {
      return { valid: false, reason: "assignment-missing" };
    }
    const assignment = participantAssignments[0];
    if (assignment.status !== "assigned") {
      return { valid: false, reason: "assignment-needs-review" };
    }
    const participantById = new Map(participants.map((entry) => [entry.id, entry]));
    const target = participantById.get(assignment.targetParticipantId);
    if (!target || target.status !== "active" || participant.status !== "active" ||
      target.id === participant.id || !target.hasPin) {
      return { valid: false, reason: "assignment-invalid" };
    }
    const participantGroupId = groupByParticipantId.get(participant.id);
    const targetGroupId = groupByParticipantId.get(target.id);
    if (!participantGroupId || !targetGroupId || participantGroupId === targetGroupId) {
      return { valid: false, reason: "assignment-invalid" };
    }
    return {
      valid: true,
      assignment,
      target,
      participants,
      groupByParticipantId
    };
  }

  function getCurrentRecord(participantId, records) {
    return records.find((record) =>
      record.participantId === participantId && record.missionId === missionId
    ) || null;
  }

  function currentCompletedAssignmentNeedsReview(participant, record, participants) {
    try {
      const current = getCurrentAssignment(participant, participants);
      return !current.valid || current.assignment.id !== record.assignmentId ||
        current.assignment.updatedAt !== record.assignmentUpdatedAt;
    } catch (error) {
      console.error("Could not compare the completed Mission 02 assignment.", error);
      return true;
    }
  }

  function getCurrentState() {
    const { participant, participants } = requireCurrentParticipant();
    const records = readProgress();
    const record = getCurrentRecord(participant.id, records);
    if (window.BloonsPhotoApproval) {
      const photoState = window.BloonsPhotoApproval.getPhotoStateForParticipant(participant.id);
      if (record && record.completionStatus === "completed" &&
        (!photoState || photoState.status !== "confirmed")) {
        return {
          status: "in-progress",
          pinVerified: record.pinVerified === true,
          startedAt: record.startedAt,
          completedAt: null,
          needsReview: false,
          photoStatus: photoState ? photoState.status : "pin-verified",
          message: photoState && photoState.status === "revision-required"
            ? "Fotomu perlu diunggah ulang karena companion meminta revisi."
            : "PIN sudah diverifikasi. Unggah foto bersama companion untuk melanjutkan."
        };
      }
    }
    if (record && record.completionStatus === "completed") {
      return {
        status: "completed",
        pinVerified: record.pinVerified === true,
        startedAt: record.startedAt,
        completedAt: record.completedAt,
        needsReview: currentCompletedAssignmentNeedsReview(participant, record, participants),
        message: ""
      };
    }

    const missionStatus = readMissionStatus();
    if (!missionStatus.active) {
      return {
        status: "locked",
        reason: "mission-locked",
        message: "Misi ini belum dibuka. Tunggu arahan dari panitia, ya!"
      };
    }
    if (!hasCompletedMission01(participant.id)) {
      return {
        status: "locked",
        reason: "mission-01-incomplete",
        message: "Selesaikan Mission 01 terlebih dahulu sebelum memulai misi ini."
      };
    }
    const assignment = getCurrentAssignment(participant, participants);
    if (!assignment.valid) {
      const messages = {
        "assignment-missing": "Companion-mu belum ditentukan panitia. Hubungi panitia sebelum melanjutkan.",
        "assignment-needs-review": "Pengaturan companion sedang ditinjau panitia. Coba lagi nanti.",
        "assignment-invalid": "Companion-mu belum dapat ditampilkan. Hubungi panitia, ya!"
      };
      return {
        status: "locked",
        reason: assignment.reason,
        message: messages[assignment.reason] || "Companion-mu belum dapat ditampilkan. Hubungi panitia, ya!"
      };
    }
    const pinVerified = Boolean(record && record.pinVerified &&
      record.assignmentId === assignment.assignment.id &&
      record.assignmentUpdatedAt === assignment.assignment.updatedAt);
    const permission = getEventPermission(
      missionId,
      record ? "continue" : "start",
      Boolean(record)
    );
    if (!permission.allowed) {
      return {
        status: "locked",
        reason: "event-restricted",
        message: permission.message
      };
    }
    return {
      status: record ? "in-progress" : "not-started",
      pinVerified,
      startedAt: record ? record.startedAt : null,
      completedAt: null,
      needsReview: false,
      message: ""
    };
  }

  function getCompanionForCurrentParticipant() {
    const state = getCurrentState();
    if (state.status === "locked") {
      return {
        success: false,
        reason: state.reason,
        message: state.message
      };
    }
    if (state.status === "completed" && state.needsReview) {
      return {
        success: false,
        reason: "assignment-needs-review",
        message: "Perubahan companion sedang ditinjau panitia. Hubungi panitia untuk informasi lebih lanjut."
      };
    }

    const { participant, participants } = requireCurrentParticipant();
    const assignmentState = getCurrentAssignment(participant, participants);
    if (!assignmentState.valid) {
      return {
        success: false,
        reason: assignmentState.reason,
        message: "Companion-mu belum dapat ditampilkan. Hubungi panitia, ya!"
      };
    }
    const targetGroup = window.BloonsParticipantAuth.getGroupForParticipant(
      assignmentState.target.id
    );
    if (!targetGroup.available || !targetGroup.name) {
      return {
        success: false,
        reason: "assignment-invalid",
        message: "Kelompok companion belum dapat ditampilkan. Hubungi panitia, ya!"
      };
    }
    return {
      success: true,
      fullName: assignmentState.target.fullName,
      groupName: targetGroup.name === "Kelompok awal"
        ? "Kelompok awal"
        : targetGroup.name
    };
  }

  function getMission03State() {
    const { participant, participants } = requireCurrentParticipant();
    const records = readMission03Progress();
    const mission02Record = getCurrentRecord(participant.id, readProgress());
    if (!mission02Record || mission02Record.completionStatus !== "completed") {
      return {
        status: "locked",
        message: "Selesaikan Mission 02 terlebih dahulu sebelum memulai misi ini."
      };
    }
    if (currentCompletedAssignmentNeedsReview(participant, mission02Record, participants)) {
      return {
        status: "locked",
        message: "Companion-mu sedang ditinjau panitia. Tunggu arahan panitia, ya!"
      };
    }
    if (!readMissionStatus("mission-03").active) {
      return {
        status: "locked",
        message: "Misi ini belum dibuka. Tunggu arahan dari panitia, ya!"
      };
    }
    const assignment = getCurrentAssignment(participant, participants);
    if (!assignment.valid || assignment.assignment.id !== mission02Record.assignmentId ||
      assignment.assignment.updatedAt !== mission02Record.assignmentUpdatedAt) {
      return {
        status: "locked",
        message: "Companion-mu sedang ditinjau panitia. Tunggu arahan panitia, ya!"
      };
    }
    const record = getCurrentMission03Record(participant.id, records);
    if (!record) {
      const permission = getEventPermission("mission-03", "start", false);
      if (!permission.allowed) {
        return { status: "locked", message: permission.message };
      }
      return {
        status: "not-started",
        message: "Kamu siap untuk memulai Mission 03.",
        companion: {
          fullName: assignment.target.fullName,
          groupName: window.BloonsParticipantAuth.getGroupForParticipant(assignment.target.id).name || "Kelompok awal"
        }
      };
    }
    if (record.assignmentId !== assignment.assignment.id || record.assignmentUpdatedAt !== assignment.assignment.updatedAt) {
      return {
        status: "locked",
        message: "Companion-mu sedang ditinjau panitia. Tunggu arahan panitia, ya!"
      };
    }
    const permission = getEventPermission("mission-03", "continue", true);
    if (!permission.allowed && record.answerStatus !== "completed") {
      return { status: "locked", message: permission.message };
    }
    if (record.answerStatus === "completed") {
      return {
        status: "completed",
        message: "Jawabanmu sudah dikonfirmasi companion-mu. Bagian pengiriman jawaban Mission 03 selesai.",
        companion: {
          fullName: assignment.target.fullName,
          groupName: window.BloonsParticipantAuth.getGroupForParticipant(assignment.target.id).name || "Kelompok awal"
        }
      };
    }
    if (record.answerStatus === "waiting-for-confirmation") {
      return {
        status: "waiting-for-confirmation",
        message: "Jawabanmu berhasil dikirim! Sekarang minta companion-mu untuk membuka akunnya dan mengonfirmasi jawaban tersebut, ya.",
        companion: {
          fullName: assignment.target.fullName,
          groupName: window.BloonsParticipantAuth.getGroupForParticipant(assignment.target.id).name || "Kelompok awal"
        },
        answer: record.answer
      };
    }
    if (record.answerStatus === "revision-required") {
      return {
        status: "revision-required",
        message: "Companion-mu merasa jawaban yang kamu masukkan belum sesuai. Yuk, temui kembali temanmu dan perbaiki jawabannya.",
        companion: {
          fullName: assignment.target.fullName,
          groupName: window.BloonsParticipantAuth.getGroupForParticipant(assignment.target.id).name || "Kelompok awal"
        },
        answer: record.answer
      };
    }
    return {
      status: record.answerStatus === "in-progress" ? "in-progress" : "not-started",
      message: record.answerStatus === "in-progress" ? "Kamu sudah siap untuk menuliskan jawaban." : "Kamu siap untuk memulai Mission 03.",
      companion: {
        fullName: assignment.target.fullName,
        groupName: window.BloonsParticipantAuth.getGroupForParticipant(assignment.target.id).name || "Kelompok awal"
      },
      answer: record.answer || ""
    };
  }

  function readMission03Progress() {
    const value = parseStorage("bloons.mission-03-progress.v1", "Progress Mission 03");
    if (value === null) return [];
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.progress)) {
      throw new Error("Format progress Mission 03 tidak dikenali.");
    }
    const seenIds = new Set();
    const seenParticipants = new Set();
    return value.progress.map((record, index) => {
      if (!record || typeof record !== "object" || Array.isArray(record) ||
        typeof record.progressId !== "string" || !assignmentIdPattern.test(record.progressId) ||
        typeof record.participantId !== "string" || !participantIdPattern.test(record.participantId) ||
        record.missionId !== "mission-03" ||
        typeof record.companionId !== "string" || !participantIdPattern.test(record.companionId) ||
        typeof record.assignmentId !== "string" || !assignmentIdPattern.test(record.assignmentId) ||
        !isValidTimestamp(record.assignmentUpdatedAt) ||
        !["in-progress", "waiting-for-confirmation", "revision-required", "completed"].includes(record.answerStatus) ||
        !isValidTimestamp(record.startedAt) ||
        !(record.submittedAt === null || isValidTimestamp(record.submittedAt)) ||
        !(record.confirmedAt === null || isValidTimestamp(record.confirmedAt)) ||
        !(record.rejectedAt === null || isValidTimestamp(record.rejectedAt)) ||
        !isValidTimestamp(record.updatedAt) ||
        typeof record.answer !== "string" ||
        (record.version !== undefined &&
          (!Number.isSafeInteger(record.version) || record.version < 0 || record.version > 1000000)) ||
        !Array.isArray(record.revisionHistory)) {
        throw new Error(`Progress Mission 03 nomor ${index + 1} tidak valid.`);
      }
      const participantKey = `${record.participantId}\u0000${record.missionId}`;
      if (seenParticipants.has(participantKey)) {
        throw new Error("Progress Mission 03 peserta tercatat lebih dari sekali.");
      }
      if (seenIds.has(record.progressId)) {
        throw new Error("Ada ID progress Mission 03 yang tercatat lebih dari sekali.");
      }
      seenIds.add(record.progressId);
      seenParticipants.add(participantKey);
      return {
        progressId: record.progressId,
        participantId: record.participantId,
        missionId: record.missionId,
        companionId: record.companionId,
        assignmentId: record.assignmentId,
        assignmentUpdatedAt: record.assignmentUpdatedAt,
        answerStatus: record.answerStatus,
        version: getMission03Version(record),
        answer: record.answer,
        startedAt: record.startedAt,
        submittedAt: record.submittedAt,
        confirmedAt: record.confirmedAt,
        confirmedByParticipantId: record.confirmedByParticipantId || null,
        rejectedAt: record.rejectedAt || null,
        updatedAt: record.updatedAt,
        revisionHistory: record.revisionHistory
      };
    });
  }

  function saveMission03Progress(records) {
    const normalized = readMission03Progress();
    const nextRecords = records.map((record) => ({
      progressId: record.progressId,
      participantId: record.participantId,
      missionId: record.missionId,
      companionId: record.companionId,
      assignmentId: record.assignmentId,
      assignmentUpdatedAt: record.assignmentUpdatedAt,
      answerStatus: record.answerStatus,
      version: getMission03Version(record),
      answer: record.answer,
      startedAt: record.startedAt,
      submittedAt: record.submittedAt,
      confirmedAt: record.confirmedAt,
      confirmedByParticipantId: record.confirmedByParticipantId || null,
      rejectedAt: record.rejectedAt || null,
      updatedAt: record.updatedAt,
      revisionHistory: Array.isArray(record.revisionHistory) ? record.revisionHistory : []
    }));
    localStorage.setItem("bloons.mission-03-progress.v1", JSON.stringify({
      schemaVersion: 1,
      progress: nextRecords
    }));
    document.dispatchEvent(new CustomEvent("bloons:mission-03-progress-changed"));
    return nextRecords;
  }

  function getMission03Version(record) {
    if (Number.isSafeInteger(record.version)) return record.version;
    const revisionCount = Array.isArray(record.revisionHistory) ? record.revisionHistory.length : 0;
    if (record.answerStatus === "in-progress" && !record.submittedAt) return 0;
    return Math.max(1, revisionCount + (record.answerStatus === "revision-required" ? 0 : 1));
  }

  function getCurrentMission03Record(participantId, records) {
    return records.find((record) => record.participantId === participantId && record.missionId === "mission-03") || null;
  }

  function getPendingConfirmations(participantId, records, participants) {
    const assignments = readAssignments();
    const pending = records.filter((record) =>
      record.companionId === participantId &&
      record.answerStatus === "waiting-for-confirmation" &&
      assignments.some((assignment) =>
        assignment.participantId === record.participantId &&
        assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt &&
        assignment.status === "assigned"
      )
    ).sort((first, second) =>
      new Date(second.submittedAt || second.updatedAt).getTime() -
      new Date(first.submittedAt || first.updatedAt).getTime()
    );
    const participantById = new Map(participants.map((entry) => [entry.id, entry]));
    return pending.map((record) => ({
      progressId: record.progressId,
      senderName: participantById.get(record.participantId)?.fullName || "Peserta",
      answer: record.answer,
      version: getMission03Version(record),
      submittedAt: record.submittedAt || record.updatedAt
    }));
  }

  function hasConfirmedIncomingAnswer(participantId, records) {
    const assignments = readAssignments();
    return records.some((record) => {
      if (record.participantId === participantId || record.companionId !== participantId ||
        record.answerStatus !== "completed" ||
        record.confirmedByParticipantId !== participantId) return false;
      return assignments.some((assignment) =>
        assignment.participantId === record.participantId &&
        assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt &&
        assignment.status === "assigned"
      );
    });
  }

  function safeMission03Record(record) {
    return record ? {
      progressId: record.progressId,
      participantId: record.participantId,
      missionId: record.missionId,
      companionId: record.companionId,
      assignmentId: record.assignmentId,
      assignmentUpdatedAt: record.assignmentUpdatedAt,
      answerStatus: record.answerStatus,
      version: getMission03Version(record),
      answer: record.answer,
      startedAt: record.startedAt,
      submittedAt: record.submittedAt,
      confirmedAt: record.confirmedAt,
      confirmedByParticipantId: record.confirmedByParticipantId || null,
      rejectedAt: record.rejectedAt || null,
      updatedAt: record.updatedAt,
      revisionHistory: Array.isArray(record.revisionHistory) ? record.revisionHistory : []
    } : null;
  }

  function initializeMission03Record(participant, assignmentState, existingRecord) {
    const now = new Date().toISOString();
    return {
      progressId: existingRecord ? existingRecord.progressId : `mission-03-${participant.id}`,
      participantId: participant.id,
      missionId: "mission-03",
      companionId: assignmentState.target.id,
      assignmentId: assignmentState.assignment.id,
      assignmentUpdatedAt: assignmentState.assignment.updatedAt,
      answerStatus: existingRecord ? existingRecord.answerStatus : "in-progress",
      version: existingRecord ? getMission03Version(existingRecord) : 0,
      answer: existingRecord ? existingRecord.answer : "",
      startedAt: existingRecord ? existingRecord.startedAt : now,
      submittedAt: existingRecord ? existingRecord.submittedAt : null,
      confirmedAt: existingRecord ? existingRecord.confirmedAt : null,
      confirmedByParticipantId: existingRecord ? existingRecord.confirmedByParticipantId : null,
      rejectedAt: existingRecord ? existingRecord.rejectedAt : null,
      updatedAt: now,
      revisionHistory: Array.isArray(existingRecord && existingRecord.revisionHistory) ? existingRecord.revisionHistory.slice() : []
    };
  }

  function startMission03() {
    const { participant, participants } = requireCurrentParticipant();
    if (!readMissionStatus("mission-03").active) {
      return { success: false, reason: "mission-locked" };
    }
    if (getCurrentState().status !== "completed") {
      return { success: false, reason: "mission-02-incomplete" };
    }
    const assignmentState = getCurrentAssignment(participant, participants);
    if (!assignmentState.valid) {
      return { success: false, reason: assignmentState.reason };
    }
    const records = readMission03Progress();
    const existing = getCurrentMission03Record(participant.id, records);
    if (existing && existing.answerStatus === "completed") {
      return { success: true, record: safeMission03Record(existing) };
    }
    const permission = getEventPermission(
      "mission-03",
      existing ? "continue" : "start",
      Boolean(existing)
    );
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    const nextRecord = initializeMission03Record(participant, assignmentState, existing);
    const nextRecords = existing
      ? records.map((record) => record.progressId === existing.progressId ? nextRecord : record)
      : [...records, nextRecord];
    saveMission03Progress(nextRecords);
    return { success: true, record: safeMission03Record(nextRecord) };
  }

  function submitMission03Answer(value) {
    const answer = typeof value === "string" ? value.trim() : "";
    if (!answer) return { success: false, reason: "empty-answer" };
    if (answer.length < 10) return { success: false, reason: "short-answer" };
    if (answer.length > 500) return { success: false, reason: "long-answer" };

    const { participant, participants } = requireCurrentParticipant();
    const mission02State = getCurrentState();
    if (mission02State.status !== "completed" || mission02State.needsReview) {
      return { success: false, reason: "mission-02-incomplete" };
    }
    if (!readMissionStatus("mission-03").active) {
      return { success: false, reason: "mission-locked" };
    }
    const assignmentState = getCurrentAssignment(participant, participants);
    if (!assignmentState.valid) {
      return { success: false, reason: assignmentState.reason };
    }
    const records = readMission03Progress();
    let record = getCurrentMission03Record(participant.id, records);
    const alreadyStarted = Boolean(record);
    if (!record) {
      record = initializeMission03Record(participant, assignmentState, null);
    }
    if (record.answerStatus === "completed") {
      return { success: true, alreadyCompleted: true, record: safeMission03Record(record) };
    }
    if (record.answerStatus === "waiting-for-confirmation") {
      return { success: false, reason: "waiting-for-confirmation" };
    }
    const permission = getEventPermission(
      "mission-03",
      record.answerStatus === "revision-required" ? "revise" : "submit",
      alreadyStarted
    );
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    const revisionHistory = Array.isArray(record.revisionHistory) ? [...record.revisionHistory] : [];
    if (record.answer && record.answerStatus === "revision-required") {
      const alreadyRecorded = revisionHistory.some((revision) =>
        revision.answer === record.answer &&
        revision.rejectedAt === (record.rejectedAt || record.updatedAt)
      );
      if (!alreadyRecorded) {
        revisionHistory.push({
          answer: record.answer,
          rejectedAt: record.rejectedAt || record.updatedAt,
          status: "revision-required",
          version: getMission03Version(record)
        });
      }
    }
    const now = new Date().toISOString();
    const nextRecord = {
      ...record,
      companionId: assignmentState.target.id,
      assignmentId: assignmentState.assignment.id,
      assignmentUpdatedAt: assignmentState.assignment.updatedAt,
      answer,
      answerStatus: "waiting-for-confirmation",
      version: getMission03Version(record) + 1,
      submittedAt: now,
      rejectedAt: null,
      confirmedAt: null,
      confirmedByParticipantId: null,
      updatedAt: now,
      revisionHistory: revisionHistory.slice(-10)
    };
    const nextRecords = record.progressId
      ? records.map((entry) => entry.progressId === record.progressId ? nextRecord : entry)
      : [...records, nextRecord];
    saveMission03Progress(nextRecords);
    return {
      success: true,
      alreadyCompleted: false,
      record: safeMission03Record(nextRecord)
    };
  }

  function getPendingConfirmationsForCurrentParticipant() {
    const { participant, participants } = requireCurrentParticipant();
    const records = readMission03Progress();
    return getPendingConfirmations(participant.id, records, participants);
  }

  function getPendingConfirmationForCurrentParticipant() {
    return getPendingConfirmationsForCurrentParticipant()[0] || null;
  }

  function getMission03AdminData() {
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      throw new Error("Akses admin diperlukan untuk melihat progress Mission 03.");
    }
    const participants = readParticipants().map((participant) => ({
      id: participant.id,
      fullName: participant.fullName,
      division: participant.division,
      status: participant.status
    }));
    const assignments = readAssignments();
    const progress = readMission03Progress();
    const participantIds = new Set(participants.map((participant) => participant.id));
    const { groups } = readGroups(participantIds);
    const participantById = new Map(participants.map((participant) => [participant.id, participant]));
    const assignmentByParticipantId = new Map(assignments.map((assignment) => [assignment.participantId, assignment]));
    const targetByParticipantId = new Map(assignments.map((assignment) => [assignment.participantId, participantById.get(assignment.targetParticipantId)]));
    const groupNameById = new Map(groups.map((group) => [group.id, group.name]));
    const groupByParticipantId = new Map();
    groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        if (!groupByParticipantId.has(participantId)) groupByParticipantId.set(participantId, group.id);
      });
    });
    return {
      participants,
      groups,
      assignments,
      progress,
      participantById,
      assignmentByParticipantId,
      targetByParticipantId,
      groupByParticipantId,
      groupNameById
    };
  }

  function confirmMission03Answer(recordId) {
    const { participant } = requireCurrentParticipant();
    const records = readMission03Progress();
    const record = records.find((entry) => entry.progressId === recordId &&
      entry.companionId === participant.id &&
      entry.answerStatus === "waiting-for-confirmation");
    if (!record) return { success: false, reason: "not-found" };
    const permission = getEventPermission("mission-03", "respond", true);
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    const participants = readParticipants();
    const participantById = new Map(participants.map((entry) => [entry.id, entry]));
    const sender = participantById.get(record.participantId);
    if (!sender) return { success: false, reason: "participant-missing" };
    const assignment = readAssignments().find((entry) =>
      entry.participantId === record.participantId &&
      entry.targetParticipantId === participant.id &&
      entry.status === "assigned"
    );
    if (!assignment || assignment.id !== record.assignmentId ||
      assignment.updatedAt !== record.assignmentUpdatedAt) {
      return { success: false, reason: "assignment-invalid" };
    }
    const now = new Date().toISOString();
    const nextRecord = {
      ...record,
      answerStatus: "completed",
      confirmedAt: now,
      confirmedByParticipantId: participant.id,
      rejectedAt: null,
      updatedAt: now
    };
    saveMission03Progress(records.map((entry) => entry.progressId === record.progressId ? nextRecord : entry));
    return { success: true, record: safeMission03Record(nextRecord) };
  }

  function rejectMission03Answer(recordId) {
    const { participant } = requireCurrentParticipant();
    const records = readMission03Progress();
    const record = records.find((entry) => entry.progressId === recordId &&
      entry.companionId === participant.id &&
      entry.answerStatus === "waiting-for-confirmation");
    if (!record) return { success: false, reason: "not-found" };
    const permission = getEventPermission("mission-03", "respond", true);
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    const participants = readParticipants();
    const participantById = new Map(participants.map((entry) => [entry.id, entry]));
    const sender = participantById.get(record.participantId);
    if (!sender) return { success: false, reason: "participant-missing" };
    const assignment = readAssignments().find((entry) =>
      entry.participantId === record.participantId &&
      entry.targetParticipantId === participant.id &&
      entry.status === "assigned"
    );
    if (!assignment || assignment.id !== record.assignmentId ||
      assignment.updatedAt !== record.assignmentUpdatedAt) {
      return { success: false, reason: "assignment-invalid" };
    }
    const now = new Date().toISOString();
    const nextRecord = {
      ...record,
      answerStatus: "revision-required",
      rejectedAt: now,
      confirmedAt: null,
      confirmedByParticipantId: null,
      updatedAt: now,
      revisionHistory: Array.isArray(record.revisionHistory) ? [...record.revisionHistory, {
        answer: record.answer,
        rejectedAt: now,
        status: "revision-required",
        version: getMission03Version(record)
      }].slice(-10) : [{
        answer: record.answer,
        rejectedAt: now,
        status: "revision-required",
        version: getMission03Version(record)
      }]
    };
    saveMission03Progress(records.map((entry) => entry.progressId === record.progressId ? nextRecord : entry));
    return { success: true, record: safeMission03Record(nextRecord) };
  }

  function consumeAttempt(participantId) {
    const key = `${attemptStoragePrefix}${participantId}`;
    let state = { attempts: [], cooldownUntil: 0 };
    const savedValue = sessionStorage.getItem(key);
    if (savedValue !== null) {
      let parsed;
      try {
        parsed = JSON.parse(savedValue);
      } catch (error) {
        throw new Error("Pengaturan keamanan percobaan kode tidak bisa dibaca.");
      }
      if (!parsed || !Array.isArray(parsed.attempts) ||
        parsed.attempts.some((time) => !Number.isFinite(time)) ||
        !Number.isFinite(parsed.cooldownUntil)) {
        throw new Error("Pengaturan keamanan percobaan kode tidak valid.");
      }
      state = parsed;
    }

    const now = Date.now();
    if (state.cooldownUntil > now) {
      return { allowed: false, waitSeconds: Math.ceil((state.cooldownUntil - now) / 1000) };
    }
    const recentAttempts = state.attempts.filter((time) => now - time < 60000);
    const lastAttempt = recentAttempts[recentAttempts.length - 1];
    if (lastAttempt && now - lastAttempt < 900) {
      return { allowed: false, waitSeconds: 1 };
    }
    if (recentAttempts.length >= 8) {
      const cooldownUntil = now + 10000;
      sessionStorage.setItem(key, JSON.stringify({
        attempts: [],
        cooldownUntil
      }));
      return { allowed: false, waitSeconds: 10 };
    }
    recentAttempts.push(now);
    sessionStorage.setItem(key, JSON.stringify({
      attempts: recentAttempts,
      cooldownUntil: 0
    }));
    return { allowed: true, waitSeconds: 0 };
  }

  function safeRecord(record) {
    return record ? {
      completionStatus: record.completionStatus,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
      updatedAt: record.updatedAt
    } : null;
  }

  function getCurrent() {
    const { participant } = requireCurrentParticipant();
    return safeRecord(getCurrentRecord(participant.id, readProgress()));
  }

  function start() {
    const { participant, participants } = requireCurrentParticipant();
    const missionStatus = readMissionStatus();
    if (!missionStatus.active) return { success: false, reason: "mission-locked" };
    if (!hasCompletedMission01(participant.id)) {
      return { success: false, reason: "mission-01-incomplete" };
    }
    const assignmentState = getCurrentAssignment(participant, participants);
    if (!assignmentState.valid) {
      return { success: false, reason: assignmentState.reason };
    }
    const records = readProgress();
    const existing = getCurrentRecord(participant.id, records);
    if (existing && existing.completionStatus === "completed") {
      return { success: true, record: safeRecord(existing) };
    }
    const permission = getEventPermission(
      missionId,
      existing ? "continue" : "start",
      Boolean(existing)
    );
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    if (existing && existing.assignmentId === assignmentState.assignment.id &&
      existing.assignmentUpdatedAt === assignmentState.assignment.updatedAt) {
      return { success: true, record: safeRecord(existing) };
    }
    const now = new Date().toISOString();
    const nextRecord = {
      progressId: existing ? existing.progressId : `progress-${missionId}-${participant.id}`,
      participantId: participant.id,
      missionId,
      assignmentId: assignmentState.assignment.id,
      assignmentUpdatedAt: assignmentState.assignment.updatedAt,
      completionStatus: "in-progress",
      startedAt: existing ? existing.startedAt : now,
      completedAt: null,
      updatedAt: now
    };
    const nextRecords = existing
      ? records.map((record) => record.progressId === existing.progressId ? nextRecord : record)
      : [...records, nextRecord];
    saveProgress(nextRecords);
    return { success: true, record: safeRecord(nextRecord) };
  }

  async function submitCode(value) {
    const code = normalizePin(value);
    if (!code) return { success: false, reason: "empty-code" };

    const { participant, participants } = requireCurrentParticipant();
    const missionStatus = readMissionStatus();
    if (!missionStatus.active) return { success: false, reason: "mission-locked" };
    if (!hasCompletedMission01(participant.id)) {
      return { success: false, reason: "mission-01-incomplete" };
    }
    const assignmentState = getCurrentAssignment(participant, participants);
    if (!assignmentState.valid) {
      return { success: false, reason: assignmentState.reason };
    }

    const records = readProgress();
    const existing = getCurrentRecord(participant.id, records);
    if (existing && existing.completionStatus === "completed") {
      return {
        success: true,
        alreadyCompleted: true,
        record: safeRecord(existing)
      };
    }
    const permission = getEventPermission(
      missionId,
      existing ? "continue" : "start",
      Boolean(existing)
    );
    if (!permission.allowed) {
      return { success: false, reason: "event-restricted", message: permission.message };
    }
    const attempt = consumeAttempt(participant.id);
    if (!attempt.allowed) {
      return { success: false, reason: "rate-limited", waitSeconds: attempt.waitSeconds };
    }

    const verification = window.BloonsParticipantAuth.verifyCompanionPin(
      code,
      assignmentState.target.id
    );
    if (!verification.valid) {
      if (verification.reason === "wrong-target") {
        return { success: false, reason: "wrong-target" };
      }
      return { success: false, reason: "wrong-target" };
    }

    const now = new Date().toISOString();
    const completedRecord = {
      progressId: existing ? existing.progressId : `progress-${missionId}-${participant.id}`,
      participantId: participant.id,
      missionId,
      assignmentId: assignmentState.assignment.id,
      assignmentUpdatedAt: assignmentState.assignment.updatedAt,
      completionStatus: "in-progress",
      pinVerified: true,
      startedAt: existing ? existing.startedAt : now,
      completedAt: null,
      updatedAt: now
    };
    const nextRecords = existing
      ? records.map((record) => record.progressId === existing.progressId ? completedRecord : record)
      : [...records, completedRecord];
    saveProgress(nextRecords);
    return {
      success: true,
      alreadyCompleted: false,
      record: safeRecord(completedRecord)
    };
  }

  function getAdminData() {
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      throw new Error("Akses admin diperlukan untuk melihat progress Mission 02.");
    }
    const participants = readParticipants().map((participant) => ({
      id: participant.id,
      fullName: participant.fullName,
      division: participant.division,
      status: participant.status,
      hasPin: Boolean(normalizePin(participant.pin))
    }));
    const participantIds = new Set(participants.map((participant) => participant.id));
    const { groups } = readGroups(participantIds);
    const assignments = readAssignments();
    const progress = readProgress();
    return { participants, groups, assignments, progress };
  }

  window.BloonsMission02Progress = Object.freeze({
    storageKey,
    getCurrent,
    getCurrentState,
    getCompanionForCurrentParticipant,
    getMission03State,
    getPendingConfirmationsForCurrentParticipant,
    getPendingConfirmationForCurrentParticipant,
    getMission03AdminData,
    start,
    startMission03,
    submitMission03Answer,
    confirmMission03Answer,
    rejectMission03Answer,
    getAdminData,
    submitCode
  });
})();

"use strict";

(() => {
  const instructionsPanel = document.querySelector("#mission-03-instructions-panel");
  const answerPanel = document.querySelector("#mission-03-answer-panel");
  const lockedPanel = document.querySelector("#mission-03-locked-panel");
  const completePanel = document.querySelector("#mission-03-complete-panel");
  const feedback = document.querySelector("#mission-03-page-feedback");
  const companionCard = document.querySelector("#mission-03-companion-card");
  const companionName = document.querySelector("#mission-03-companion-name");
  const companionGroup = document.querySelector("#mission-03-companion-group");
  const startButton = document.querySelector("#mission-03-start");
  const answerForm = document.querySelector("#mission-03-answer-form");
  const answerInput = document.querySelector("#mission-03-answer-input");
  const answerStatusText = document.querySelector("#mission-03-answer-status");
  const confirmationPanel = document.querySelector("#mission-03-confirmation-panel");
  const confirmationList = document.querySelector("#mission-03-confirmation-list");
  const confirmationEmpty = document.querySelector("#mission-03-confirmation-empty");

  if (!instructionsPanel && !answerPanel && !confirmationPanel) return;
  if ((instructionsPanel && (!lockedPanel || !completePanel || !feedback || !companionCard || !companionName || !companionGroup || !startButton)) ||
    (answerPanel && (!lockedPanel || !completePanel || !feedback || !answerForm || !answerInput || !answerStatusText)) ||
    (confirmationPanel && (!confirmationList || !confirmationEmpty))) {
    throw new Error("Mission 03 page markup is incomplete.");
  }

  function showCompanion(state) {
    if (!state.companion || !state.companion.fullName) return false;
    companionName.textContent = state.companion.fullName;
    companionGroup.textContent = state.companion.groupName || "Kelompok awal";
    companionCard.hidden = false;
    return true;
  }

  function showState(state) {
    instructionsPanel.hidden = true;
    answerPanel.hidden = true;
    lockedPanel.hidden = true;
    completePanel.hidden = true;
    if (companionCard) companionCard.hidden = true;
    feedback.textContent = "";
    answerStatusText.textContent = "";
    answerStatusText.hidden = true;
    if (answerInput) {
      answerInput.value = "";
      answerInput.removeAttribute("readonly");
      answerInput.removeAttribute("aria-invalid");
    }
    if (answerForm) {
      const submitButton = answerForm.querySelector("button[type='submit']");
      if (submitButton) submitButton.disabled = false;
    }

    if (state.status === "locked") {
      const lockMessage = document.querySelector("#mission-03-locked-message");
      lockMessage.textContent = state.message;
      lockedPanel.hidden = false;
      return;
    }
    if (state.status === "completed") {
      completePanel.hidden = false;
      return;
    }
    if (!showCompanion(state)) {
      const lockMessage = document.querySelector("#mission-03-locked-message");
      lockMessage.textContent = "Companion-mu belum dapat ditampilkan. Hubungi panitia.";
      lockedPanel.hidden = false;
      return;
    }
    if (state.status === "waiting-for-confirmation") {
      answerStatusText.textContent = "Jawabanmu sudah dikirim dan menunggu konfirmasi companion-mu.";
      answerStatusText.hidden = false;
      answerPanel.hidden = false;
      if (answerInput) {
        answerInput.value = state.answer || "";
        answerInput.setAttribute("readonly", "readonly");
      }
      const submitButton = answerForm.querySelector("button[type='submit']");
      if (submitButton) submitButton.disabled = true;
      return;
    }

    if (state.status === "revision-required") {
      answerStatusText.textContent = "Companion-mu merasa jawaban yang kamu masukkan belum sesuai. Silakan perbaiki jawabannya.";
      answerStatusText.hidden = false;
      answerPanel.hidden = false;
      if (answerInput) {
        answerInput.value = state.answer || "";
        answerInput.removeAttribute("readonly");
      }
      const submitButton = answerForm.querySelector("button[type='submit']");
      if (submitButton) submitButton.disabled = false;
      return;
    }

    if (state.status === "in-progress") {
      answerPanel.hidden = false;
      if (answerInput) {
        answerInput.value = state.answer || "";
        answerInput.removeAttribute("readonly");
      }
      const submitButton = answerForm.querySelector("button[type='submit']");
      if (submitButton) submitButton.disabled = false;
      return;
    }

    instructionsPanel.hidden = false;
    answerPanel.hidden = true;
  }

  function renderInbox() {
    const pending = window.BloonsMission02Progress.getPendingConfirmationsForCurrentParticipant();
    confirmationList.replaceChildren();
    pending.forEach((submission) => {
      const item = document.createElement("article");
      item.className = "mission-03-inbox-item";

      const heading = document.createElement("div");
      heading.className = "mission-03-inbox-heading";
      const sender = document.createElement("h3");
      sender.textContent = submission.senderName;
      const version = document.createElement("span");
      version.className = "mission-03-inbox-version";
      version.textContent = `Versi ${submission.version}`;
      heading.append(sender, version);

      const submittedAt = document.createElement("p");
      submittedAt.className = "mission-03-inbox-meta";
      submittedAt.textContent = `Dikirim ${new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(submission.submittedAt))}`;

      const answer = document.createElement("p");
      answer.className = "mission-03-inbox-answer";
      answer.textContent = submission.answer || "Jawaban tidak tersedia.";

      const actions = document.createElement("div");
      actions.className = "mission-03-inbox-actions";
      const confirm = document.createElement("button");
      confirm.className = "button button-yellow";
      confirm.type = "button";
      confirm.dataset.mission03Approval = "confirm";
      confirm.dataset.progressId = submission.progressId;
      confirm.textContent = "KONFIRMASI JAWABAN";
      const reject = document.createElement("button");
      reject.className = "participant-secondary-button";
      reject.type = "button";
      reject.dataset.mission03Approval = "revise";
      reject.dataset.progressId = submission.progressId;
      reject.textContent = "MINTA PERBAIKAN";
      actions.append(confirm, reject);

      item.append(heading, submittedAt, answer, actions);
      confirmationList.append(item);
    });
    confirmationEmpty.hidden = pending.length !== 0;
  }

  function render() {
    try {
      const state = window.BloonsMission02Progress.getMission03State();
      showState(state);
      renderInbox();
      if (window.BloonsEventControl.getSettings().gameStatus === "paused") {
        const notice = "Permainan sedang dihentikan sementara oleh panitia. Progresmu tetap tersimpan.";
        if (!feedback.textContent.includes("dihentikan sementara")) {
          feedback.textContent = [feedback.textContent, notice].filter(Boolean).join(" ");
        }
      }
    } catch (error) {
      console.error("Could not load Mission 03.", error);
      instructionsPanel.hidden = true;
      answerPanel.hidden = true;
      lockedPanel.hidden = true;
      completePanel.hidden = true;
      if (companionCard) companionCard.hidden = true;
      feedback.textContent = error.message || "Mission 03 belum dapat dimuat. Hubungi panitia.";
      confirmationList.replaceChildren();
      confirmationEmpty.textContent = "Kotak konfirmasi belum dapat dimuat. Coba muat ulang halaman atau hubungi panitia.";
      confirmationEmpty.hidden = false;
    }
  }

  if (startButton) {
    startButton.addEventListener("click", (event) => {
      event.preventDefault();
      const result = window.BloonsMission02Progress.startMission03();
      if (!result.success) {
        const state = window.BloonsMission02Progress.getMission03State();
        showState(state);
        feedback.textContent = result.message || "Misi belum dapat dimulai. Silakan cek kondisi misi dan hubungi panitia bila perlu.";
        return;
      }
      render();
    });
  }

  if (answerForm) {
    answerForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!answerInput) return;
      answerInput.removeAttribute("aria-invalid");
      const result = window.BloonsMission02Progress.submitMission03Answer(answerInput.value);
      if (result.success) {
        answerInput.value = "";
        render();
        feedback.textContent = "Jawabanmu berhasil dikirim. Minta companion-mu memeriksa dan mengonfirmasinya melalui akunnya.";
        return;
      }
      const messages = {
        "empty-answer": "Jawaban wajib diisi.",
        "short-answer": "Jawaban minimal 10 karakter agar tidak terlalu singkat.",
        "long-answer": "Jawaban maksimal 500 karakter. Silakan singkat agar lebih jelas.",
        "mission-locked": "Mission 03 belum dibuka. Tunggu arahan dari panitia, ya!",
        "event-restricted": result.message,
        "mission-02-incomplete": "Selesaikan Mission 02 terlebih dahulu sebelum melanjutkan.",
        "waiting-for-confirmation": "Jawabanmu sedang menunggu konfirmasi companion-mu.",
        "assignment-missing": "Companion-mu belum ditentukan panitia.",
        "assignment-needs-review": "Pengaturan companion sedang ditinjau panitia. Coba lagi nanti.",
        "assignment-invalid": "Companion-mu belum dapat ditampilkan. Hubungi panitia, ya!"
      };
      feedback.textContent = messages[result.reason] || "Jawaban belum dapat dikirim. Coba lagi atau hubungi panitia.";
      answerInput.setAttribute("aria-invalid", "true");
      answerInput.focus();
    });

    answerInput.addEventListener("input", () => {
      feedback.textContent = "";
      answerInput.removeAttribute("aria-invalid");
    });
  }

  if (confirmationPanel) {
    confirmationPanel.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mission03-approval]");
      if (!button) return;
      const action = button.dataset.mission03Approval;
      const result = action === "confirm"
        ? window.BloonsMission02Progress.confirmMission03Answer(button.dataset.progressId)
        : window.BloonsMission02Progress.rejectMission03Answer(button.dataset.progressId);
      render();
      if (result.success) {
        feedback.textContent = action === "confirm"
          ? "Jawaban berhasil dikonfirmasi. Terima kasih sudah memastikan isinya sesuai."
          : "Jawaban diminta untuk diperbaiki. Ajak pengirim berdiskusi sebelum ia mengirim ulang.";
        return;
      }
      feedback.textContent = result.message ||
        "Tindakan tidak dapat diproses. Pastikan jawaban masih menunggu konfirmasi, lalu coba lagi.";
    });
  }

  window.addEventListener("storage", (event) => {
    if (event.key === "bloons.mission-03-progress.v1" || event.key === "bloons.mission-02-progress.v1" ||
      event.key === "bloons.missions.v1" || event.key === "bloons.companion-assignments.v1" ||
      event.key === window.BloonsEventControl.storageKey) {
      render();
    }
  });
  ["bloons:mission-02-progress-changed", "bloons:mission-03-progress-changed",
    "bloons:event-control-changed"].forEach((eventName) => {
    document.addEventListener(eventName, render);
  });

  render();
})();

"use strict";

(() => {
  const instructionsPanel = document.querySelector("#mission-02-instructions-panel");
  const instructionsLockPanel = document.querySelector("#mission-02-locked-panel");
  const instructionsCompletePanel = document.querySelector("#mission-02-complete-panel");
  const instructionsCompleteReviewNote = document.querySelector("#mission-02-complete-review-note");
  const instructionsFeedback = document.querySelector("#mission-02-page-feedback");
  const companionCard = document.querySelector("#mission-02-companion-card");
  const companionName = document.querySelector("#mission-02-companion-name");
  const companionGroup = document.querySelector("#mission-02-companion-group");
  const codePanel = document.querySelector("#mission-02-code-panel");
  const codeLockPanel = document.querySelector("#mission-02-code-locked");
  const codeCompletePanel = document.querySelector("#mission-02-code-complete");
  const codeCompleteReviewNote = document.querySelector("#mission-02-code-complete-review-note");
  const codeError = document.querySelector("#mission-02-code-error");
  const codeForm = document.querySelector("#mission-02-code-form");
  const codeInput = document.querySelector("#mission-02-code-input");
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const missionStorageKey = "bloons.missions.v1";
  const assignmentStorageKey = "bloons.companion-assignments.v1";
  const missionOneProgressStorageKey = "bloons.mission-progress.v1";

  if (!instructionsPanel && !codePanel) return;
  if ((instructionsPanel && (!instructionsLockPanel || !instructionsCompletePanel ||
    !instructionsCompleteReviewNote || !instructionsFeedback || !companionCard ||
    !companionName || !companionGroup)) ||
    (codePanel && (!codeLockPanel || !codeCompletePanel || !codeCompleteReviewNote || !codeError ||
      !codeForm || !codeInput))) {
    throw new Error("Mission 02 page markup is incomplete.");
  }

  function showCompanion() {
    const result = window.BloonsMission02Progress.getCompanionForCurrentParticipant();
    if (!result.success) return result;
    companionName.textContent = result.fullName;
    companionGroup.textContent = result.groupName;
    companionCard.hidden = false;
    return result;
  }

  function showState(state) {
    const isCodePage = Boolean(codePanel);
    const activePanel = isCodePage ? codePanel : instructionsPanel;
    const lockedPanel = isCodePage ? codeLockPanel : instructionsLockPanel;
    const completePanel = isCodePage ? codeCompletePanel : instructionsCompletePanel;
    const completeReviewNote = isCodePage
      ? codeCompleteReviewNote
      : instructionsCompleteReviewNote;
    const feedback = isCodePage ? codeError : instructionsFeedback;
    activePanel.hidden = true;
    lockedPanel.hidden = true;
    completePanel.hidden = true;
    completeReviewNote.hidden = true;
    completeReviewNote.textContent = "";
    if (companionCard) companionCard.hidden = true;
    feedback.textContent = "";

    if (state.status === "locked") {
      const message = isCodePage
        ? document.querySelector("#mission-02-code-locked-message")
        : document.querySelector("#mission-02-locked-message");
      message.textContent = state.message;
      lockedPanel.hidden = false;
      return;
    }
    if (state.status === "completed") {
      completePanel.hidden = false;
      if (state.needsReview) {
        completeReviewNote.textContent =
          "Perubahan companion sedang ditinjau panitia. Hubungi panitia untuk informasi lebih lanjut.";
        completeReviewNote.hidden = false;
        return;
      }
      if (!isCodePage) {
        const result = showCompanion();
        if (!result.success) {
          completeReviewNote.textContent = result.message;
          completeReviewNote.hidden = false;
          return;
        }
        activePanel.hidden = false;
      }
      return;
    }

    if (!isCodePage) {
      const result = showCompanion();
      if (!result.success) {
        const message = document.querySelector("#mission-02-locked-message");
        message.textContent = result.message;
        lockedPanel.hidden = false;
        return;
      }
      activePanel.hidden = false;
      return;
    }

    if (state.pinVerified) {
      activePanel.hidden = true;
      return;
    }

    if (isCodePage) {
      const result = window.BloonsMission02Progress.start();
      if (!result.success) {
        const freshState = window.BloonsMission02Progress.getCurrentState();
        if (freshState.status === "locked") {
          showState(freshState);
          return;
        }
        throw new Error("Misi belum dapat dimulai. Coba kembali atau hubungi panitia.");
      }
    }
    activePanel.hidden = false;
  }

  function render() {
    try {
      showState(window.BloonsMission02Progress.getCurrentState());
      if (window.BloonsEventControl.getSettings().gameStatus === "paused") {
        const feedback = codePanel ? codeError : instructionsFeedback;
        const notice = "Permainan sedang dihentikan sementara oleh panitia. Progresmu tetap tersimpan.";
        if (!feedback.textContent.includes("dihentikan sementara")) {
          feedback.textContent = [feedback.textContent, notice].filter(Boolean).join(" ");
        }
      }
    } catch (error) {
      console.error("Could not load Mission 02.", error);
      const isCodePage = Boolean(codePanel);
      const activePanel = isCodePage ? codePanel : instructionsPanel;
      const lockedPanel = isCodePage ? codeLockPanel : instructionsLockPanel;
      const completePanel = isCodePage ? codeCompletePanel : instructionsCompletePanel;
      const feedback = isCodePage ? codeError : instructionsFeedback;
      activePanel.hidden = true;
      completePanel.hidden = true;
      lockedPanel.hidden = true;
      if (companionCard) companionCard.hidden = true;
      feedback.textContent = error.message || "Misi belum dapat dimuat. Hubungi panitia.";
    }
  }

  if (codeForm) {
    codeForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      codeError.textContent = "";
      codeInput.removeAttribute("aria-invalid");
      if (!codeInput.value.trim()) {
        codeInput.setAttribute("aria-invalid", "true");
        codeError.textContent = "Masukkan PIN yang kamu dapatkan dari companion-mu.";
        codeInput.focus();
        return;
      }

      const submitButton = codeForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      try {
        const result = await window.BloonsMission02Progress.submitCode(codeInput.value);
        if (result.success) {
          codeInput.value = "";
          render();
          return;
        }
        const messages = {
          "empty-code": "Masukkan PIN yang kamu dapatkan dari companion-mu.",
          "not-found": "PIN yang kamu masukkan belum sesuai dengan companion-mu. Coba periksa kembali, ya!",
          "wrong-target": "PIN yang kamu masukkan belum sesuai dengan companion-mu. Coba periksa kembali, ya!",
          "rate-limited": `Terlalu banyak percobaan. Coba lagi dalam ${result.waitSeconds} detik.`,
          "mission-locked": "Misi ini belum dibuka. Tunggu arahan dari panitia, ya!",
          "event-restricted": result.message,
          "mission-01-incomplete": "Selesaikan Mission 01 terlebih dahulu sebelum melanjutkan.",
          "assignment-missing": "Companion-mu belum ditentukan panitia. Hubungi panitia sebelum melanjutkan.",
          "assignment-needs-review": "Pengaturan companion sedang ditinjau panitia. Coba lagi nanti.",
          "assignment-invalid": "Companion-mu belum dapat ditampilkan. Hubungi panitia, ya!"
        };
        if (result.reason === "mission-locked" || result.reason === "mission-01-incomplete" ||
          result.reason.startsWith("assignment-")) {
          render();
          return;
        }
        codeError.textContent = messages[result.reason] ||
          "Kode belum dapat diperiksa. Coba lagi atau hubungi panitia.";
        codeInput.setAttribute("aria-invalid", "true");
        codeInput.focus();
      } catch (error) {
        console.error("Could not validate the Mission 02 PIN.", error);
        codeError.textContent = error.message || "PIN belum dapat diperiksa. Hubungi panitia.";
      } finally {
        submitButton.disabled = false;
      }
    });

    codeInput.addEventListener("input", () => {
      codeError.textContent = "";
      codeInput.removeAttribute("aria-invalid");
    });
  }

  window.addEventListener("storage", (event) => {
    if ([participantStorageKey, groupStorageKey, missionStorageKey,
      assignmentStorageKey, missionOneProgressStorageKey,
      window.BloonsMission02Progress.storageKey,
      window.BloonsEventControl.storageKey].includes(event.key)) {
      render();
    }
  });
  ["bloons:groups-changed", "bloons:companion-assignments-changed",
    "bloons:mission-progress-changed",
    "bloons:mission-02-progress-changed",
    "bloons:event-control-changed"].forEach((eventName) => {
    document.addEventListener(eventName, render);
  });

  render();
})();


"use strict";

(() => {
  const view = document.querySelector("#mission-02-progress-view");
  if (!view) return;

  const errorPanel = document.querySelector("#mission-02-admin-error");
  const totalCount = document.querySelector("#mission-02-admin-total");
  const startedCount = document.querySelector("#mission-02-admin-started");
  const completedCount = document.querySelector("#mission-02-admin-completed");
  const notCompletedCount = document.querySelector("#mission-02-admin-not-completed");
  const completionRate = document.querySelector("#mission-02-admin-rate");
  const orphanNote = document.querySelector("#mission-02-admin-orphan-note");
  const rows = document.querySelector("#mission-02-admin-rows");
  const emptyState = document.querySelector("#mission-02-admin-empty");
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const assignmentStorageKey = "bloons.companion-assignments.v1";

  if (!errorPanel || !totalCount || !startedCount || !completedCount ||
    !notCompletedCount || !completionRate || !orphanNote || !rows || !emptyState) {
    throw new Error("Mission 02 admin progress markup is incomplete.");
  }

  function formatTimestamp(value) {
    if (!value) return "—";
    const timestamp = new Date(value);
    if (!Number.isFinite(timestamp.getTime())) return "—";
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(timestamp);
  }

  function createCell(value, className) {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    cell.textContent = value || "—";
    return cell;
  }

  function getGroupNames(snapshot) {
    const groupByParticipantId = new Map();
    const groupNameById = new Map(snapshot.groups.map((group) => [group.id, group.name]));
    snapshot.groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        if (!groupByParticipantId.has(participantId)) {
          groupByParticipantId.set(participantId, group.id);
        }
      });
    });
    return { groupByParticipantId, groupNameById };
  }

  function isAssignmentValid(assignment, participantById, groupByParticipantId) {
    if (!assignment || assignment.status !== "assigned" ||
      assignment.participantId === assignment.targetParticipantId) return false;
    const participant = participantById.get(assignment.participantId);
    const target = participantById.get(assignment.targetParticipantId);
    if (!participant || !target || participant.status !== "active" ||
      target.status !== "active" || !target.hasPin) return false;
    const participantGroupId = groupByParticipantId.get(participant.id);
    const targetGroupId = groupByParticipantId.get(target.id);
    return Boolean(participantGroupId && targetGroupId &&
      participantGroupId !== targetGroupId);
  }

  function appendRows(snapshot) {
    const participantById = new Map(snapshot.participants.map((participant) =>
      [participant.id, participant]
    ));
    const assignmentByParticipantId = new Map(snapshot.assignments.map((assignment) =>
      [assignment.participantId, assignment]
    ));
    const progressByParticipantId = new Map(snapshot.progress.map((record) =>
      [record.participantId, record]
    ));
    const { groupByParticipantId, groupNameById } = getGroupNames(snapshot);
    const sortedParticipants = [...snapshot.participants].sort((first, second) =>
      first.fullName.localeCompare(second.fullName, "id")
    );
    const completed = sortedParticipants.filter((participant) => {
      const progress = progressByParticipantId.get(participant.id);
      return progress && progress.completionStatus === "completed";
    }).length;
    const started = sortedParticipants.filter((participant) =>
      progressByParticipantId.has(participant.id)
    ).length;
    const orphanProgressCount = snapshot.progress.filter((record) =>
      !participantById.has(record.participantId)
    ).length;
    orphanNote.hidden = orphanProgressCount === 0;
    orphanNote.textContent = orphanProgressCount
      ? `Ada ${orphanProgressCount} catatan progres tanpa data peserta. Periksa data peserta dan penentuan companion; catatan progres tidak dihapus.`
      : "";

    totalCount.textContent = String(sortedParticipants.length);
    startedCount.textContent = String(started);
    completedCount.textContent = String(completed);
    notCompletedCount.textContent = String(sortedParticipants.length - completed);
    completionRate.textContent = sortedParticipants.length
      ? `${Math.round((completed / sortedParticipants.length) * 100)}%`
      : "0%";
    rows.replaceChildren();

    sortedParticipants.forEach((participant, index) => {
      const assignment = assignmentByParticipantId.get(participant.id);
      const target = assignment
        ? participantById.get(assignment.targetParticipantId)
        : null;
      const progress = progressByParticipantId.get(participant.id);
      const targetGroupId = target ? groupByParticipantId.get(target.id) : "";
      const participantGroupId = groupByParticipantId.get(participant.id);
      const assignmentValid = isAssignmentValid(
        assignment,
        participantById,
        groupByParticipantId
      );
      const changedSinceProgress = Boolean(progress && assignment &&
        (progress.assignmentId !== assignment.id ||
          progress.assignmentUpdatedAt !== assignment.updatedAt));
      const needsReview = Boolean(progress && (changedSinceProgress || !assignmentValid));
      let statusLabel = "Belum dimulai";
      let statusClass = "";
      if (progress && progress.completionStatus === "completed") {
        statusLabel = needsReview ? "Selesai · perlu ditinjau" : "Selesai";
        statusClass = needsReview ? "is-review" : "is-completed";
      } else if (progress) {
        statusLabel = needsReview ? "Berlangsung · periksa penentuan companion" : "Sedang berjalan";
        statusClass = needsReview ? "is-review" : "is-in-progress";
      } else if (assignment && !assignmentValid) {
        statusLabel = "Penentuan companion perlu diperiksa";
        statusClass = "is-review";
      }

      const row = document.createElement("tr");
      row.append(
        createCell(String(index + 1)),
        createCell(participant.fullName, "mission-two-admin-name"),
        createCell(groupNameById.get(participantGroupId) || "Belum ditentukan"),
        createCell(participant.division, "mission-two-admin-division"),
        createCell(target ? target.fullName : "Belum ditentukan", "mission-two-admin-name"),
        createCell(targetGroupId ? groupNameById.get(targetGroupId) : "Belum ditentukan"),
        createCell(target ? target.division : "—", "mission-two-admin-division")
      );
      const statusCell = document.createElement("td");
      const status = document.createElement("span");
      status.className = `mission-two-admin-status ${statusClass}`.trim();
      status.textContent = statusLabel;
      statusCell.append(status);
      row.append(statusCell, createCell(formatTimestamp(progress && progress.completedAt)));
      rows.append(row);
    });
    emptyState.hidden = sortedParticipants.length !== 0;
  }

  function render() {
    errorPanel.hidden = true;
    errorPanel.textContent = "";
    try {
      const snapshot = window.BloonsMission02Progress.getAdminData();
      appendRows(snapshot);
    } catch (error) {
      console.error("Could not load Mission 02 admin progress.", error);
      errorPanel.textContent = error.message ||
        "Progres Mission 02 tidak dapat dimuat. Periksa penyimpanan lokal.";
      errorPanel.hidden = false;
      orphanNote.hidden = true;
      orphanNote.textContent = "";
      rows.replaceChildren();
      emptyState.hidden = true;
      [totalCount, startedCount, completedCount, notCompletedCount, completionRate]
        .forEach((element) => {
          element.textContent = "—";
        });
    }
  }

  window.addEventListener("storage", (event) => {
    if ([participantStorageKey, groupStorageKey, assignmentStorageKey,
      window.BloonsMission02Progress.storageKey].includes(event.key)) {
      render();
    }
  });
  ["bloons:participants-changed", "bloons:groups-changed",
    "bloons:companion-assignments-changed",
    "bloons:mission-02-progress-changed"].forEach((eventName) => {
    document.addEventListener(eventName, render);
  });

  render();
})();

"use strict";

(() => {
  const view = document.querySelector("#mission-03-progress-view");
  if (!view) return;

  const errorPanel = document.querySelector("#mission-03-admin-error");
  const totalCount = document.querySelector("#mission-03-admin-total");
  const startedCount = document.querySelector("#mission-03-admin-started");
  const waitingCount = document.querySelector("#mission-03-admin-waiting");
  const revisionCount = document.querySelector("#mission-03-admin-revision");
  const completedCount = document.querySelector("#mission-03-admin-completed");
  const completionRate = document.querySelector("#mission-03-admin-rate");
  const rows = document.querySelector("#mission-03-admin-rows");
  const emptyState = document.querySelector("#mission-03-admin-empty");

  if (!errorPanel || !totalCount || !startedCount || !waitingCount ||
    !revisionCount || !completedCount || !completionRate || !rows || !emptyState) {
    throw new Error("Mission 03 admin progress markup is incomplete.");
  }

  function formatTimestamp(value) {
    if (!value) return "—";
    const timestamp = new Date(value);
    if (!Number.isFinite(timestamp.getTime())) return "—";
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(timestamp);
  }

  function createCell(value, className) {
    const cell = document.createElement("td");
    if (className) cell.className = className;
    cell.textContent = value || "—";
    return cell;
  }

  function appendRows(snapshot) {
    const participantById = new Map(snapshot.participants.map((participant) => [participant.id, participant]));
    const assignmentByParticipantId = new Map(snapshot.assignments.map((assignment) => [assignment.participantId, assignment]));
    const progressByParticipantId = new Map(snapshot.progress.map((record) => [record.participantId, record]));
    const { groupByParticipantId, groupNameById } = snapshot.groupNameById && snapshot.groupByParticipantId
      ? { groupByParticipantId: snapshot.groupByParticipantId, groupNameById: snapshot.groupNameById }
      : (() => {
          const groupBy = new Map();
          const names = new Map();
          snapshot.groups.forEach((group) => {
            names.set(group.id, group.name);
            group.memberIds.forEach((participantId) => {
              if (!groupBy.has(participantId)) groupBy.set(participantId, group.id);
            });
          });
          return { groupByParticipantId: groupBy, groupNameById: names };
        })();
    const hasConfirmedIncomingAnswer = (participantId) => snapshot.progress.some((record) => {
      if (record.participantId === participantId || record.companionId !== participantId ||
        record.answerStatus !== "completed" ||
        record.confirmedByParticipantId !== participantId) return false;
      const assignment = assignmentByParticipantId.get(record.participantId);
      return assignment && assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt &&
        assignment.status === "assigned";
    });
    const pendingIncomingCount = (participantId) => snapshot.progress.filter((record) => {
      if (record.participantId === participantId || record.companionId !== participantId ||
        record.answerStatus !== "waiting-for-confirmation") return false;
      const assignment = assignmentByParticipantId.get(record.participantId);
      return assignment && assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt &&
        assignment.status === "assigned";
    }).length;
    const sortedParticipants = [...snapshot.participants].sort((first, second) =>
      first.fullName.localeCompare(second.fullName, "id")
    );

    const started = sortedParticipants.filter((participant) => progressByParticipantId.has(participant.id)).length;
    const isComplete = (participant) => {
      const record = progressByParticipantId.get(participant.id);
      const assignment = assignmentByParticipantId.get(participant.id);
      return Boolean(record && record.answerStatus === "completed" && assignment &&
        assignment.status === "assigned" &&
        assignment.targetParticipantId === record.companionId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt);
    };
    const waiting = sortedParticipants.filter((participant) => {
      const record = progressByParticipantId.get(participant.id);
      return record && record.answerStatus === "waiting-for-confirmation";
    }).length;
    const revision = sortedParticipants.filter((participant) => {
      const record = progressByParticipantId.get(participant.id);
      return record && record.answerStatus === "revision-required";
    }).length;
    const completed = sortedParticipants.filter((participant) => {
      return isComplete(participant);
    }).length;

    totalCount.textContent = String(sortedParticipants.length);
    startedCount.textContent = String(started);
    waitingCount.textContent = String(waiting);
    revisionCount.textContent = String(revision);
    completedCount.textContent = String(completed);
    completionRate.textContent = sortedParticipants.length
      ? `${Math.round((completed / sortedParticipants.length) * 100)}%`
      : "0%";
    rows.replaceChildren();

    sortedParticipants.forEach((participant, index) => {
      const record = progressByParticipantId.get(participant.id);
      const assignment = assignmentByParticipantId.get(participant.id);
      const target = assignment ? participantById.get(assignment.targetParticipantId) : null;
      const participantGroupId = groupByParticipantId.get(participant.id) || "";
      const statusLabel = !record
        ? "Belum dimulai"
        : record.answerStatus === "waiting-for-confirmation"
          ? "Menunggu konfirmasi"
          : record.answerStatus === "revision-required"
            ? "Perlu diperbaiki"
            : record.answerStatus === "completed"
                ? "Selesai"
              : "Sedang berjalan";
      const incomingCount = pendingIncomingCount(participant.id);
      const incomingStatus = incomingCount
          ? `${incomingCount} jawaban menunggu`
          : hasConfirmedIncomingAnswer(participant.id) ? "Sudah mengonfirmasi" : "Belum ada jawaban";
      const row = document.createElement("tr");
      row.append(
        createCell(String(index + 1)),
          createCell(record ? record.progressId : "—"),
          createCell(record && record.version ? String(record.version) : "—"),
        createCell(participant.fullName, "mission-two-admin-name"),
        createCell(groupNameById.get(participantGroupId) || "Belum ditentukan"),
        createCell(participant.division, "mission-two-admin-division"),
        createCell(target ? target.fullName : "Belum ditentukan", "mission-two-admin-name"),
        createCell(record && record.confirmedByParticipantId ? (participantById.get(record.confirmedByParticipantId)?.fullName || "—") : "Belum dikonfirmasi", "mission-two-admin-name"),
        createCell(statusLabel),
        createCell(incomingStatus),
        createCell(record ? record.answer : "Belum ada jawaban"),
        createCell(formatTimestamp(record && record.submittedAt)),
        createCell(formatTimestamp(record && record.confirmedAt))
      );
      rows.append(row);
    });
    emptyState.hidden = sortedParticipants.length !== 0;
  }

  function render() {
    errorPanel.hidden = true;
    errorPanel.textContent = "";
    try {
      const snapshot = window.BloonsMission02Progress.getMission03AdminData();
      appendRows(snapshot);
    } catch (error) {
      console.error("Could not load Mission 03 admin progress.", error);
      errorPanel.textContent = error.message || "Progress Mission 03 tidak dapat dimuat. Periksa penyimpanan lokal.";
      errorPanel.hidden = false;
      rows.replaceChildren();
      emptyState.hidden = true;
      [totalCount, startedCount, waitingCount, revisionCount, completedCount, completionRate]
        .forEach((element) => {
          element.textContent = "—";
        });
    }
  }

  window.addEventListener("storage", (event) => {
    if (["bloons.participants.v1", "bloons.groups.v1", "bloons.companion-assignments.v1",
      "bloons.mission-03-progress.v1"].includes(event.key)) {
      render();
    }
  });
  ["bloons:participants-changed", "bloons:groups-changed",
    "bloons:companion-assignments-changed",
    "bloons:mission-03-progress-changed"].forEach((eventName) => {
    document.addEventListener(eventName, render);
  });

  render();
})();


// Module: grand-reveal.js
"use strict";

(() => {
  const storageKey = "bloons.grand-reveal.v1";
  const participantStorageKey = "bloons.participants.v1";
  const participantIdPattern = /^[\w-]{1,100}$/;
  const flowerSymbols = ["✿", "❀", "✾", "❁", "❃", "❋"];
  const flowerPresets = [
    {
      id: "sakura",
      flowerName: "Sakura Seraphina",
      flowerSymbol: "❀",
      flowerMeaning: "Seperti sakura yang mekar pada waktunya, kamu membawa kelembutan dan awal yang penuh harapan.",
      zoneName: "Garden Zone A",
      zoneTheme: "Lembut, hangat, dan penuh harapan",
      zoneVisual: "sunrise",
      zoneColor: "pink",
      zoneDescription: "Taman fajar dengan kelopak merah muda yang menyambut setiap langkah baru.",
      zoneMessage: "Tak perlu terburu-buru untuk mekar. Kehadiranmu sendiri sudah membuat taman ini lebih indah."
    },
    {
      id: "peony",
      flowerName: "Peony Everglow",
      flowerSymbol: "✿",
      flowerMeaning: "Peony mekar berlapis-lapis, seperti kebaikan kecil yang kamu berikan dan terus tumbuh.",
      zoneName: "Garden Zone B",
      zoneTheme: "Ceria, berani, dan penuh kasih",
      zoneVisual: "meadow",
      zoneColor: "yellow",
      zoneDescription: "Padang bunga keemasan tempat tawa dan cerita baik tumbuh bersama.",
      zoneMessage: "Hal-hal indah sering tumbuh dari perhatian sederhana. Terima kasih sudah menjadi bagian dari cerita ini."
    },
    {
      id: "dahlia",
      flowerName: "Dahlia Roséa",
      flowerSymbol: "✾",
      flowerMeaning: "Dahlia melambangkan keberanian untuk menjadi diri sendiri, dengan seluruh warna yang kamu punya.",
      zoneName: "Garden Zone C",
      zoneTheme: "Berani, tulus, dan bercahaya",
      zoneVisual: "grove",
      zoneColor: "pink",
      zoneDescription: "Ruang teduh dengan cahaya merah muda yang menari di antara dedaunan.",
      zoneMessage: "Kamu tidak perlu menjadi orang lain untuk bersinar. Caramu sendiri sudah istimewa."
    },
    {
      id: "camellia",
      flowerName: "Camellia Amorette",
      flowerSymbol: "❁",
      flowerMeaning: "Camellia mengingatkan bahwa ketulusan yang tenang pun dapat meninggalkan kesan yang mendalam.",
      zoneName: "Garden Zone D",
      zoneTheme: "Tenang, setia, dan penuh arti",
      zoneVisual: "pond",
      zoneColor: "yellow",
      zoneDescription: "Tepi kolam berwarna madu, tempat pikiran beristirahat dan hati terasa lapang.",
      zoneMessage: "Semoga kamu selalu menemukan ruang untuk bernapas, beristirahat, lalu melangkah lagi dengan lembut."
    },
    {
      id: "wisteria",
      flowerName: "Wisteria Celestine",
      flowerSymbol: "❃",
      flowerMeaning: "Rangkaian wisteria tumbuh bersama, seperti kenangan hangat yang kita rajut sepanjang perjalanan.",
      zoneName: "Garden Zone E",
      zoneTheme: "Penuh kenangan dan kebersamaan",
      zoneVisual: "grove",
      zoneColor: "pink",
      zoneDescription: "Lorong taman yang teduh, dihiasi bunga-bunga yang tumbuh saling berdekatan.",
      zoneMessage: "Perjalanan ini terasa lebih berarti karena kita menjalaninya bersama. Kenangan baikmu akan selalu punya tempat."
    },
    {
      id: "ranunculus",
      flowerName: "Ranunculus Bellefleur",
      flowerSymbol: "❋",
      flowerMeaning: "Kelopak ranunculus yang berlapis mengingatkan bahwa setiap sisi dirimu layak disambut.",
      zoneName: "Garden Zone F",
      zoneTheme: "Riang, lembut, dan berwarna",
      zoneVisual: "meadow",
      zoneColor: "yellow",
      zoneDescription: "Padang hangat dengan bunga-bunga kecil yang bersinar seperti matahari sore.",
      zoneMessage: "Semoga kamu terus menemukan alasan kecil untuk tersenyum dan merayakan dirimu sendiri."
    },
    {
      id: "tulip",
      flowerName: "Tulip Solenne",
      flowerSymbol: "✿",
      flowerMeaning: "Tulip tumbuh tegak menghadap cahaya, seperti keberanianmu untuk terus mencoba.",
      zoneName: "Garden Zone G",
      zoneTheme: "Optimistis, teguh, dan penuh cahaya",
      zoneVisual: "sunrise",
      zoneColor: "pink",
      zoneDescription: "Taman pagi dengan sinar lembut dan bunga-bunga yang menyambut hari baru.",
      zoneMessage: "Setiap langkahmu berarti, bahkan yang paling kecil. Teruslah berjalan dengan ritmemu sendiri."
    },
    {
      id: "hydrangea",
      flowerName: "Hydrangea Lunelle",
      flowerSymbol: "❀",
      flowerMeaning: "Hydrangea tumbuh dalam banyak kuntum, seperti beragam kebaikan yang membentuk dirimu.",
      zoneName: "Garden Zone H",
      zoneTheme: "Akrab, teduh, dan penuh syukur",
      zoneVisual: "pond",
      zoneColor: "yellow",
      zoneDescription: "Taman teduh di tepi air, tempat bunga-bunga berkumpul dalam cahaya keemasan.",
      zoneMessage: "Terima kasih sudah hadir dengan caramu sendiri. Semoga kebaikan yang kamu tanam kembali padamu."
    }
  ];
  const flowerPresetIds = new Set(flowerPresets.map((preset) => preset.id));
  const zoneVisuals = ["meadow", "sunrise", "grove", "pond"];
  const colorLabels = {
    pink: "Merah muda",
    yellow: "Kuning",
    green: "Hijau",
    blue: "Biru"
  };
  const waitingMessage = "Perjalananmu belum selesai atau kejutan tamanmu belum dibuka. Tunggu arahan dari panitia, ya!";

  function createDefaultData() {
    return {
      schemaVersion: 1,
      mappingVersion: 0,
      revealEnabled: false,
      revealStartedAt: null,
      mappings: [],
      mappingHistory: [],
      revealRecords: [],
      revealHistory: [],
      activityHistory: []
    };
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function isValidTimestamp(value) {
    return typeof value === "string" && Number.isFinite(Date.parse(value));
  }

  function normalizeText(value, label, maximumLength, required) {
    if (typeof value !== "string") {
      throw new Error(`${label} harus berupa teks.`);
    }
    const text = value.trim();
    if ((required && !text) || text.length > maximumLength) {
      throw new Error(`${label} wajib diisi dan maksimal ${maximumLength} karakter.`);
    }
    return text;
  }

  function validateMapping(value) {
    if (!isPlainObject(value) || typeof value.division !== "string" ||
      !value.division.trim() || value.division.trim().length > 100 ||
      !(value.flowerPreset === undefined || value.flowerPreset === "" ||
        typeof value.flowerPreset === "string" && flowerPresetIds.has(value.flowerPreset)) ||
      !flowerSymbols.includes(value.flowerSymbol) ||
      !zoneVisuals.includes(value.zoneVisual) ||
      !Object.prototype.hasOwnProperty.call(colorLabels, value.zoneColor)) {
      throw new Error("Data pemetaan bunga dan Garden Zone tidak valid.");
    }
    return {
      division: value.division.trim(),
      flowerPreset: value.flowerPreset || "",
      flowerName: normalizeText(value.flowerName, "Nama bunga", 80, true),
      flowerSymbol: value.flowerSymbol,
      flowerMeaning: normalizeText(value.flowerMeaning, "Makna bunga", 500, true),
      zoneName: normalizeText(value.zoneName, "Nama Garden Zone", 80, true),
      zoneTheme: normalizeText(value.zoneTheme, "Karakter Garden Zone", 100, true),
      zoneVisual: value.zoneVisual,
      zoneColor: value.zoneColor,
      zoneDescription: normalizeText(value.zoneDescription, "Deskripsi Garden Zone", 500, true),
      zoneMessage: normalizeText(value.zoneMessage, "Pesan Garden Zone", 500, true)
    };
  }

  function validateRevealEntry(value, label) {
    if (!isPlainObject(value) || typeof value.participantId !== "string" ||
      !participantIdPattern.test(value.participantId) ||
      !(value.participantName === undefined ||
        typeof value.participantName === "string" && value.participantName.length <= 120) ||
      !isValidTimestamp(value.revealedAt) || value.status !== "revealed" ||
      !["standard", "manual-override"].includes(value.mode) ||
      !Number.isInteger(value.mappingVersion) || value.mappingVersion < 1 ||
      !Array.isArray(value.unmetRequirements) ||
      value.unmetRequirements.some((item) => typeof item !== "string" || item.length > 200) ||
      !(value.overrideReason === null ||
        typeof value.overrideReason === "string" && value.overrideReason.length <= 500)) {
      throw new Error(`${label} dalam penyimpanan Grand Reveal tidak valid.`);
    }
    if (value.mode === "manual-override" &&
      (!value.overrideReason || value.overrideReason.trim().length < 10)) {
      throw new Error(`${label} override tidak memiliki alasan yang memadai.`);
    }
    return {
      participantId: value.participantId,
      participantName: typeof value.participantName === "string" ? value.participantName : "",
      revealedAt: value.revealedAt,
      status: value.status,
      mode: value.mode,
      mappingVersion: value.mappingVersion,
      mappingSnapshot: validateMapping(value.mappingSnapshot),
      unmetRequirements: [...value.unmetRequirements],
      overrideReason: value.overrideReason
    };
  }

  function validateData(value) {
    if (!isPlainObject(value) || value.schemaVersion !== 1 ||
      !Number.isInteger(value.mappingVersion) || value.mappingVersion < 0 ||
      typeof value.revealEnabled !== "boolean" ||
      !(value.revealStartedAt === null || isValidTimestamp(value.revealStartedAt)) ||
      (value.revealEnabled && !value.revealStartedAt) ||
      !Array.isArray(value.mappings) || !Array.isArray(value.mappingHistory) ||
      !Array.isArray(value.revealRecords) || !Array.isArray(value.revealHistory) ||
      !Array.isArray(value.activityHistory)) {
      throw new Error("Format data Grand Reveal tidak valid.");
    }

    const mappingDivisions = new Set();
    const mappings = value.mappings.map((mapping) => {
      const normalized = validateMapping(mapping);
      if (mappingDivisions.has(normalized.division)) {
        throw new Error("Ada divisi dengan pemetaan bunga lebih dari satu.");
      }
      mappingDivisions.add(normalized.division);
      return normalized;
    });

    const mappingHistory = value.mappingHistory.map((entry, index) => {
      if (!isPlainObject(entry) || !isValidTimestamp(entry.changedAt) ||
        typeof entry.division !== "string" || !entry.division.trim() ||
        !Number.isInteger(entry.version) || entry.version < 1 ||
        entry.version > value.mappingVersion ||
        !(entry.previousMapping === null || isPlainObject(entry.previousMapping)) ||
        !isPlainObject(entry.nextMapping)) {
        throw new Error(`Riwayat pemetaan nomor ${index + 1} tidak valid.`);
      }
      const nextMapping = validateMapping(entry.nextMapping);
      const previousMapping = entry.previousMapping === null
        ? null
        : validateMapping(entry.previousMapping);
      if (nextMapping.division !== entry.division ||
        previousMapping && previousMapping.division !== entry.division) {
        throw new Error(`Riwayat pemetaan nomor ${index + 1} tidak sesuai dengan divisinya.`);
      }
      return {
        changedAt: entry.changedAt,
        division: entry.division,
        version: entry.version,
        previousMapping,
        nextMapping
      };
    });

    const revealRecords = value.revealRecords.map((record, index) =>
      validateRevealEntry(record, `Catatan reveal nomor ${index + 1}`)
    );
    const revealedParticipantIds = new Set();
    revealRecords.forEach((record) => {
      if (revealedParticipantIds.has(record.participantId)) {
        throw new Error("Seorang peserta memiliki lebih dari satu catatan reveal.");
      }
      revealedParticipantIds.add(record.participantId);
    });

    const revealHistory = value.revealHistory.map((entry, index) =>
      validateRevealEntry(entry, `Riwayat reveal nomor ${index + 1}`)
    );
    const activityHistory = value.activityHistory.map((entry, index) => {
      if (!isPlainObject(entry) || !isValidTimestamp(entry.at) ||
        typeof entry.action !== "string" || !entry.action.trim() ||
        typeof entry.summary !== "string" || !entry.summary.trim() ||
        entry.summary.length > 500 ||
        !(entry.participantId === null ||
          typeof entry.participantId === "string" && participantIdPattern.test(entry.participantId)) ||
        !(entry.reason === null || typeof entry.reason === "string" && entry.reason.length <= 500)) {
        throw new Error(`Riwayat aktivitas admin nomor ${index + 1} tidak valid.`);
      }
      return {
        at: entry.at,
        action: entry.action,
        summary: entry.summary,
        participantId: entry.participantId,
        reason: entry.reason
      };
    });

    return {
      schemaVersion: 1,
      mappingVersion: value.mappingVersion,
      revealEnabled: value.revealEnabled,
      revealStartedAt: value.revealStartedAt,
      mappings,
      mappingHistory,
      revealRecords,
      revealHistory,
      activityHistory
    };
  }

  function readData() {
    const savedValue = localStorage.getItem(storageKey);
    if (savedValue === null) return createDefaultData();
    let parsed;
    try {
      parsed = JSON.parse(savedValue);
    } catch (error) {
      throw new Error("Data Grand Reveal tidak dapat dibaca. Hubungi panitia.");
    }
    return validateData(parsed);
  }

  function announceChange() {
    document.dispatchEvent(new CustomEvent("bloons:grand-reveal-changed"));
  }

  function writeData(value) {
    const normalized = validateData(value);
    localStorage.setItem(storageKey, JSON.stringify(normalized));
    announceChange();
    return normalized;
  }

  function requireAdmin() {
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      throw new Error("Akses Garden Keeper diperlukan untuk mengelola Grand Reveal.");
    }
  }

  function requireParticipant() {
    if (!window.BloonsParticipantAuth) {
      throw new Error("Data autentikasi peserta tidak tersedia.");
    }
    const participant = window.BloonsParticipantAuth.getCurrentParticipant();
    if (!participant) throw new Error("Sesi peserta sudah berakhir.");
    return participant;
  }

  function readParticipantRecords() {
    const savedValue = localStorage.getItem(participantStorageKey);
    if (savedValue === null) return [];
    let value;
    try {
      value = JSON.parse(savedValue);
    } catch (error) {
      throw new Error("Data peserta tidak dapat dibaca. Hubungi panitia.");
    }
    if (!isPlainObject(value) || value.schemaVersion !== 1 ||
      !Array.isArray(value.participants)) {
      throw new Error("Format data peserta tidak valid.");
    }
    const ids = new Set();
    return value.participants.map((participant, index) => {
      if (!isPlainObject(participant) || typeof participant.id !== "string" ||
        !participantIdPattern.test(participant.id) ||
        typeof participant.fullName !== "string" || !participant.fullName.trim() ||
        typeof participant.division !== "string" || !participant.division.trim() ||
        !["active", "inactive"].includes(participant.status) ||
        ids.has(participant.id)) {
        throw new Error(`Data peserta nomor ${index + 1} tidak valid.`);
      }
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        division: participant.division.trim(),
        status: participant.status
      };
    });
  }

  function readAdminMissionData() {
    requireAdmin();
    const mission02 = window.BloonsMission02Progress.getAdminData();
    return {
      participants: mission02.participants,
      groups: mission02.groups,
      assignments: mission02.assignments,
      mission01Progress: window.BloonsMission01Progress.getForAdmin(),
      mission02Progress: mission02.progress
    };
  }

  function getGroupByParticipantId(groups) {
    const result = new Map();
    groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        if (!result.has(participantId)) result.set(participantId, group);
      });
    });
    return result;
  }

  function isCurrentAssignment(record, participantId, data) {
    if (!record || record.participantId !== participantId ||
      record.participantId === record.companionId) return false;
    const assignment = data.assignmentByParticipantId.get(participantId);
    const source = data.participantById.get(participantId);
    const target = data.participantById.get(record.companionId);
    const sourceGroup = data.groupByParticipantId.get(participantId);
    const targetGroup = data.groupByParticipantId.get(record.companionId);
    return Boolean(assignment && source && target &&
      source.status === "active" && target.status === "active" && target.hasPin &&
      assignment.status === "assigned" &&
      assignment.targetParticipantId === record.companionId &&
      assignment.id === record.assignmentId &&
      assignment.updatedAt === record.assignmentUpdatedAt &&
      sourceGroup && targetGroup && sourceGroup.id !== targetGroup.id);
  }

  function getMissionCompletion(participantId, data) {
    const participant = data.participantById.get(participantId);
    const group = data.groupByParticipantId.get(participantId);
    const mission01 = data.mission01ByParticipantId.get(participantId);
    const peerIds = group
      ? group.memberIds.filter((memberId) => memberId !== participantId)
      : [];
    const identifiedIds = new Set(mission01 ? mission01.identifiedMemberIds : []);
    const mission01Complete = Boolean(mission01 &&
      mission01.completionStatus === "completed" &&
      peerIds.length > 0 && peerIds.every((memberId) => identifiedIds.has(memberId)));

    const mission02 = data.mission02ByParticipantId.get(participantId);
    const assignment = data.assignmentByParticipantId.get(participantId);
    const assignmentRecord = mission02 && assignment && {
      participantId,
      companionId: assignment.targetParticipantId,
      assignmentId: mission02.assignmentId,
      assignmentUpdatedAt: mission02.assignmentUpdatedAt
    };
    let photoConfirmed = false;
    try {
      const savedPhotos = localStorage.getItem("bloons.photo-submissions.v1");
      if (savedPhotos) {
        const photoData = JSON.parse(savedPhotos);
        photoConfirmed = Boolean(photoData &&
          Array.isArray(photoData.submissions) &&
          photoData.submissions.some((submission) =>
            submission.participantId === participantId &&
            submission.submissionStatus === "confirmed"));
      }
    } catch (error) {
      photoConfirmed = false;
    }
    const mission02Complete = Boolean(mission02 &&
      mission02.completionStatus === "completed" &&
      mission02.pinVerified === true &&
      photoConfirmed &&
      assignmentRecord && isCurrentAssignment(assignmentRecord, participantId, data));

    return {
      mission01Complete,
      mission02Complete,
      mission01Status: mission01Complete ? "Selesai" : mission01 ? "Sedang berjalan" : "Belum dimulai",
      mission02Status: mission02Complete ? "Selesai" : mission02 ? "Perlu ditinjau" : "Terkunci",
      allMissionsComplete: mission01Complete && mission02Complete,
      participantActive: Boolean(participant && participant.status === "active")
    };
  }

  function prepareAdminData(missionData) {
    const participantById = new Map(
      missionData.participants.map((participant) => [participant.id, participant])
    );
    const groupByParticipantId = getGroupByParticipantId(missionData.groups);
    return {
      ...missionData,
      participantById,
      groupByParticipantId,
      assignmentByParticipantId: new Map(
        missionData.assignments.map((assignment) => [assignment.participantId, assignment])
      ),
      mission01ByParticipantId: new Map(
        missionData.mission01Progress.filter((record) => record.missionId === "mission-01")
          .map((record) => [record.participantId, record])
      ),
      mission02ByParticipantId: new Map(
        missionData.mission02Progress.map((record) => [record.participantId, record])
      ),
    };
  }

  function getAdminOverview() {
    requireAdmin();
    const state = readData();
    const activeParticipants = readAdminMissionData().participants;
    const activeDivisions = new Set(activeParticipants.map((participant) =>
      participant.division.trim()
    ).filter(Boolean));
    const orphanMappings = state.mappings.filter((mapping) =>
      !activeDivisions.has(mapping.division)
    );
    if (orphanMappings.length) {
      state.mappings = state.mappings.filter((mapping) =>
        activeDivisions.has(mapping.division)
      );
      orphanMappings.forEach((mapping) => {
        addActivity(state, {
          action: "mapping-cleaned",
          summary: `Pemetaan divisi "${mapping.division}" dihapus karena divisi tidak lagi digunakan.`
        });
      });
      writeData(state);
    }
    const missionData = prepareAdminData(readAdminMissionData());
    const divisions = [...new Set(missionData.participants.map((participant) =>
      participant.division.trim()
    ))].sort((first, second) => first.localeCompare(second, "id"));
    const mappingByDivision = new Map(state.mappings.map((mapping) =>
      [mapping.division, mapping]
    ));
    const registeredDivisions = new Set(divisions);
    const mappings = [
      ...divisions.map((division) => ({
        division,
        mapping: mappingByDivision.get(division) || null,
        registered: true
      })),
      ...state.mappings.filter((mapping) => !registeredDivisions.has(mapping.division))
        .map((mapping) => ({ division: mapping.division, mapping, registered: false }))
    ];
    const revealByParticipantId = new Map(state.revealRecords.map((record) =>
      [record.participantId, record]
    ));
    const readiness = missionData.participants.map((participant) => {
      const completion = getMissionCompletion(participant.id, missionData);
      const mapping = mappingByDivision.get(participant.division) || null;
      const reveal = revealByParticipantId.get(participant.id) || null;
      const unmetRequirements = [];
      if (!completion.participantActive) unmetRequirements.push("Peserta tidak aktif.");
      if (!completion.mission01Complete) unmetRequirements.push("Mission 01 belum selesai.");
      if (!completion.mission02Complete) unmetRequirements.push("Mission 02 belum selesai atau perlu ditinjau.");
      if (!mapping) unmetRequirements.push("Divisi belum memiliki pemetaan bunga dan Garden Zone.");
      if (!state.revealEnabled) unmetRequirements.push("Grand Reveal belum diaktifkan.");
      const eligible = unmetRequirements.length === 0;
      const group = missionData.groupByParticipantId.get(participant.id);
      return {
        participantId: participant.id,
        participantName: participant.fullName,
        participantStatus: participant.status,
        division: participant.division,
        groupName: group ? group.name : "Belum ditentukan",
        mission01Status: completion.mission01Status,
        mission02Status: completion.mission02Status,
        mappingStatus: mapping ? "Sudah diatur" : "Belum diatur",
        hasMapping: Boolean(mapping),
        revealStatus: reveal ? "Sudah dibuka" : "Belum dibuka",
        revealedAt: reveal ? reveal.revealedAt : null,
        revealedByOverride: Boolean(reveal && reveal.mode === "manual-override"),
        allMissionsComplete: completion.allMissionsComplete,
        unmetRequirements,
        eligible,
        overrideAllowed: Boolean(!reveal && mapping && completion.participantActive &&
          state.revealEnabled && unmetRequirements.some((item) =>
            item.startsWith("Mission 01") || item.startsWith("Mission 02")))
      };
    });
    const mappedParticipants = readiness.filter((row) => row.hasMapping).length;
    return {
      revealEnabled: state.revealEnabled,
      revealStartedAt: state.revealStartedAt,
      mappingVersion: state.mappingVersion,
      totalParticipants: readiness.length,
      completedAllMissions: readiness.filter((row) => row.allMissionsComplete).length,
      incompleteAllMissions: readiness.filter((row) => !row.allMissionsComplete).length,
      mappedParticipants,
      unmappedParticipants: readiness.length - mappedParticipants,
      revealedParticipants: readiness.filter((row) => row.revealStatus === "Sudah dibuka").length,
      readyParticipants: readiness.filter((row) => row.eligible).length,
      divisions,
      mappings,
      readiness,
      missingMappings: divisions.filter((division) => !mappingByDivision.has(division)),
      activityHistory: [...state.activityHistory].reverse(),
      mappingHistory: [...state.mappingHistory].reverse()
    };
  }

  function getMappingEditorData() {
    const overview = getAdminOverview();
    return {
      divisions: overview.divisions,
      mappings: overview.mappings,
      mappingVersion: overview.mappingVersion,
      revealStartedAt: overview.revealStartedAt
    };
  }

  function addActivity(state, entry) {
    state.activityHistory.push({
      at: new Date().toISOString(),
      action: entry.action,
      summary: entry.summary,
      participantId: entry.participantId || null,
      reason: entry.reason || null
    });
  }

  function saveMapping(value) {
    requireAdmin();
    const mapping = validateMapping(value);
    const currentParticipants = readAdminMissionData().participants;
    const registeredDivisions = new Set(currentParticipants.map((participant) =>
      participant.division.trim()
    ));
    if (!registeredDivisions.has(mapping.division)) {
      throw new Error("Pemetaan hanya dapat dibuat untuk divisi yang terdaftar di Participant Management.");
    }

    const state = readData();
    const previousMapping = state.mappings.find((entry) =>
      entry.division === mapping.division
    ) || null;
    if (previousMapping && JSON.stringify(previousMapping) === JSON.stringify(mapping)) {
      return { changed: false, mapping: previousMapping };
    }
    state.mappingVersion += 1;
    state.mappings = previousMapping
      ? state.mappings.map((entry) => entry.division === mapping.division ? mapping : entry)
      : [...state.mappings, mapping];
    state.mappingHistory.push({
      changedAt: new Date().toISOString(),
      division: mapping.division,
      version: state.mappingVersion,
      previousMapping,
      nextMapping: mapping
    });
    addActivity(state, {
      action: previousMapping ? "mapping-updated" : "mapping-created",
      summary: `Pemetaan bunga dan Garden Zone untuk divisi ${mapping.division} ${previousMapping ? "diperbarui" : "dibuat"}.`
    });
    writeData(state);
    return { changed: true, mapping };
  }

  function setRevealEnabled(enabled) {
    requireAdmin();
    if (typeof enabled !== "boolean") {
      throw new Error("Status Grand Reveal tidak valid.");
    }
    const state = readData();
    if (state.revealEnabled === enabled) return { changed: false, revealEnabled: enabled };
    state.revealEnabled = enabled;
    if (enabled && !state.revealStartedAt) state.revealStartedAt = new Date().toISOString();
    addActivity(state, {
      action: enabled ? "reveal-enabled" : "reveal-disabled",
      summary: enabled
        ? "Admin mengaktifkan akses Grand Reveal."
        : "Admin menonaktifkan akses baru Grand Reveal."
    });
    writeData(state);
    return { changed: true, revealEnabled: enabled };
  }

  function makeRevealEntry(participant, mapping, state, mode, reason, unmetRequirements) {
    return {
      participantId: participant.participantId,
      participantName: participant.participantName,
      revealedAt: new Date().toISOString(),
      status: "revealed",
      mode,
      mappingVersion: state.mappingVersion,
      mappingSnapshot: JSON.parse(JSON.stringify(mapping)),
      unmetRequirements: [...unmetRequirements],
      overrideReason: reason || null
    };
  }

  function addReveal(state, entry) {
    state.revealRecords.push(entry);
    state.revealHistory.push(entry);
    addActivity(state, {
      action: entry.mode === "manual-override" ? "manual-override" : "participant-revealed",
      summary: entry.mode === "manual-override"
        ? `Reveal peserta ${entry.participantName} dibuka melalui Manual Override.`
        : `Peserta ${entry.participantName} membuka Grand Reveal.`,
      participantId: entry.participantId,
      reason: entry.overrideReason
    });
  }

  function toPublicResult(entry) {
    const mapping = entry.mappingSnapshot;
    return {
      flowerPreset: mapping.flowerPreset,
      flowerName: mapping.flowerName,
      flowerSymbol: mapping.flowerSymbol,
      flowerMeaning: mapping.flowerMeaning,
      zoneName: mapping.zoneName,
      zoneTheme: mapping.zoneTheme,
      zoneVisual: mapping.zoneVisual,
      zoneColor: mapping.zoneColor,
      zoneColorLabel: colorLabels[mapping.zoneColor],
      zoneDescription: mapping.zoneDescription,
      zoneMessage: mapping.zoneMessage,
      revealedAt: entry.revealedAt
    };
  }

  function getParticipantReadiness(participant) {
    const group = window.BloonsParticipantAuth.getGroupForParticipant(participant.id);
    const mission01 = window.BloonsMission01Progress.getCurrent();
    const peerIds = group.available && Array.isArray(group.members)
      ? group.members.filter((member) => member.id !== participant.id).map((member) => member.id)
      : [];
    const identifiedIds = new Set(mission01 ? mission01.identifiedMemberIds : []);
    const mission01Complete = Boolean(mission01 &&
      mission01.completionStatus === "completed" && peerIds.length > 0 &&
      peerIds.every((memberId) => identifiedIds.has(memberId)));
    const mission02 = window.BloonsMission02Progress.getCurrentState();
    return {
      mission01Complete,
      mission02Complete: mission02.status === "completed" && !mission02.needsReview
    };
  }

  function getParticipantStatus() {
    const participant = requireParticipant();
    const state = readData();
    const existing = state.revealRecords.find((entry) =>
      entry.participantId === participant.id
    );
    if (existing) {
      return {
        state: "revealed",
        result: toPublicResult(existing),
        revealedAt: existing.revealedAt
      };
    }
    if (!state.revealEnabled) {
      return { state: "waiting", message: waitingMessage };
    }
    const source = readParticipantRecords().find((entry) => entry.id === participant.id);
    if (!source || source.status !== "active") {
      return { state: "waiting", message: waitingMessage };
    }
    const mapping = state.mappings.find((entry) => entry.division === source.division);
    if (!mapping) return { state: "waiting", message: waitingMessage };
    const readiness = getParticipantReadiness(participant);
    if (!readiness.mission01Complete || !readiness.mission02Complete) {
      return { state: "waiting", message: waitingMessage };
    }
    return { state: "ready", message: "Kejutan tamanmu siap dibuka." };
  }

  function openParticipantReveal() {
    const participant = requireParticipant();
    const currentStatus = getParticipantStatus();
    if (currentStatus.state === "revealed") {
      return {
        success: true,
        alreadyRevealed: true,
        result: currentStatus.result
      };
    }
    if (currentStatus.state !== "ready") {
      return { success: false, reason: "not-ready", message: waitingMessage };
    }
    const state = readData();
    const source = readParticipantRecords().find((entry) => entry.id === participant.id);
    const mapping = state.mappings.find((entry) => entry.division === source.division);
    if (!mapping) return { success: false, reason: "not-ready", message: waitingMessage };
    const entry = makeRevealEntry({
      participantId: participant.id,
      participantName: participant.fullName
    }, mapping, state, "standard", null, []);
    addReveal(state, entry);
    writeData(state);
    return {
      success: true,
      alreadyRevealed: false,
      result: toPublicResult(entry)
    };
  }

  function manualOverride(participantId, reason) {
    requireAdmin();
    if (typeof participantId !== "string" || !participantIdPattern.test(participantId)) {
      throw new Error("Peserta yang dipilih tidak valid.");
    }
    const overrideReason = normalizeText(reason, "Alasan Manual Override", 500, true);
    if (overrideReason.length < 10) {
      throw new Error("Alasan Manual Override minimal 10 karakter.");
    }
    const overview = getAdminOverview();
    const row = overview.readiness.find((entry) => entry.participantId === participantId);
    if (!row) throw new Error("Data peserta tidak ditemukan.");
    if (!row.overrideAllowed) {
      throw new Error("Manual Override hanya tersedia untuk peserta aktif yang sudah memiliki pemetaan saat Grand Reveal aktif.");
    }
    const state = readData();
    const mapping = state.mappings.find((entry) => entry.division === row.division);
    if (!mapping) throw new Error("Pemetaan peserta belum tersedia.");
    const entry = makeRevealEntry({
      participantId: row.participantId,
      participantName: row.participantName
    }, mapping, state, "manual-override", overrideReason, row.unmetRequirements);
    addReveal(state, entry);
    writeData(state);
    return { success: true, reveal: entry };
  }

  function getAdminData() {
    requireAdmin();
    return readData();
  }

  function getFlowerPresets() {
    return flowerPresets.map((preset) => ({ ...preset }));
  }

  window.BloonsGrandReveal = Object.freeze({
    storageKey,
    createDefaultData,
    validateData,
    getFlowerPresets,
    getAdminData,
    getAdminOverview,
    getMappingEditorData,
    saveMapping,
    setRevealEnabled,
    getParticipantStatus,
    openParticipantReveal,
    manualOverride
  });
})();

// Module: game-progress.js
"use strict";

(() => {
  const storeKeys = {
    participants: "bloons.participants.v1",
    groups: "bloons.groups.v1",
    assignments: "bloons.companion-assignments.v1",
    missions: "bloons.missions.v1",
    mission01: "bloons.mission-progress.v1",
    mission02: "bloons.mission-02-progress.v1",
    mission03: "bloons.mission-03-progress.v1",
    eventControl: "bloons.event-control.v1",
    grandReveal: "bloons.grand-reveal.v1",
    eventDayReadiness: "bloons.event-day-readiness.v1"
  };
  const missionStatusOptions = {
    mission01: ["Belum dimulai", "Sedang berjalan", "Selesai", "Terkunci"],
    mission02: ["Belum dimulai", "Sedang berjalan", "Selesai", "Terkunci"]
  };
  const overallStatusOptions = ["Belum dimulai", "Sedang bermain", "Menunggu konfirmasi", "Perlu perbaikan", "Selesai", "Tidak aktif"];
  const progressView = document.querySelector("#game-progress-view");
  const eventView = document.querySelector("#event-control-view");
  if (!progressView || !eventView) return;

  const elements = {
    error: document.querySelector("#game-progress-error"),
    active: document.querySelector("#game-progress-active"),
    notStarted: document.querySelector("#game-progress-not-started"),
    mission01: document.querySelector("#game-progress-mission-01"),
    mission02: document.querySelector("#game-progress-mission-02"),
    inProgress: document.querySelector("#game-progress-in-progress"),
    average: document.querySelector("#game-progress-average"),
    allComplete: document.querySelector("#game-progress-all-complete"),
    bars: document.querySelector("#game-progress-bars"),
    warnings: document.querySelector("#game-progress-warnings"),
    warningCount: document.querySelector("#game-progress-warning-count"),
    search: document.querySelector("#game-progress-search"),
    groupFilter: document.querySelector("#game-progress-group-filter"),
    divisionFilter: document.querySelector("#game-progress-division-filter"),
    overallFilter: document.querySelector("#game-progress-overall-filter"),
    mission01Filter: document.querySelector("#game-progress-mission-01-filter"),
    mission02Filter: document.querySelector("#game-progress-mission-02-filter"),
    sort: document.querySelector("#game-progress-sort"),
    rows: document.querySelector("#game-progress-rows"),
    empty: document.querySelector("#game-progress-empty"),
    detailDialog: document.querySelector("#game-progress-detail-dialog"),
    detailTitle: document.querySelector("#game-progress-detail-title"),
    detailContent: document.querySelector("#game-progress-detail-content"),
    detailClose: document.querySelector("#game-progress-detail-close"),
    eventForm: document.querySelector("#event-control-form"),
    eventStatus: document.querySelector("#event-control-status"),
    eventError: document.querySelector("#event-control-error"),
    exportButton: document.querySelector("#game-export-button"),
    importFile: document.querySelector("#game-import-file"),
    backupBeforeImport: document.querySelector("#game-backup-before-import"),
    importSummary: document.querySelector("#game-import-summary"),
    importButton: document.querySelector("#game-import-button"),
    backupFeedback: document.querySelector("#game-backup-feedback")
  };
  if (Object.values(elements).some((element) => !element)) {
    throw new Error("Tampilan Game Progress atau Event Control belum lengkap.");
  }

  let latestData = null;
  let pendingImport = null;

  function parseStore(key, label, fallback) {
    const savedValue = localStorage.getItem(key);
    if (savedValue === null) return fallback;
    try {
      return JSON.parse(savedValue);
    } catch (error) {
      throw new Error(`Data ${label} tidak dapat dibaca.`);
    }
  }

  function createDefaultEventDayReadiness() {
    return { schemaVersion: 1, items: {}, lastBackupAt: null };
  }

  function validateEventDayReadiness(value) {
    if (!value || value.schemaVersion !== 1 || !value.items ||
      typeof value.items !== "object" || Array.isArray(value.items) ||
      Object.keys(value.items).length > 100 ||
      !(value.lastBackupAt === null || validateTimestamp(value.lastBackupAt))) {
      throw new Error("Format checklist kesiapan hari-H dalam backup tidak valid.");
    }
    const items = {};
    Object.entries(value.items).forEach(([id, item]) => {
      if (!/^[\w-]{1,100}$/.test(id) || !item || typeof item !== "object" ||
        Array.isArray(item) || !["unchecked", "ready", "issue"].includes(item.status) ||
        typeof item.note !== "string" || item.note.length > 500 ||
        !(item.updatedAt === null || validateTimestamp(item.updatedAt))) {
        throw new Error("Salah satu catatan checklist kesiapan hari-H tidak valid.");
      }
      items[id] = {
        status: item.status,
        note: item.note,
        updatedAt: item.updatedAt
      };
    });
    return {
      schemaVersion: 1,
      items,
      lastBackupAt: value.lastBackupAt
    };
  }

  function readEventDayReadiness() {
    return validateEventDayReadiness(parseStore(
      storeKeys.eventDayReadiness,
      "checklist kesiapan hari-H",
      createDefaultEventDayReadiness()
    ));
  }

  function saveEventDayReadiness(value) {
    const normalized = validateEventDayReadiness(value);
    localStorage.setItem(storeKeys.eventDayReadiness, JSON.stringify(normalized));
    document.dispatchEvent(new CustomEvent("bloons:event-day-readiness-changed"));
    return normalized;
  }

  function getRawStores() {
    return {
      participants: parseStore(storeKeys.participants, "peserta", { schemaVersion: 1, participants: [] }),
      groups: parseStore(storeKeys.groups, "kelompok", { schemaVersion: 1, groups: [] }),
      assignments: parseStore(storeKeys.assignments, "companion", { schemaVersion: 1, assignments: [] }),
      missions: parseStore(storeKeys.missions, "misi", { schemaVersion: 1, missions: [] }),
      mission01: parseStore(storeKeys.mission01, "Mission 01", { schemaVersion: 1, progress: [] }),
      mission02: parseStore(storeKeys.mission02, "Mission 02", { schemaVersion: 1, progress: [] }),
      mission03: parseStore(storeKeys.mission03, "Mission 03", { schemaVersion: 1, progress: [] }),
      eventControl: window.BloonsEventControl.getSettings(),
      grandReveal: window.BloonsGrandReveal.getAdminData(),
      eventDayReadiness: readEventDayReadiness()
    };
  }

  function validateParticipants(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.participants)) {
      throw new Error("Format data peserta dalam backup tidak valid.");
    }
    const ids = new Set();
    const pins = new Set();
    const participants = value.participants.map((participant, index) => {
      if (!participant || typeof participant !== "object" || Array.isArray(participant) ||
        typeof participant.id !== "string" || !/^[\w-]{1,100}$/.test(participant.id) ||
        typeof participant.fullName !== "string" || !participant.fullName.trim() ||
        typeof participant.placeOfBirth !== "string" || !participant.placeOfBirth.trim() ||
        typeof participant.dateOfBirth !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(participant.dateOfBirth) ||
        typeof participant.pin !== "string" ||
        typeof participant.division !== "string" || !participant.division.trim() ||
        !validateTimestamp(participant.createdAt) || !validateTimestamp(participant.updatedAt) ||
        !["active", "inactive"].includes(participant.status)) {
        throw new Error(`Data peserta nomor ${index + 1} dalam backup tidak valid.`);
      }
      const [year, month, day] = participant.dateOfBirth.split("-").map(Number);
      const birthDate = new Date(year, month - 1, day);
      if (birthDate.getFullYear() !== year || birthDate.getMonth() !== month - 1 ||
        birthDate.getDate() !== day || ids.has(participant.id)) {
        throw new Error(`Identitas atau tanggal lahir peserta nomor ${index + 1} tidak valid.`);
      }
      ids.add(participant.id);
      const pin = participant.pin.trim().toLocaleUpperCase("id-ID");
      if (pin && pins.has(pin)) throw new Error("Backup memuat PIN peserta yang duplikat.");
      if (pin) pins.add(pin);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        placeOfBirth: participant.placeOfBirth.trim(),
        dateOfBirth: participant.dateOfBirth,
        pin: "",
        division: participant.division.trim(),
        status: participant.status,
        createdAt: participant.createdAt,
        updatedAt: participant.updatedAt
      };
    });
    return { schemaVersion: 1, participants };
  }

  function validateGroups(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.groups)) {
      throw new Error("Format data kelompok dalam backup tidak valid.");
    }
    const ids = new Set();
    const groups = value.groups.map((group, index) => {
      if (!group || typeof group !== "object" || Array.isArray(group) ||
        typeof group.id !== "string" || !/^[\w-]{1,100}$/.test(group.id) ||
        typeof group.name !== "string" || !group.name.trim() ||
        typeof group.description !== "string" || typeof group.color !== "string" ||
        !["pink", "yellow", "green", "blue"].includes(group.color) ||
        !Number.isInteger(group.capacity) || group.capacity < 1 ||
        !Array.isArray(group.memberIds) ||
        group.memberIds.some((memberId) =>
          typeof memberId !== "string" || !/^[\w-]{1,100}$/.test(memberId)
        ) ||
        new Set(group.memberIds).size !== group.memberIds.length ||
        group.memberIds.length > group.capacity ||
        !validateTimestamp(group.createdAt) || !validateTimestamp(group.updatedAt) ||
        ids.has(group.id)) {
        throw new Error(`Data kelompok nomor ${index + 1} dalam backup tidak valid.`);
      }
      ids.add(group.id);
      return {
        id: group.id,
        name: group.name,
        description: group.description,
        color: group.color,
        capacity: group.capacity,
        memberIds: [...group.memberIds],
        createdAt: group.createdAt,
        updatedAt: group.updatedAt
      };
    });
    return { schemaVersion: 1, groups };
  }

  function validateAssignments(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.assignments)) {
      throw new Error("Format penentuan companion dalam backup tidak valid.");
    }
    const ids = new Set();
    const participants = new Set();
    const assignments = value.assignments.map((assignment, index) => {
      if (!assignment || typeof assignment !== "object" || Array.isArray(assignment) ||
        typeof assignment.id !== "string" || !/^[\w-]{1,200}$/.test(assignment.id) ||
        typeof assignment.participantId !== "string" || !/^[\w-]{1,100}$/.test(assignment.participantId) ||
        typeof assignment.targetParticipantId !== "string" ||
        !/^[\w-]{1,100}$/.test(assignment.targetParticipantId) ||
        !validateTimestamp(assignment.createdAt) ||
        !validateTimestamp(assignment.updatedAt) ||
        !["assigned", "needs-review"].includes(assignment.status) ||
        !(assignment.lockedAt === null || validateTimestamp(assignment.lockedAt)) ||
        ids.has(assignment.id) || participants.has(assignment.participantId)) {
        throw new Error(`Penentuan companion nomor ${index + 1} dalam backup tidak valid.`);
      }
      ids.add(assignment.id);
      participants.add(assignment.participantId);
      return {
        id: assignment.id,
        participantId: assignment.participantId,
        targetParticipantId: assignment.targetParticipantId,
        createdAt: assignment.createdAt,
        updatedAt: assignment.updatedAt,
        status: assignment.status,
        lockedAt: assignment.lockedAt
      };
    });
    return { schemaVersion: 1, assignments };
  }

  function validateMissions(value) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.missions) ||
      value.missions.length !== 3) {
      throw new Error("Format pengaturan misi dalam backup tidak valid.");
    }
    const ids = new Set();
    const orders = new Set();
    const missions = value.missions.map((mission, index) => {
      if (!mission || typeof mission !== "object" || Array.isArray(mission) ||
        !["mission-01", "mission-02", "mission-03"].includes(mission.id) ||
        !Number.isInteger(mission.displayOrder) || mission.displayOrder < 1 ||
        mission.displayOrder > 3 || !["active", "inactive"].includes(mission.status) ||
        ["title", "subtitle", "description", "objective", "participantInstructions", "questionPrompt"]
          .some((key) => typeof mission[key] !== "string" || !mission[key].trim()) ||
        ids.has(mission.id) || orders.has(mission.displayOrder)) {
        throw new Error(`Pengaturan misi nomor ${index + 1} dalam backup tidak valid.`);
      }
      ids.add(mission.id);
      orders.add(mission.displayOrder);
      return {
        id: mission.id,
        displayOrder: mission.displayOrder,
        title: mission.title.trim(),
        subtitle: mission.subtitle.trim(),
        description: mission.description.trim(),
        objective: mission.objective.trim(),
        participantInstructions: mission.participantInstructions.trim(),
        questionPrompt: mission.questionPrompt.trim(),
        status: mission.status
      };
    });
    return { schemaVersion: 1, missions };
  }

  function validateTimestamp(value) {
    return typeof value === "string" && Number.isFinite(Date.parse(value));
  }

  function validateProgressStore(value, mission) {
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.progress)) {
      throw new Error(`Format progres ${mission} dalam backup tidak valid.`);
    }
    const ids = new Set();
    const participants = new Set();
    const progress = value.progress.map((record, index) => {
      const isMission01 = mission === "Mission 01";
      const isMission02 = mission === "Mission 02";
      const validCommon = record && typeof record === "object" && !Array.isArray(record) &&
        typeof record.progressId === "string" && /^[\w-]{1,200}$/.test(record.progressId) &&
        typeof record.participantId === "string" && /^[\w-]{1,100}$/.test(record.participantId) &&
        validateTimestamp(record.startedAt) && validateTimestamp(record.updatedAt) &&
        !ids.has(record.progressId) && !participants.has(record.participantId);
      let validSpecific = false;
      if (validCommon && isMission01) {
        validSpecific = /^mission-\d{2}$/.test(record.missionId) &&
          Array.isArray(record.identifiedMemberIds) &&
        record.identifiedMemberIds.every((id) =>
          typeof id === "string" && /^[\w-]{1,100}$/.test(id)
        ) &&
        new Set(record.identifiedMemberIds).size === record.identifiedMemberIds.length &&
        !record.identifiedMemberIds.includes(record.participantId) &&
          ["in-progress", "completed"].includes(record.completionStatus) &&
          (record.completedAt === null || validateTimestamp(record.completedAt)) &&
          ((record.completionStatus === "completed") === Boolean(record.completedAt));
      } else if (validCommon && isMission02) {
        validSpecific = record.missionId === "mission-02" &&
          typeof record.assignmentId === "string" && /^[\w-]{1,200}$/.test(record.assignmentId) &&
          validateTimestamp(record.assignmentUpdatedAt) &&
          ["in-progress", "completed"].includes(record.completionStatus) &&
          (record.completedAt === null || validateTimestamp(record.completedAt)) &&
          ((record.completionStatus === "completed") === Boolean(record.completedAt));
      } else if (validCommon) {
        validSpecific = record.missionId === "mission-03" &&
          typeof record.companionId === "string" && /^[\w-]{1,100}$/.test(record.companionId) &&
          typeof record.assignmentId === "string" && /^[\w-]{1,200}$/.test(record.assignmentId) &&
          validateTimestamp(record.assignmentUpdatedAt) &&
          ["in-progress", "waiting-for-confirmation", "revision-required", "completed"].includes(record.answerStatus) &&
          typeof record.answer === "string" &&
          (record.version === undefined ||
            (Number.isSafeInteger(record.version) && record.version >= 0 && record.version <= 1000000)) &&
          (record.submittedAt === null || validateTimestamp(record.submittedAt)) &&
          (record.confirmedAt === null || validateTimestamp(record.confirmedAt)) &&
          (record.rejectedAt === null || validateTimestamp(record.rejectedAt)) &&
          (record.confirmedByParticipantId === undefined ||
            record.confirmedByParticipantId === null ||
            (typeof record.confirmedByParticipantId === "string" &&
              /^[\w-]{1,100}$/.test(record.confirmedByParticipantId))) &&
          Array.isArray(record.revisionHistory) &&
          record.revisionHistory.every((revision) => revision &&
            typeof revision.answer === "string" &&
            validateTimestamp(revision.rejectedAt) &&
            (revision.version === undefined ||
              (Number.isSafeInteger(revision.version) && revision.version > 0 && revision.version <= 1000000)) &&
            revision.status === "revision-required") &&
          (record.answerStatus !== "completed" ||
            (validateTimestamp(record.confirmedAt) &&
              typeof record.confirmedByParticipantId === "string")) &&
          (record.answerStatus !== "revision-required" ||
            validateTimestamp(record.rejectedAt));
      }
      if (!validCommon || !validSpecific) {
        throw new Error(`${mission}, catatan nomor ${index + 1} dalam backup tidak valid.`);
      }
      ids.add(record.progressId);
      participants.add(record.participantId);
      if (isMission01) {
        return {
          progressId: record.progressId,
          participantId: record.participantId,
          missionId: record.missionId,
          identifiedMemberIds: [...record.identifiedMemberIds],
          completionStatus: record.completionStatus,
          startedAt: record.startedAt,
          completedAt: record.completedAt,
          updatedAt: record.updatedAt
        };
      }
      if (isMission02) {
        return {
          progressId: record.progressId,
          participantId: record.participantId,
          missionId: record.missionId,
          assignmentId: record.assignmentId,
          assignmentUpdatedAt: record.assignmentUpdatedAt,
          completionStatus: record.completionStatus,
          startedAt: record.startedAt,
          completedAt: record.completedAt,
          updatedAt: record.updatedAt
        };
      }
      return {
        progressId: record.progressId,
        participantId: record.participantId,
        missionId: record.missionId,
        companionId: record.companionId,
        assignmentId: record.assignmentId,
        assignmentUpdatedAt: record.assignmentUpdatedAt,
        answerStatus: record.answerStatus,
        version: Number.isSafeInteger(record.version) ? record.version
          : record.answerStatus === "in-progress" && !record.submittedAt ? 0
            : Math.max(1, record.revisionHistory.length +
              (record.answerStatus === "revision-required" ? 0 : 1)),
        answer: record.answer,
        startedAt: record.startedAt,
        submittedAt: record.submittedAt,
        confirmedAt: record.confirmedAt,
        confirmedByParticipantId: record.confirmedByParticipantId || null,
        rejectedAt: record.rejectedAt || null,
        updatedAt: record.updatedAt,
        revisionHistory: record.revisionHistory.map((revision) => ({
          answer: revision.answer,
          rejectedAt: revision.rejectedAt,
          status: revision.status,
          version: Number.isSafeInteger(revision.version) ? revision.version : undefined
        }))
      };
    });
    return { schemaVersion: 1, progress };
  }

  function getBackupRelationshipWarnings(stores) {
    const warnings = [];
    const participants = new Map(stores.participants.participants.map((participant) =>
      [participant.id, participant]
    ));
    const groupsByParticipant = new Map();
    stores.groups.groups.forEach((group) => {
      group.memberIds.forEach((participantId) => groupsByParticipant.set(participantId, group.id));
    });
    const assignments = new Map(stores.assignments.assignments.map((assignment) =>
      [assignment.participantId, assignment]
    ));
    stores.assignments.assignments.forEach((assignment) => {
      const source = participants.get(assignment.participantId);
      const target = participants.get(assignment.targetParticipantId);
      if (!source || !target) {
        warnings.push("Ada penentuan companion yang merujuk pada peserta yang tidak tersedia.");
      }
      if (assignment.status === "assigned" &&
        (!source || !target || source.id === target.id || source.status !== "active" ||
          target.status !== "active" || !groupsByParticipant.has(source.id) ||
          !groupsByParticipant.has(target.id) ||
          groupsByParticipant.get(source.id) === groupsByParticipant.get(target.id))) {
        warnings.push("Ada penentuan companion berstatus aktif yang relasinya tidak lagi sesuai.");
      }
    });
    [
      ["Mission 01", stores.mission01.progress],
      ["Mission 02", stores.mission02.progress],
      ["Mission 03", stores.mission03.progress]
    ].forEach(([missionName, records]) => {
      records.forEach((record) => {
        if (!participants.has(record.participantId)) {
          warnings.push(`Ada catatan ${missionName} dengan peserta yang sudah tidak tersedia.`);
        }
      });
    });
    stores.mission01.progress.forEach((record) => {
      if (record.identifiedMemberIds.some((id) => !participants.has(id))) {
        warnings.push("Ada jawaban Mission 01 yang merujuk pada peserta yang sudah tidak tersedia.");
      }
    });
    stores.mission02.progress.forEach((record) => {
      const assignment = assignments.get(record.participantId);
      if (!assignment || assignment.id !== record.assignmentId ||
        assignment.updatedAt !== record.assignmentUpdatedAt) {
        warnings.push("Ada catatan Mission 02 yang tidak cocok dengan penentuan companion saat ini.");
      }
    });
    stores.mission03.progress.forEach((record) => {
      const assignment = assignments.get(record.participantId);
      if (!participants.has(record.companionId) || !assignment ||
        assignment.id !== record.assignmentId ||
        assignment.updatedAt !== record.assignmentUpdatedAt ||
        assignment.targetParticipantId !== record.companionId) {
        warnings.push("Ada jawaban Mission 03 yang tidak cocok dengan relasi companion saat ini.");
      }
    });
    if (stores.grandReveal.revealRecords.some((record) => !participants.has(record.participantId))) {
      warnings.push("Ada hasil Grand Reveal yang merujuk pada peserta yang sudah tidak tersedia.");
    }
    return [...new Set(warnings)];
  }

  function validateBackup(value) {
    const storeNames = Object.keys(storeKeys);
    const optionalStoreNames = ["grandReveal", "eventDayReadiness"];
    const requiredStoreNames = storeNames.filter((name) => !optionalStoreNames.includes(name));
    if (!value || value.format !== "bloons-game-backup" || value.schemaVersion !== 1 ||
      !validateTimestamp(value.exportedAt) ||
      !value.stores || typeof value.stores !== "object" || Array.isArray(value.stores) ||
      requiredStoreNames.some((name) => !Object.prototype.hasOwnProperty.call(value.stores, name)) ||
      Object.keys(value.stores).some((name) => !storeNames.includes(name))) {
      throw new Error("Berkas bukan backup Game Data BLOOMS yang didukung.");
    }

    const participants = validateParticipants(value.stores.participants);
    const groups = validateGroups(value.stores.groups);
    const participantIds = new Set(participants.participants.map((participant) => participant.id));
    const groupedParticipantIds = new Set();
    groups.groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        if (!participantIds.has(participantId)) {
          throw new Error(`Kelompok "${group.name}" memuat peserta yang tidak ditemukan dalam backup.`);
        }
        if (groupedParticipantIds.has(participantId)) {
          throw new Error("Seorang peserta tercatat di lebih dari satu kelompok dalam backup.");
        }
        groupedParticipantIds.add(participantId);
      });
    });

    const stores = {
      participants,
      groups,
      assignments: validateAssignments(value.stores.assignments),
      missions: validateMissions(value.stores.missions),
      mission01: validateProgressStore(value.stores.mission01, "Mission 01"),
      mission02: validateProgressStore(value.stores.mission02, "Mission 02"),
      mission03: validateProgressStore(value.stores.mission03, "Mission 03"),
      eventControl: window.BloonsEventControl.validateSettings(value.stores.eventControl),
      grandReveal: window.BloonsGrandReveal.validateData(
        Object.prototype.hasOwnProperty.call(value.stores, "grandReveal")
          ? value.stores.grandReveal
          : window.BloonsGrandReveal.createDefaultData()
      ),
      eventDayReadiness: validateEventDayReadiness(
        Object.prototype.hasOwnProperty.call(value.stores, "eventDayReadiness")
          ? value.stores.eventDayReadiness
          : createDefaultEventDayReadiness()
      )
    };
    stores.relationshipWarnings = getBackupRelationshipWarnings(stores);
    return stores;
  }

  function makeBackup() {
    buildSnapshot();
    const stores = getRawStores();
    stores.participants = validateParticipants(stores.participants);
    stores.groups = validateGroups(stores.groups);
    stores.assignments = validateAssignments(stores.assignments);
    stores.missions = validateMissions(stores.missions);
    stores.mission01 = validateProgressStore(stores.mission01, "Mission 01");
    stores.mission02 = validateProgressStore(stores.mission02, "Mission 02");
    stores.mission03 = validateProgressStore(stores.mission03, "Mission 03");
    stores.eventControl = window.BloonsEventControl.validateSettings(stores.eventControl);
    stores.grandReveal = window.BloonsGrandReveal.validateData(stores.grandReveal);
    stores.eventDayReadiness = validateEventDayReadiness(stores.eventDayReadiness);
    const backup = {
      format: "bloons-game-backup",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      stores
    };
    validateBackup(backup);
    return backup;
  }

  function localDateStamp() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
  }

  function downloadBackup() {
    const backup = makeBackup();
    backup.stores.eventDayReadiness.lastBackupAt = backup.exportedAt;
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `BLOOMS-game-backup-${localDateStamp()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    document.dispatchEvent(new CustomEvent("bloons:game-backup-exported", {
      detail: { exportedAt: backup.exportedAt }
    }));
  }

  function buildSnapshot() {
    const participantStore = parseStore(storeKeys.participants, "peserta", { schemaVersion: 1, participants: [] });
    if (!participantStore || participantStore.schemaVersion !== 1 ||
      !Array.isArray(participantStore.participants)) {
      throw new Error("Format data peserta tidak valid.");
    }
    const participants = participantStore.participants;
    const mission01Progress = window.BloonsMission01Progress.getForAdmin();
    const mission02Data = window.BloonsMission02Progress.getAdminData();
    const mission03Data = window.BloonsMission02Progress.getMission03AdminData();
    const groupStore = parseStore(storeKeys.groups, "kelompok", { schemaVersion: 1, groups: [] });
    if (!groupStore || groupStore.schemaVersion !== 1 || !Array.isArray(groupStore.groups)) {
      throw new Error("Format data kelompok tidak valid.");
    }
    const missionStore = parseStore(storeKeys.missions, "misi", {
      schemaVersion: 1,
      missions: []
    });
    if (!missionStore || missionStore.schemaVersion !== 1 || !Array.isArray(missionStore.missions)) {
      throw new Error("Format pengaturan misi tidak valid.");
    }
    const settings = window.BloonsEventControl.getSettings();
    const participantById = new Map(participants.map((participant) => [participant.id, participant]));
    const groupByParticipantId = new Map();
    const groupById = new Map();
    groupStore.groups.forEach((group) => {
      groupById.set(group.id, group);
      (Array.isArray(group.memberIds) ? group.memberIds : []).forEach((participantId) => {
        if (!groupByParticipantId.has(participantId)) {
          groupByParticipantId.set(participantId, group.id);
        }
      });
    });
    const assignmentByParticipantId = new Map(
      mission02Data.assignments.map((assignment) => [assignment.participantId, assignment])
    );
    const mission01ByParticipantId = new Map(
      mission01Progress.filter((record) => record.missionId === "mission-01")
        .map((record) => [record.participantId, record])
    );
    const mission02ByParticipantId = new Map(
      mission02Data.progress.map((record) => [record.participantId, record])
    );
    const mission03ByParticipantId = new Map(
      mission03Data.progress.map((record) => [record.participantId, record])
    );
    const missionStatusById = new Map(missionStore.missions.map((mission) => [mission.id, mission.status]));
    const isAssignmentCurrent = (record) => {
      if (!record || record.participantId === record.companionId) return false;
      const assignment = assignmentByParticipantId.get(record.participantId);
      const source = participantById.get(record.participantId);
      const target = participantById.get(record.companionId);
      return Boolean(assignment && source && target && source.status === "active" &&
        target.status === "active" && assignment.status === "assigned" &&
        assignment.targetParticipantId === record.companionId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt);
    };
    const hasConfirmedIncoming = (participantId) => mission03Data.progress.some((record) => {
      if (record.participantId === participantId || record.companionId !== participantId ||
        record.answerStatus !== "completed" ||
        record.confirmedByParticipantId !== participantId) return false;
      const assignment = assignmentByParticipantId.get(record.participantId);
      const sender = participantById.get(record.participantId);
      const target = participantById.get(participantId);
      return Boolean(assignment && sender && target &&
        sender.status === "active" && target.status === "active" &&
        assignment.status === "assigned" &&
        assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt);
    });
    const hasPendingIncoming = (participantId) => mission03Data.progress.some((record) => {
      if (record.participantId === participantId || record.companionId !== participantId ||
        record.answerStatus !== "waiting-for-confirmation") return false;
      const assignment = assignmentByParticipantId.get(record.participantId);
      return Boolean(assignment && assignment.status === "assigned" &&
        assignment.targetParticipantId === participantId &&
        assignment.id === record.assignmentId &&
        assignment.updatedAt === record.assignmentUpdatedAt);
    });
    const isM01Complete = (participantId) => {
      const record = mission01ByParticipantId.get(participantId);
      return Boolean(record && record.completionStatus === "completed");
    };
    const isM02Complete = (participantId) => {
      const record = mission02ByParticipantId.get(participantId);
      return Boolean(record && record.completionStatus === "completed");
    };
    const isM03Complete = (participantId) => {
      const record = mission03ByParticipantId.get(participantId);
      return Boolean(record && record.answerStatus === "completed" &&
        isAssignmentCurrent(record));
    };
    const hasStartedM01 = (id) => mission01ByParticipantId.has(id);
    const hasStartedM02 = (id) => mission02ByParticipantId.has(id);
    const hasStartedM03 = (id) => mission03ByParticipantId.has(id);
    const rows = participants.map((participant) => {
      const id = participant.id;
      const m01 = mission01ByParticipantId.get(id);
      const m02 = mission02ByParticipantId.get(id);
      const m03 = mission03ByParticipantId.get(id);
      const m01Open = settings.missions["mission-01"] &&
        missionStatusById.get("mission-01") !== "inactive";
      const m02Open = settings.missions["mission-02"] &&
        missionStatusById.get("mission-02") !== "inactive";
      const m03Open = settings.missions["mission-03"] &&
        missionStatusById.get("mission-03") !== "inactive";
      const mission01Status = isM01Complete(id) ? "Selesai"
        : m01 ? "Sedang berjalan" : m01Open ? "Belum dimulai" : "Terkunci";
      const mission02Status = isM02Complete(id) ? "Selesai"
        : m02 ? "Sedang berjalan"
          : isM01Complete(id) && m02Open ? "Belum dimulai" : "Terkunci";
      let mission03Status;
      if (isM03Complete(id)) {
        mission03Status = "Selesai";
      } else if (m03 && m03.answerStatus === "revision-required") {
        mission03Status = "Perlu perbaikan";
      } else if (m03 && ["waiting-for-confirmation", "completed"].includes(m03.answerStatus)) {
        mission03Status = "Menunggu konfirmasi";
      } else if (m03) {
        mission03Status = "Sedang dikerjakan";
      } else if (isM02Complete(id) && m03Open) {
        mission03Status = "Belum dimulai";
      } else {
        mission03Status = "Terkunci";
      }
      const completedCount = Number(isM01Complete(id)) + Number(isM02Complete(id));
      const hasAnyProgress = hasStartedM01(id) || hasStartedM02(id);
      const overallStatus = participant.status !== "active" ? "Tidak aktif"
        : completedCount === 2 ? "Selesai"
          : hasAnyProgress ? "Sedang bermain" : "Belum dimulai";
      const groupId = groupByParticipantId.get(id) || "";
      const assignment = assignmentByParticipantId.get(id) || null;
      const target = assignment ? participantById.get(assignment.targetParticipantId) || null : null;
      return {
        participant,
        groupId,
        groupName: groupById.has(groupId) ? groupById.get(groupId).name : "Belum ditentukan",
        assignment,
        target,
        m01,
        m02,
        m03,
        mission01Status,
        mission02Status,
        mission03Status,
        completedCount,
        overallProgress: Number(((completedCount / 2) * 100).toFixed(2)),
        overallStatus,
        hasAnyProgress,
        mission01Complete: isM01Complete(id),
        mission02Complete: isM02Complete(id),
        mission03Complete: isM03Complete(id),
        hasConfirmedIncoming: hasConfirmedIncoming(id),
        hasPendingIncoming: hasPendingIncoming(id),
        assignmentCurrent: m03 ? isAssignmentCurrent(m03) : false
      };
    });
    return {
      participants,
      groups: groupStore.groups,
      groupById,
      groupByParticipantId,
      assignments: mission02Data.assignments,
      assignmentByParticipantId,
      participantById,
      mission01Progress,
      mission02Progress: mission02Data.progress,
      mission03Progress: mission03Data.progress,
      mission01ByParticipantId,
      mission02ByParticipantId,
      mission03ByParticipantId,
      rows,
      settings,
      missionStatusById,
      missionSettings: missionStore.missions
    };
  }

  function formatPercentage(value) {
    return `${Number(value.toFixed(2)).toFixed(2).replace(/\.00$/, "")}%`;
  }

  function setText(element, value) {
    element.textContent = String(value);
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }

  function formatTimestamp(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return "Belum tercatat";
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(value));
  }

  function formatDateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return "Tidak tersedia";
    }
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 ||
      date.getDate() !== day) return "Tidak tersedia";
    return new Intl.DateTimeFormat("id-ID", {
      year: "numeric",
      month: "long",
      day: "numeric"
    }).format(date);
  }

  function missionIsStarted(row) {
    return Boolean(row.m01 || row.m02);
  }

  function renderSummary(data) {
    const activeRows = data.rows.filter((row) => row.participant.status === "active");
    const complete01 = activeRows.filter((row) => row.mission01Complete).length;
    const complete02 = activeRows.filter((row) => row.mission02Complete).length;
    const allComplete = activeRows.filter((row) => row.completedCount === 2).length;
    const notStarted = activeRows.filter((row) => !missionIsStarted(row)).length;
    const inProgress = activeRows.filter((row) =>
      missionIsStarted(row) && row.completedCount < 2
    ).length;
    const average = activeRows.length
      ? (activeRows.reduce((total, row) => total + row.completedCount, 0) /
        (activeRows.length * 2)) * 100
      : 0;
    setText(elements.active, activeRows.length);
    setText(elements.notStarted, notStarted);
    setText(elements.mission01, complete01);
    setText(elements.mission02, complete02);
    setText(elements.inProgress, inProgress);
    setText(elements.average, formatPercentage(average));
    setText(elements.allComplete, allComplete);

    const missionBars = [
      { name: "Mission 01", complete: complete01 },
      { name: "Mission 02", complete: complete02 },
    ];
    elements.bars.replaceChildren();
    missionBars.forEach((mission) => {
      const percent = activeRows.length ? (mission.complete / activeRows.length) * 100 : 0;
      const item = createElement("div", "game-progress-bar-item");
      const label = createElement("div", "game-progress-bar-label");
      label.append(createElement("strong", "", mission.name),
        createElement("span", "", `${mission.complete} dari ${activeRows.length} peserta aktif · ${formatPercentage(percent)}`));
      const track = createElement("div", "game-progress-bar-track");
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", `Penyelesaian ${mission.name}`);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", String(Number(percent.toFixed(2))));
      const fill = createElement("span");
      fill.style.width = `${percent}%`;
      track.append(fill);
      item.append(label, track);
      elements.bars.append(item);
    });
  }

  function buildWarnings(data) {
    const warnings = [];
    const participantIds = new Set(data.participants.map((participant) => participant.id));
    const groupMembers = new Set();
    data.groups.forEach((group) => {
      (Array.isArray(group.memberIds) ? group.memberIds : []).forEach((participantId) => {
        if (!participantIds.has(participantId)) {
          warnings.push(`Kelompok “${group.name}” merujuk pada peserta yang tidak ditemukan.`);
        }
        if (groupMembers.has(participantId)) {
          warnings.push("Ada peserta yang tercatat di lebih dari satu kelompok.");
        }
        groupMembers.add(participantId);
      });
    });
    data.assignments.forEach((assignment) => {
      if (!participantIds.has(assignment.participantId) ||
        !participantIds.has(assignment.targetParticipantId)) {
        warnings.push("Ada penentuan companion yang merujuk pada peserta yang tidak ditemukan.");
      }
    });
    data.participants.filter((participant) => participant.status === "active").forEach((participant) => {
      const assignment = data.assignmentByParticipantId.get(participant.id);
      if (!data.groupByParticipantId.has(participant.id)) {
        warnings.push(`${participant.fullName} belum tergabung dalam kelompok awal.`);
      }
      if (!assignment) {
        warnings.push(`${participant.fullName} belum memiliki companion.`);
        return;
      }
      const target = data.participantById.get(assignment.targetParticipantId);
      if (!target) {
        warnings.push(`Companion untuk ${participant.fullName} tidak ditemukan.`);
        return;
      }
      if (target.status !== "active") {
        warnings.push(`Companion ${target.fullName} untuk ${participant.fullName} tidak aktif.`);
      }
      if (assignment.status !== "assigned") {
        warnings.push(`Penentuan companion ${participant.fullName} perlu ditinjau.`);
      }
      if (target.id === participant.id ||
        data.groupByParticipantId.get(target.id) === data.groupByParticipantId.get(participant.id)) {
        warnings.push(`Penentuan companion ${participant.fullName} tidak memenuhi aturan kelompok.`);
      }
      if (!target.pin || !target.pin.trim()) {
        warnings.push(`PIN companion ${participant.fullName} belum diatur; verifikasi Mission 02 mungkin terhambat.`);
      }
    });
    const missionProgress = [
      ["Mission 01", data.mission01Progress],
      ["Mission 02", data.mission02Progress]
    ];
    missionProgress.forEach(([missionName, records]) => {
      records.forEach((record) => {
        if (!participantIds.has(record.participantId)) {
          warnings.push(`Catatan ${missionName} merujuk pada peserta yang tidak ditemukan.`);
        }
      });
    });
    data.mission01Progress.forEach((record) => {
      if (record.identifiedMemberIds.some((id) => !participantIds.has(id))) {
        warnings.push("Jawaban Mission 01 merujuk pada peserta yang tidak ditemukan.");
      }
    });
    data.mission02Progress.forEach((record) => {
      const assignment = data.assignmentByParticipantId.get(record.participantId);
      if (!assignment || assignment.id !== record.assignmentId ||
        assignment.updatedAt !== record.assignmentUpdatedAt) {
        warnings.push("Catatan Mission 02 tidak cocok dengan penentuan companion saat ini.");
      }
    });
    return [...new Set(warnings)];
  }

  function getReadinessReport() {
    const data = buildSnapshot();
    const grandRevealData = window.BloonsGrandReveal.getAdminData();
    return {
      participants: data.participants,
      groups: data.groups,
      assignments: data.assignments,
      missionSettings: data.missionSettings,
      eventSettings: data.settings,
      mission01Progress: data.mission01Progress,
      mission02Progress: data.mission02Progress,
      mission03Progress: data.mission03Progress,
      warnings: buildWarnings(data),
      grandReveal: window.BloonsGrandReveal.getAdminOverview(),
      grandRevealData
    };
  }

  function updateSelectOptions(select, values, placeholder, selectedValue) {
    const option = createElement("option", "", placeholder);
    option.value = "";
    const options = [option];
    values.forEach((value) => {
      const item = createElement("option", "", value.label || value);
      item.value = value.value || value;
      options.push(item);
    });
    select.replaceChildren(...options);
    if ([...select.options].some((item) => item.value === selectedValue)) {
      select.value = selectedValue;
    }
  }

  function updateFilters(data) {
    const groupValue = elements.groupFilter.value;
    const divisionValue = elements.divisionFilter.value;
    const groups = data.groups.map((group) => ({ value: group.id, label: group.name }));
    groups.push({ value: "__unassigned__", label: "Belum ditentukan" });
    const divisions = [...new Set(data.participants.map((participant) => participant.division)
      .filter(Boolean))].sort((first, second) => first.localeCompare(second, "id"));
    updateSelectOptions(elements.groupFilter, groups, "Semua kelompok", groupValue);
    updateSelectOptions(elements.divisionFilter, divisions, "Semua divisi", divisionValue);
    updateSelectOptions(elements.overallFilter, overallStatusOptions, "Semua status", elements.overallFilter.value);
    updateSelectOptions(elements.mission01Filter, missionStatusOptions.mission01, "Semua status", elements.mission01Filter.value);
    updateSelectOptions(elements.mission02Filter, missionStatusOptions.mission02, "Semua status", elements.mission02Filter.value);
  }

  function addStatusCell(row, value) {
    const cell = createElement("td");
    const key = value.toLocaleLowerCase("id-ID")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    cell.append(createElement("span", `game-progress-status is-${key}`, value));
    row.append(cell);
  }

  function getFilteredRows(data) {
    const search = elements.search.value.trim().toLocaleLowerCase("id-ID");
    const groupId = elements.groupFilter.value;
    const division = elements.divisionFilter.value;
    const overallStatus = elements.overallFilter.value;
    const mission01Status = elements.mission01Filter.value;
    const mission02Status = elements.mission02Filter.value;
    const rows = data.rows.filter((row) =>
      (!search || row.participant.fullName.toLocaleLowerCase("id-ID").includes(search)) &&
      (!groupId || (groupId === "__unassigned__" ? !row.groupId : row.groupId === groupId)) &&
      (!division || row.participant.division === division) &&
      (!overallStatus || row.overallStatus === overallStatus) &&
      (!mission01Status || row.mission01Status === mission01Status) &&
      (!mission02Status || row.mission02Status === mission02Status)
    );
    const sort = elements.sort.value;
    rows.sort((first, second) => {
      if (sort === "name-desc") return second.participant.fullName.localeCompare(first.participant.fullName, "id");
      if (sort === "progress-desc") return second.overallProgress - first.overallProgress ||
        first.participant.fullName.localeCompare(second.participant.fullName, "id");
      if (sort === "progress-asc") return first.overallProgress - second.overallProgress ||
        first.participant.fullName.localeCompare(second.participant.fullName, "id");
      return first.participant.fullName.localeCompare(second.participant.fullName, "id");
    });
    return rows;
  }

  function renderTable(data) {
    const rows = getFilteredRows(data);
    elements.rows.replaceChildren();
    rows.forEach((item, index) => {
      const row = createElement("tr");
      row.append(createElement("td", "", index + 1),
        createElement("td", "game-progress-name", item.participant.fullName),
        createElement("td", "", item.groupName),
        createElement("td", "", item.participant.division));
      addStatusCell(row, item.mission01Status);
      addStatusCell(row, item.mission02Status);
      row.append(createElement("td", "game-progress-percent", formatPercentage(item.overallProgress)));
      addStatusCell(row, item.overallStatus);
      const detailCell = createElement("td");
      const detailButton = createElement("button", "game-progress-detail-button", "Lihat detail");
      detailButton.type = "button";
      detailButton.dataset.participantId = item.participant.id;
      detailCell.append(detailButton);
      row.append(detailCell);
      elements.rows.append(row);
    });
    elements.empty.hidden = rows.length > 0;
  }

  function appendDetailSection(title, entries) {
    const section = createElement("section", "game-progress-detail-section");
    section.dataset.detailSection = title;
    section.append(createElement("h3", "", title));
    const list = createElement("dl", "game-progress-detail-list");
    entries.forEach(([label, value]) => {
      list.append(createElement("dt", "", label), createElement("dd", "", value));
    });
    section.append(list);
    elements.detailContent.append(section);
    return section;
  }

  function renderParticipantDetail(participantId) {
    const data = latestData;
    const row = data && data.rows.find((entry) => entry.participant.id === participantId);
    if (!row) {
      throw new Error("Data peserta tidak ditemukan. Muat ulang halaman, lalu coba lagi.");
    }
    const participant = row.participant;
    const assignment = row.assignment;
    const target = row.target;
    const group = data.groupById.get(row.groupId);
    const groupNames = new Map(data.groups.map((entry) => [entry.id, entry.name]));
    const mission01 = row.m01;
    const mission02 = row.m02;
    const identifiedNames = mission01
      ? mission01.identifiedMemberIds.map((id) => data.participantById.get(id)?.fullName || "Peserta tidak ditemukan")
      : [];
    elements.detailTitle.textContent = participant.fullName;
    elements.detailContent.replaceChildren();
    appendDetailSection("Informasi peserta", [
      ["Nama lengkap", participant.fullName],
      ["Tempat lahir", participant.placeOfBirth],
      ["Tanggal lahir", formatDateOnly(participant.dateOfBirth)],
      ["Divisi asli", participant.division],
      ["Kelompok awal", group ? group.name : "Belum ditentukan"],
      ["Companion", target ? target.fullName : "Belum ditentukan"],
      ["Kelompok companion", target ? groupNames.get(data.groupByParticipantId.get(target.id)) || "Belum ditentukan" : "Belum ditentukan"],
      ["Status penentuan", !assignment ? "Belum ditentukan"
        : assignment.status === "assigned" ? "Ditugaskan"
          : "Perlu ditinjau"],
      ["Status peserta", participant.status === "active" ? "Aktif" : "Tidak aktif"]
    ]);
    appendDetailSection("Mission 01 — Getting to Know You", [
      ["Status", row.mission01Status],
      ["Waktu mulai", mission01 ? formatTimestamp(mission01.startedAt) : "Belum dimulai"],
      ["Waktu selesai", mission01 ? formatTimestamp(mission01.completedAt) : "Belum selesai"],
      ["Anggota yang dikenali", identifiedNames.length ? identifiedNames.join(", ") : "Belum ada"]
    ]);
    appendDetailSection("Mission 02 — Find Your Companion", [
      ["Status", row.mission02Status],
      ["Waktu mulai", mission02 ? formatTimestamp(mission02.startedAt) : "Belum dimulai"],
      ["Waktu selesai", mission02 ? formatTimestamp(mission02.completedAt) : "Belum selesai"]
    ]);
    if (mission01 && mission01.identifiedMemberIds.length) {
      const note = createElement("p", "game-progress-detail-note",
        "Data lama tidak mencatat waktu pengenalan untuk setiap anggota. Waktu mulai dan selesai yang tersedia ditampilkan di atas.");
      const m01Section = elements.detailContent.querySelector(
        '[data-detail-section="Mission 01 — Getting to Know You"]'
      );
      m01Section.append(note);
    }
    elements.detailDialog.showModal();
  }

  function renderProgress() {
    elements.error.hidden = true;
    try {
      latestData = buildSnapshot();
      renderSummary(latestData);
      const warnings = buildWarnings(latestData);
      elements.warnings.replaceChildren();
      warnings.forEach((warning) => elements.warnings.append(createElement("li", "", warning)));
      if (!warnings.length) {
        elements.warnings.append(createElement("li", "is-clear", "Tidak ditemukan masalah konsistensi pada data yang tersedia."));
      }
      setText(elements.warningCount, `${warnings.length} peringatan`);
      updateFilters(latestData);
      renderTable(latestData);
    } catch (error) {
      console.error("Could not load combined game progress.", error);
      elements.error.textContent = error.message || "Game Progress tidak dapat dimuat. Periksa penyimpanan lokal.";
      elements.error.hidden = false;
      elements.rows.replaceChildren();
      elements.bars.replaceChildren();
      elements.warnings.replaceChildren();
      elements.empty.hidden = false;
      elements.empty.textContent = "Data progres tidak dapat ditampilkan.";
      latestData = null;
    }
  }

  const gameStatusLabels = {
    "not-started": "Belum dimulai",
    "in-progress": "Berlangsung",
    paused: "Dihentikan sementara",
    finished: "Selesai"
  };

  function renderEventSettings() {
    elements.eventError.hidden = true;
    try {
      const settings = window.BloonsEventControl.getSettings();
      elements.eventForm.elements.namedItem("gameStatus").value = settings.gameStatus;
      ["mission-01", "mission-02"].forEach((missionId) => {
        const control = elements.eventForm.elements.namedItem(missionId);
        if (control) control.checked = settings.missions[missionId];
      });
      ["allowNewMissions", "allowContinueStartedMissions",
        "allowMission03Submission", "allowMission03Revision"].forEach((key) => {
        const control = elements.eventForm.elements.namedItem(key);
        if (control) control.checked = settings[key];
      });
      elements.eventStatus.textContent = `Status permainan saat ini: ${gameStatusLabels[settings.gameStatus]}.`;
    } catch (error) {
      console.error("Could not load event controls.", error);
      elements.eventError.textContent = error.message || "Pengaturan permainan tidak dapat dimuat.";
      elements.eventError.hidden = false;
    }
  }

  function handleEventSettingsSubmit(event) {
    event.preventDefault();
    elements.eventError.hidden = true;
    const formData = new FormData(elements.eventForm);
    const nextSettings = {
      schemaVersion: 1,
      gameStatus: formData.get("gameStatus"),
      missions: {
        "mission-01": formData.has("mission-01"),
        "mission-02": formData.has("mission-02")
      },
      allowNewMissions: formData.has("allowNewMissions"),
      allowContinueStartedMissions: formData.has("allowContinueStartedMissions"),
      allowMission03Submission: formData.has("allowMission03Submission"),
      allowMission03Revision: formData.has("allowMission03Revision")
    };
    try {
      const current = window.BloonsEventControl.getSettings();
      const normalized = window.BloonsEventControl.validateSettings(nextSettings);
      if (JSON.stringify(current) === JSON.stringify(normalized)) {
        elements.eventStatus.textContent = "Tidak ada perubahan pengaturan.";
        return;
      }
      if (!window.confirm("Simpan perubahan Event Control? Progres peserta tidak akan dihapus.")) return;
      window.BloonsEventControl.saveSettings(normalized);
      elements.eventStatus.textContent = `Pengaturan permainan berhasil disimpan. Status: ${gameStatusLabels[normalized.gameStatus]}.`;
      renderProgress();
    } catch (error) {
      console.error("Could not save event controls.", error);
      elements.eventError.textContent = error.message || "Pengaturan permainan tidak dapat disimpan.";
      elements.eventError.hidden = false;
    }
  }

  function showImportError(message) {
    pendingImport = null;
    elements.importButton.disabled = true;
    elements.importSummary.textContent = message;
  }

  function makeImportSummary(stores) {
    const summary = [
      `${stores.participants.participants.length} peserta`,
      `${stores.groups.groups.length} kelompok`,
      `${stores.assignments.assignments.length} penentuan companion`,
      `${stores.mission01.progress.length} catatan Mission 01`,
      `${stores.mission02.progress.length} catatan Mission 02`,
      `${stores.mission03.progress.length} jawaban Mission 03`,
      `${stores.grandReveal.mappings.length} pemetaan bunga dan Garden Zone`,
      `${stores.grandReveal.revealRecords.length} hasil Grand Reveal`
    ].join(" · ");
    const warningCount = stores.relationshipWarnings ? stores.relationshipWarnings.length : 0;
    if (!warningCount) return summary;
    const warningDetails = stores.relationshipWarnings.slice(0, 3).join(" ");
    const remainingWarnings = warningCount > 3
      ? ` Masih ada ${warningCount - 3} temuan lainnya.`
      : "";
    return `${summary}. Peringatan relasi (${warningCount}): ${warningDetails}${remainingWarnings} Catatan lama tetap dipertahankan.`;
  }

  function handleImportFileChange() {
    pendingImport = null;
    elements.importButton.disabled = true;
    elements.backupFeedback.textContent = "";
    const file = elements.importFile.files && elements.importFile.files[0];
    if (!file) {
      elements.importSummary.textContent = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        pendingImport = validateBackup(parsed);
        elements.importSummary.textContent = `Backup valid: ${makeImportSummary(pendingImport)}. PIN peserta tidak akan dipulihkan.`;
        elements.importButton.disabled = false;
      } catch (error) {
        showImportError(error.message || "Berkas backup tidak dapat dibaca.");
      }
    };
    reader.onerror = () => showImportError("Berkas tidak dapat dibaca dari perangkat ini.");
    reader.readAsText(file);
  }

  function commitImport(stores) {
    const nextValues = {};
    Object.keys(storeKeys).forEach((name) => {
      nextValues[storeKeys[name]] = JSON.stringify(stores[name]);
    });
    const previousValues = {};
    Object.values(storeKeys).forEach((key) => {
      previousValues[key] = localStorage.getItem(key);
    });
    const writtenKeys = [];
    try {
      Object.keys(nextValues).forEach((key) => {
        localStorage.setItem(key, nextValues[key]);
        writtenKeys.push(key);
      });
    } catch (error) {
      const rollbackErrors = [];
      writtenKeys.reverse().forEach((key) => {
        try {
          const previous = previousValues[key];
          if (previous === null) localStorage.removeItem(key);
          else localStorage.setItem(key, previous);
        } catch (rollbackError) {
          rollbackErrors.push(`${key}: ${rollbackError.message}`);
        }
      });
      if (rollbackErrors.length) {
        throw new Error(`Import gagal dan sebagian data sebelumnya tidak dapat dipulihkan. Periksa penyimpanan lokal: ${rollbackErrors.join("; ")}`);
      }
      throw new Error("Import gagal. Data sebelumnya telah dipulihkan; periksa ruang penyimpanan browser.");
    }
  }

  function handleImport() {
    if (!pendingImport) return;
    const counts = makeImportSummary(pendingImport);
    if (!window.confirm(`Import akan mengganti data permainan di browser ini dengan backup berikut: ${counts}. PIN peserta tidak disertakan dan harus diatur ulang. Lanjutkan?`)) {
      return;
    }
    try {
      if (elements.backupBeforeImport.checked) {
        downloadBackup();
      }
      commitImport(pendingImport);
      elements.backupFeedback.textContent = "Data berhasil diimpor. Halaman akan dimuat ulang agar seluruh bagian membaca data terbaru.";
      pendingImport = null;
      elements.importButton.disabled = true;
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      console.error("Could not import game data.", error);
      elements.backupFeedback.textContent = error.message || "Data tidak dapat diimpor.";
    }
  }

  function renderAll() {
    renderProgress();
    renderEventSettings();
  }

  [elements.search, elements.groupFilter, elements.divisionFilter,
    elements.overallFilter, elements.mission01Filter, elements.mission02Filter,
    elements.sort].forEach((control) => {
    control.addEventListener("input", () => {
      if (latestData) renderTable(latestData);
    });
    control.addEventListener("change", () => {
      if (latestData) renderTable(latestData);
    });
  });
  elements.rows.addEventListener("click", (event) => {
    const button = event.target.closest("[data-participant-id]");
    if (!button) return;
    try {
      renderParticipantDetail(button.dataset.participantId);
    } catch (error) {
      console.error("Could not open participant journey details.", error);
      elements.error.textContent = error.message || "Detail peserta tidak dapat dibuka.";
      elements.error.hidden = false;
    }
  });
  elements.detailClose.addEventListener("click", () => elements.detailDialog.close());
  elements.detailDialog.addEventListener("click", (event) => {
    if (event.target === elements.detailDialog) elements.detailDialog.close();
  });
  elements.eventForm.addEventListener("submit", handleEventSettingsSubmit);
  elements.exportButton.addEventListener("click", () => {
    elements.backupFeedback.textContent = "";
    try {
      downloadBackup();
      elements.backupFeedback.textContent = "File backup Game Data berhasil dibuat dan diunduh.";
    } catch (error) {
      console.error("Could not export game data.", error);
      elements.backupFeedback.textContent = error.message || "Data tidak dapat diekspor.";
    }
  });
  elements.importFile.addEventListener("change", handleImportFileChange);
  elements.importButton.addEventListener("click", handleImport);
  window.addEventListener("storage", (event) => {
    if (Object.values(storeKeys).includes(event.key)) renderAll();
  });
  [
    "bloons:participants-changed",
    "bloons:groups-changed",
    "bloons:companion-assignments-changed",
    "bloons:mission-progress-changed",
    "bloons:mission-02-progress-changed",
    "bloons:mission-03-progress-changed",
    "bloons:event-control-changed"
  ].forEach((eventName) => document.addEventListener(eventName, renderAll));

  window.BloonsGameProgress = Object.freeze({
    getReadinessReport,
    getEventDayReadiness: readEventDayReadiness,
    saveEventDayReadiness
  });

  renderAll();
})();

// Module: grand-reveal-admin.js
"use strict";

(() => {
  const view = document.querySelector("#grand-reveal-view");
  if (!view) return;

  const elements = {
    feedback: document.querySelector("#grand-reveal-feedback"),
    error: document.querySelector("#grand-reveal-error"),
    total: document.querySelector("#grand-reveal-total"),
    complete: document.querySelector("#grand-reveal-missions-complete"),
    incomplete: document.querySelector("#grand-reveal-missions-incomplete"),
    mapped: document.querySelector("#grand-reveal-mapped"),
    unmapped: document.querySelector("#grand-reveal-unmapped"),
    opened: document.querySelector("#grand-reveal-opened"),
    revealStatus: document.querySelector("#grand-reveal-status"),
    readinessNote: document.querySelector("#grand-reveal-readiness-note"),
    settingsForm: document.querySelector("#grand-reveal-settings-form"),
    enabled: document.querySelector("#grand-reveal-enabled"),
    mappingVersion: document.querySelector("#grand-reveal-mapping-version"),
    warnings: document.querySelector("#grand-reveal-mapping-warnings"),
    mappingRows: document.querySelector("#grand-reveal-mapping-rows"),
    noDivisions: document.querySelector("#grand-reveal-no-divisions"),
    readyCount: document.querySelector("#grand-reveal-ready-count"),
    readinessRows: document.querySelector("#grand-reveal-readiness-rows"),
    noParticipants: document.querySelector("#grand-reveal-no-participants"),
    mappingHistoryCount: document.querySelector("#grand-reveal-mapping-history-count"),
    mappingHistoryList: document.querySelector("#grand-reveal-mapping-history-list"),
    noMappingHistory: document.querySelector("#grand-reveal-no-mapping-history"),
    activityCount: document.querySelector("#grand-reveal-activity-count"),
    activityList: document.querySelector("#grand-reveal-activity-list"),
    noActivity: document.querySelector("#grand-reveal-no-activity"),
    mappingDialog: document.querySelector("#grand-reveal-mapping-dialog"),
    mappingForm: document.querySelector("#grand-reveal-mapping-form"),
    mappingDialogTitle: document.querySelector("#grand-reveal-mapping-dialog-title"),
    editDivision: document.querySelector("#grand-reveal-edit-division"),
    mappingFeedback: document.querySelector("#grand-reveal-mapping-feedback"),
    previewDialog: document.querySelector("#grand-reveal-preview-dialog"),
    previewDivision: document.querySelector("#grand-reveal-preview-division"),
    previewCard: document.querySelector("#grand-reveal-preview-card"),
    previewFlower: document.querySelector("#grand-reveal-preview-flower"),
    previewFlowerName: document.querySelector("#grand-reveal-preview-flower-name"),
    previewMeaning: document.querySelector("#grand-reveal-preview-meaning"),
    previewZoneName: document.querySelector("#grand-reveal-preview-zone-name"),
    previewZoneTheme: document.querySelector("#grand-reveal-preview-zone-theme"),
    previewZoneDescription: document.querySelector("#grand-reveal-preview-zone-description"),
    previewZoneMessage: document.querySelector("#grand-reveal-preview-zone-message"),
    mappingPreview: document.querySelector("#grand-reveal-edit-preview"),
    mappingPreviewFlower: document.querySelector("#grand-reveal-edit-preview-flower"),
    mappingPreviewFlowerName: document.querySelector("#grand-reveal-edit-preview-flower-name"),
    mappingPreviewZoneName: document.querySelector("#grand-reveal-edit-preview-zone-name"),
    overrideDialog: document.querySelector("#grand-reveal-override-dialog"),
    overrideForm: document.querySelector("#grand-reveal-override-form"),
    overrideParticipant: document.querySelector("#grand-reveal-override-participant"),
    overrideReasons: document.querySelector("#grand-reveal-override-reasons"),
    overrideReason: document.querySelector("#grand-reveal-override-reason"),
    overrideFeedback: document.querySelector("#grand-reveal-override-feedback")
  };
  if (Object.values(elements).some((element) => !element)) {
    throw new Error("Tampilan admin Grand Reveal belum lengkap.");
  }

  let latestOverview = null;
  let editingDivision = null;
  let overridingParticipantId = null;

  function makeCell(text, className) {
    const cell = document.createElement("td");
    cell.textContent = text;
    if (className) cell.className = className;
    return cell;
  }

  function makeStatus(text, isReady) {
    const status = document.createElement("span");
    status.className = `game-progress-status${isReady ? " is-selesai" : ""}`;
    status.textContent = text;
    return status;
  }

  function appendAction(row, label, action, dataset) {
    const cell = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "game-progress-detail-button";
    button.textContent = label;
    button.dataset.grandRevealAction = action;
    Object.keys(dataset).forEach((key) => {
      button.dataset[key] = dataset[key];
    });
    cell.append(button);
    row.append(cell);
  }

  function renderMappings(overview) {
    elements.mappingRows.replaceChildren();
    elements.warnings.replaceChildren();
    const warningMessages = overview.missingMappings.map((division) =>
      `Divisi "${division}" belum memiliki pemetaan.`
    );
    overview.mappings.filter((entry) => !entry.registered).forEach((entry) => {
      warningMessages.push(`Pemetaan untuk divisi "${entry.division}" masih tersimpan, tetapi divisi tersebut tidak lagi digunakan.`);
    });
    warningMessages.forEach((message) => {
      const item = document.createElement("li");
      item.textContent = message;
      elements.warnings.append(item);
    });
    if (!warningMessages.length) {
      const item = document.createElement("li");
      item.className = "is-clear";
      item.textContent = "Semua divisi peserta sudah memiliki pemetaan.";
      elements.warnings.append(item);
    }

    overview.mappings.forEach((entry) => {
      const row = document.createElement("tr");
      const mapping = entry.mapping;
      row.append(makeCell(entry.division, "game-progress-name"));
      row.append(makeCell(entry.registered ? "Terdaftar" : "Tidak lagi terdaftar"));
      row.append(makeCell(mapping ? `${mapping.flowerSymbol} ${mapping.flowerName}` : "Belum diatur"));
      row.append(makeCell(mapping ? mapping.zoneName : "Belum diatur"));
      const actions = document.createElement("td");
      if (mapping) {
        const preview = document.createElement("button");
        preview.type = "button";
        preview.className = "game-progress-detail-button";
        preview.textContent = "Preview";
        preview.dataset.grandRevealAction = "preview";
        preview.dataset.division = entry.division;
        actions.append(preview);
      }
      if (entry.registered) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "game-progress-detail-button grand-reveal-inline-action";
        edit.textContent = mapping ? "Edit" : "Atur pemetaan";
        edit.dataset.grandRevealAction = "edit-mapping";
        edit.dataset.division = entry.division;
        actions.append(edit);
      }
      row.append(actions);
      elements.mappingRows.append(row);
    });
    elements.noDivisions.hidden = overview.divisions.length > 0;
  }

  function renderReadiness(overview) {
    elements.readinessRows.replaceChildren();
    overview.readiness.forEach((participant) => {
      const row = document.createElement("tr");
      row.append(makeCell(participant.participantName, "game-progress-name"));
      row.append(makeCell(participant.division));
      row.append(makeCell(participant.groupName));
      [participant.mission01Status, participant.mission02Status].forEach((status) => {
        const cell = document.createElement("td");
        cell.append(makeStatus(status, status === "Selesai"));
        row.append(cell);
      });
      const mappingCell = document.createElement("td");
      mappingCell.append(makeStatus(participant.mappingStatus, participant.hasMapping));
      row.append(mappingCell);
      const revealCell = document.createElement("td");
      revealCell.append(makeStatus(
        participant.revealedByOverride ? "Dibuka lewat override" : participant.revealStatus,
        participant.revealStatus === "Sudah dibuka"
      ));
      row.append(revealCell);
      row.append(makeCell(participant.eligible
        ? "Siap dibuka"
        : participant.unmetRequirements.join(" ")));
      const actionCell = document.createElement("td");
      if (participant.overrideAllowed) {
        const override = document.createElement("button");
        override.type = "button";
        override.className = "game-progress-detail-button grand-reveal-override-button";
        override.textContent = "Manual Override";
        override.dataset.grandRevealAction = "override";
        override.dataset.participantId = participant.participantId;
        actionCell.append(override);
      } else {
        actionCell.textContent = participant.eligible
          ? "Peserta dapat membuka sendiri"
          : participant.revealStatus;
      }
      row.append(actionCell);
      elements.readinessRows.append(row);
    });
    elements.noParticipants.hidden = overview.readiness.length > 0;
  }

  function renderActivity(overview) {
    elements.activityList.replaceChildren();
    overview.activityHistory.forEach((entry) => {
      const item = document.createElement("li");
      const summary = document.createElement("p");
      summary.textContent = entry.summary;
      const timestamp = document.createElement("time");
      timestamp.dateTime = entry.at;
      timestamp.textContent = new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(entry.at));
      item.append(summary, timestamp);
      if (entry.reason) {
        const reason = document.createElement("small");
        reason.textContent = `Alasan: ${entry.reason}`;
        item.append(reason);
      }
      elements.activityList.append(item);
    });
    elements.noActivity.hidden = overview.activityHistory.length > 0;
    elements.activityCount.textContent = `${overview.activityHistory.length} aktivitas`;
  }

  function renderMappingHistory(overview) {
    elements.mappingHistoryList.replaceChildren();
    overview.mappingHistory.forEach((entry) => {
      const item = document.createElement("li");
      const summary = document.createElement("p");
      summary.textContent = `${entry.previousMapping ? "Pemetaan diperbarui" : "Pemetaan dibuat"} untuk divisi ${entry.division} (versi ${entry.version}).`;
      const timestamp = document.createElement("time");
      timestamp.dateTime = entry.changedAt;
      timestamp.textContent = new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(entry.changedAt));
      item.append(summary, timestamp);
      elements.mappingHistoryList.append(item);
    });
    elements.noMappingHistory.hidden = overview.mappingHistory.length > 0;
    elements.mappingHistoryCount.textContent = `${overview.mappingHistory.length} perubahan`;
  }

  function render() {
    elements.error.hidden = true;
    try {
      latestOverview = window.BloonsGrandReveal.getAdminOverview();
      elements.total.textContent = String(latestOverview.totalParticipants);
      elements.complete.textContent = String(latestOverview.completedAllMissions);
      elements.incomplete.textContent = String(latestOverview.incompleteAllMissions);
      elements.mapped.textContent = String(latestOverview.mappedParticipants);
      elements.unmapped.textContent = String(latestOverview.unmappedParticipants);
      elements.opened.textContent = String(latestOverview.revealedParticipants);
      elements.readyCount.textContent = `${latestOverview.readyParticipants} peserta siap`;
      elements.mappingVersion.textContent = `Versi pemetaan ${latestOverview.mappingVersion}`;
      elements.enabled.checked = latestOverview.revealEnabled;
      elements.revealStatus.textContent = latestOverview.revealEnabled
        ? "Reveal aktif"
        : "Belum aktif";
      elements.revealStatus.classList.toggle("is-active", latestOverview.revealEnabled);
      elements.readinessNote.textContent = latestOverview.revealEnabled
        ? "Peserta yang memenuhi persyaratan dan belum membuka kejutan dapat melakukannya dari dashboard masing-masing."
        : "Reveal tidak akan terbuka otomatis setelah misi selesai. Admin harus mengaktifkannya.";
      renderMappings(latestOverview);
      renderReadiness(latestOverview);
      renderMappingHistory(latestOverview);
      renderActivity(latestOverview);
    } catch (error) {
      console.error("Could not load admin Grand Reveal data.", error);
      elements.error.textContent = error.message || "Data Grand Reveal tidak dapat dimuat.";
      elements.error.hidden = false;
    }
  }

  function fillMappingForm(division) {
    const mapping = latestOverview.mappings.find((entry) =>
      entry.division === division
    );
    if (!mapping || !mapping.registered) return;
    editingDivision = division;
    elements.mappingForm.reset();
    elements.mappingFeedback.textContent = "";
    elements.mappingDialogTitle.textContent = mapping.mapping
      ? "Edit pemetaan"
      : "Atur identitas";
    elements.editDivision.textContent = `Divisi: ${division}`;
    const value = mapping.mapping;
    elements.mappingForm.elements.namedItem("flowerPreset").value =
      value ? value.flowerPreset || "" : "";
    if (value) {
      elements.mappingForm.elements.namedItem("flowerName").value = value.flowerName;
      elements.mappingForm.elements.namedItem("flowerSymbol").value = value.flowerSymbol;
      elements.mappingForm.elements.namedItem("flowerMeaning").value = value.flowerMeaning;
      elements.mappingForm.elements.namedItem("zoneName").value = value.zoneName;
      elements.mappingForm.elements.namedItem("zoneTheme").value = value.zoneTheme;
      elements.mappingForm.elements.namedItem("zoneVisual").value = value.zoneVisual;
      elements.mappingForm.elements.namedItem("zoneColor").value = value.zoneColor;
      elements.mappingForm.elements.namedItem("zoneDescription").value = value.zoneDescription;
      elements.mappingForm.elements.namedItem("zoneMessage").value = value.zoneMessage;
    }
    updateEditorPreview();
    elements.mappingDialog.showModal();
  }

  function updateEditorPreview() {
    const form = elements.mappingForm.elements;
    elements.mappingPreviewFlower.textContent = form.namedItem("flowerSymbol").value;
    elements.mappingPreviewFlowerName.textContent =
      form.namedItem("flowerName").value.trim() || "Nama bunga";
    elements.mappingPreviewZoneName.textContent =
      form.namedItem("zoneName").value.trim() || "Nama Garden Zone";
    elements.mappingPreview.dataset.color = form.namedItem("zoneColor").value;
    elements.mappingPreview.dataset.visual = form.namedItem("zoneVisual").value;
    elements.mappingPreview.dataset.flowerPreset = form.namedItem("flowerPreset").value;
  }

  function applyFlowerPreset() {
    const form = elements.mappingForm.elements;
    const selectedPreset = window.BloonsGrandReveal.getFlowerPresets().find((preset) =>
      preset.id === form.namedItem("flowerPreset").value
    );
    if (!selectedPreset) {
      updateEditorPreview();
      return;
    }
    Object.keys(selectedPreset).filter((key) => key !== "id").forEach((key) => {
      const field = form.namedItem(key);
      if (field) field.value = selectedPreset[key];
    });
    updateEditorPreview();
  }

  function showPreview(division) {
    const mapping = latestOverview.mappings.find((entry) =>
      entry.division === division && entry.mapping
    );
    if (!mapping) return;
    const value = mapping.mapping;
    elements.previewDivision.textContent = `Divisi: ${division}`;
    elements.previewCard.dataset.color = value.zoneColor;
    elements.previewCard.dataset.visual = value.zoneVisual;
    elements.previewCard.dataset.flowerPreset = value.flowerPreset || "";
    elements.previewFlower.textContent = value.flowerSymbol;
    elements.previewFlowerName.textContent = value.flowerName;
    elements.previewMeaning.textContent = value.flowerMeaning;
    elements.previewZoneName.textContent = value.zoneName;
    elements.previewZoneTheme.textContent = value.zoneTheme;
    elements.previewZoneDescription.textContent = value.zoneDescription;
    elements.previewZoneMessage.textContent = value.zoneMessage;
    elements.previewDialog.showModal();
  }

  function showOverride(participantId) {
    const participant = latestOverview.readiness.find((entry) =>
      entry.participantId === participantId && entry.overrideAllowed
    );
    if (!participant) return;
    overridingParticipantId = participantId;
    elements.overrideParticipant.textContent = participant.participantName;
    elements.overrideReasons.replaceChildren();
    participant.unmetRequirements.filter((requirement) =>
      requirement.startsWith("Mission ")
    ).forEach((requirement) => {
      const item = document.createElement("li");
      item.textContent = requirement;
      elements.overrideReasons.append(item);
    });
    elements.overrideReason.value = "";
    elements.overrideFeedback.textContent = "";
    elements.overrideDialog.showModal();
  }

  elements.settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    elements.error.hidden = true;
    try {
      if (elements.enabled.checked === latestOverview.revealEnabled) {
        elements.feedback.textContent = "Tidak ada perubahan pengaturan.";
        return;
      }
      const confirmation = elements.enabled.checked
        ? "Aktifkan akses Grand Reveal? Peserta yang memenuhi persyaratan akan dapat membuka kejutan masing-masing."
        : "Nonaktifkan akses baru Grand Reveal? Peserta yang sudah membuka kejutan tetap dapat melihat hasilnya.";
      if (!window.confirm(confirmation)) {
        elements.enabled.checked = latestOverview.revealEnabled;
        return;
      }
      window.BloonsGrandReveal.setRevealEnabled(elements.enabled.checked);
      elements.feedback.textContent = elements.enabled.checked
        ? "Akses Grand Reveal berhasil diaktifkan."
        : "Akses baru Grand Reveal berhasil dinonaktifkan.";
      render();
    } catch (error) {
      console.error("Could not update Grand Reveal settings.", error);
      render();
      elements.error.textContent = error.message || "Pengaturan Grand Reveal tidak dapat disimpan.";
      elements.error.hidden = false;
    }
  });

  elements.mappingForm.addEventListener("input", updateEditorPreview);
  elements.mappingForm.addEventListener("change", updateEditorPreview);
  elements.mappingForm.elements.namedItem("flowerPreset").addEventListener("change", applyFlowerPreset);
  elements.mappingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    elements.mappingFeedback.textContent = "";
    if (!editingDivision) return;
    const form = elements.mappingForm.elements;
    const mapping = {
      division: editingDivision,
      flowerPreset: form.namedItem("flowerPreset").value,
      flowerName: form.namedItem("flowerName").value,
      flowerSymbol: form.namedItem("flowerSymbol").value,
      flowerMeaning: form.namedItem("flowerMeaning").value,
      zoneName: form.namedItem("zoneName").value,
      zoneTheme: form.namedItem("zoneTheme").value,
      zoneVisual: form.namedItem("zoneVisual").value,
      zoneColor: form.namedItem("zoneColor").value,
      zoneDescription: form.namedItem("zoneDescription").value,
      zoneMessage: form.namedItem("zoneMessage").value
    };
    if (!window.confirm(`Simpan pemetaan untuk divisi "${editingDivision}"? Hasil reveal yang sudah dibuka tidak akan berubah.`)) return;
    try {
      const result = window.BloonsGrandReveal.saveMapping(mapping);
      elements.mappingDialog.close();
      elements.feedback.textContent = result.changed
        ? `Pemetaan untuk divisi "${editingDivision}" berhasil disimpan.`
        : "Tidak ada perubahan pada pemetaan.";
      editingDivision = null;
      render();
    } catch (error) {
      console.error("Could not save Grand Reveal mapping.", error);
      elements.mappingFeedback.textContent = error.message || "Pemetaan tidak dapat disimpan.";
    }
  });

  elements.overrideForm.addEventListener("submit", (event) => {
    event.preventDefault();
    elements.overrideFeedback.textContent = "";
    if (!overridingParticipantId) return;
    if (!window.confirm("Konfirmasi Manual Override? Reveal peserta akan dibuka dan tindakan ini dicatat di riwayat admin.")) return;
    try {
      window.BloonsGrandReveal.manualOverride(
        overridingParticipantId,
        elements.overrideReason.value
      );
      elements.overrideDialog.close();
      elements.feedback.textContent = "Manual Override berhasil dicatat dan reveal peserta telah dibuka.";
      overridingParticipantId = null;
      render();
    } catch (error) {
      console.error("Could not apply Grand Reveal Manual Override.", error);
      elements.overrideFeedback.textContent = error.message || "Manual Override tidak dapat dilakukan.";
    }
  });

  view.addEventListener("click", (event) => {
    const button = event.target.closest("[data-grand-reveal-action]");
    if (!button) return;
    if (button.dataset.grandRevealAction === "edit-mapping") {
      fillMappingForm(button.dataset.division);
    } else if (button.dataset.grandRevealAction === "preview") {
      showPreview(button.dataset.division);
    } else if (button.dataset.grandRevealAction === "override") {
      showOverride(button.dataset.participantId);
    }
  });
  document.querySelectorAll("[data-close-grand-reveal-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  [elements.mappingDialog, elements.previewDialog, elements.overrideDialog].forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === window.BloonsGrandReveal.storageKey ||
      event.key === "bloons.participants.v1" ||
      event.key === "bloons.groups.v1" ||
      event.key === "bloons.companion-assignments.v1" ||
      event.key === "bloons.mission-progress.v1" ||
      event.key === "bloons.mission-02-progress.v1" ||
      event.key === "bloons.mission-03-progress.v1") {
      render();
    }
  });
  [
    "bloons:grand-reveal-changed",
    "bloons:participants-changed",
    "bloons:groups-changed",
    "bloons:companion-assignments-changed",
    "bloons:mission-progress-changed",
    "bloons:mission-02-progress-changed",
    "bloons:mission-03-progress-changed"
  ].forEach((eventName) => document.addEventListener(eventName, render));

  render();
})();

// Module: event-day-readiness.js
"use strict";

(() => {
  const view = document.querySelector("#event-control-view");
  if (!view) return;

  const elements = {
    error: document.querySelector("#event-day-readiness-error"),
    status: document.querySelector("#event-day-readiness-status"),
    summary: document.querySelector("#event-day-readiness-summary-copy"),
    counts: document.querySelector("#event-day-readiness-counts"),
    list: document.querySelector("#event-day-readiness-list")
  };
  if (Object.values(elements).some((element) => !element)) {
    throw new Error("Tampilan Event Day Readiness belum lengkap.");
  }

  const statusOptions = [
    { value: "unchecked", label: "Belum Diperiksa" },
    { value: "ready", label: "Siap" },
    { value: "issue", label: "Perlu Perbaikan" }
  ];
  const missionIds = ["mission-01", "mission-02"];
  const gameStatusLabels = {
    "not-started": "Belum dimulai",
    "in-progress": "Berlangsung",
    paused: "Dihentikan sementara",
    finished: "Selesai"
  };
  const checklist = [
    {
      category: "Data peserta",
      id: "participant-data",
      title: "Data peserta sudah lengkap dan benar",
      description: "Periksa ejaan nama, divisi, dan status setiap peserta."
    },
    {
      category: "Data peserta",
      id: "participant-pin",
      title: "PIN peserta unik dan sudah diuji",
      description: "Pastikan PIN peserta sudah disetel, tidak duplikat, dan dapat digunakan untuk masuk."
    },
    {
      category: "Data peserta",
      id: "participant-status",
      title: "Status aktif dan nonaktif sudah diperiksa",
      description: "Pastikan status peserta sesuai dengan keikutsertaan pada acara."
    },
    {
      category: "Data peserta",
      id: "inactive-participants",
      title: "Peserta nonaktif sudah ditangani",
      description: "Tinjau peserta nonaktif dan pastikan mereka tidak ikut dalam sesi yang tidak sesuai."
    },
    {
      category: "Kelompok dan companion",
      id: "group-membership",
      title: "Semua peserta sudah masuk kelompok awal",
      description: "Pastikan setiap peserta ditempatkan ke kelompok yang benar."
    },
    {
      category: "Kelompok dan companion",
      id: "group-unique",
      title: "Setiap peserta hanya tercatat di satu kelompok",
      description: "Tinjau anggota ganda atau relasi kelompok yang tidak ditemukan."
    },
    {
      category: "Kelompok dan companion",
      id: "group-composition",
      title: "Komposisi kelompok sudah ditinjau",
      description: "Konfirmasi kapasitas dan pembagian peserta sebelum misi dibuka."
    },
    {
      category: "Misi dan progres",
      id: "mission-settings",
      title: "Pengaturan dan urutan tiga misi sudah sesuai",
      description: "Pastikan Mission 01, 02, dan 03 tersedia dengan urutan yang diharapkan."
    },
    {
      category: "Misi dan progres",
      id: "companion-assignments",
      title: "Penentuan companion sudah lengkap dan valid",
      description: "Pastikan setiap penentuan sesuai aturan kelompok dan tidak perlu ditinjau."
    },
    {
      category: "Misi dan progres",
      id: "event-control",
      title: "Pembukaan misi dan aturan aktivitas sudah diperiksa",
      description: "Pastikan status permainan, akses misi, dan aturan pengiriman jawaban sesuai jadwal."
    },
    {
      category: "Misi dan progres",
      id: "mission-01-progress",
      title: "Progres Mission 01 sudah diperiksa",
      description: "Tinjau catatan identifikasi anggota kelompok dan temuan yang memerlukan tindak lanjut."
    },
    {
      category: "Misi dan progres",
      id: "mission-02-progress",
      title: "Progres Mission 02 sudah diperiksa",
      description: "Pastikan verifikasi companion dan catatan progres dapat dibaca."
    },
    {
      category: "Misi dan progres",
      id: "mission-03-confirmation",
      title: "Konfirmasi jawaban Mission 03 sudah dipantau",
      description: "Tinjau jawaban yang menunggu konfirmasi atau perlu perbaikan."
    },
    {
      category: "Misi dan progres",
      id: "progress-consistency",
      title: "Relasi data dan progres sudah ditinjau",
      description: "Periksa temuan otomatis, termasuk catatan lama yang merujuk pada data yang berubah."
    },
    {
      category: "The Grand Reveal",
      id: "reveal-mapping",
      title: "Pemetaan divisi, bunga, dan Garden Zone sudah lengkap",
      description: "Pastikan setiap divisi terdaftar memiliki pemetaan yang tepat."
    },
    {
      category: "The Grand Reveal",
      id: "reveal-access",
      title: "Status akses Grand Reveal sesuai rencana",
      description: "Pastikan akses reveal aktif atau nonaktif sesuai jadwal acara."
    },
    {
      category: "The Grand Reveal",
      id: "reveal-timing",
      title: "Waktu pembukaan Grand Reveal sudah dikonfirmasi",
      description: "Pastikan reveal tidak dibuka sebelum waktunya."
    },
    {
      category: "Backup dan operasional",
      id: "backup-generated",
      title: "Backup terbaru sudah dibuat",
      description: "Ekspor file backup dan periksa waktu ekspornya."
    },
    {
      category: "Backup dan operasional",
      id: "backup-stored",
      title: "File backup disimpan terpisah dan dapat ditemukan",
      description: "Pastikan file tidak hanya berada di folder unduhan perangkat ini."
    },
    {
      category: "Backup dan operasional",
      id: "local-device",
      title: "Browser dan perangkat operasional sudah dipastikan",
      description: "Data hanya tersedia pada browser dan origin lokal ini; tidak ada sinkronisasi otomatis."
    }
  ];

  let storedData = null;
  let report = null;
  let metrics = null;
  let reportError = "";

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }

  function getMetrics(data) {
    const participants = data.participants;
    const participantsById = new Map(participants.map((participant) =>
      [participant.id, participant]
    ));
    const groupsByParticipantId = new Map();
    const groupMembershipCounts = new Map();
    data.groups.forEach((group) => {
      group.memberIds.forEach((participantId) => {
        groupMembershipCounts.set(participantId, (groupMembershipCounts.get(participantId) || 0) + 1);
        if (!groupsByParticipantId.has(participantId)) {
          groupsByParticipantId.set(participantId, group.id);
        }
      });
    });
    const activeParticipants = participants.filter((participant) => participant.status === "active");
    const pinCounts = new Map();
    participants.forEach((participant) => {
      const pin = typeof participant.pin === "string" ? participant.pin.trim().toLocaleUpperCase("en-US") : "";
      if (pin) pinCounts.set(pin, (pinCounts.get(pin) || 0) + 1);
    });
    const missingPinCount = participants.filter((participant) =>
      participant.status === "active" && (!participant.pin || !participant.pin.trim())
    ).length;
    const duplicatePinCount = [...pinCounts.values()]
      .filter((count) => count > 1)
      .reduce((total, count) => total + count, 0);
    const ungroupedCount = participants.filter((participant) =>
      !groupsByParticipantId.has(participant.id)
    ).length;
    const duplicateGroupCount = [...groupMembershipCounts.values()]
      .filter((count) => count > 1).length;
    const assignmentsByParticipantId = new Map(data.assignments.map((assignment) =>
      [assignment.participantId, assignment]
    ));
    const orphanAssignmentCount = data.assignments.filter((assignment) =>
      !participantsById.has(assignment.participantId) ||
      !participantsById.has(assignment.targetParticipantId)
    ).length;
    let missingAssignmentCount = 0;
    let invalidAssignmentCount = 0;
    activeParticipants.forEach((participant) => {
      const assignment = assignmentsByParticipantId.get(participant.id);
      if (!assignment) {
        missingAssignmentCount += 1;
        return;
      }
      const target = participantsById.get(assignment.targetParticipantId);
      const sourceGroupId = groupsByParticipantId.get(participant.id);
      const targetGroupId = target && groupsByParticipantId.get(target.id);
      if (assignment.status !== "assigned" || !target || target.status !== "active" ||
        target.id === participant.id || !sourceGroupId || !targetGroupId ||
        sourceGroupId === targetGroupId || !target.pin || !target.pin.trim()) {
        invalidAssignmentCount += 1;
      }
    });
    const expectedMissionIds = new Set(missionIds);
    const missionOrder = data.missionSettings.map((mission) => mission.displayOrder);
    const missionSettingsValid = data.missionSettings.length === 3 &&
      new Set(data.missionSettings.map((mission) => mission.id)).size === 3 &&
      data.missionSettings.every((mission) => expectedMissionIds.has(mission.id)) &&
      data.missionSettings.every((mission) => ["active", "inactive"].includes(mission.status)) &&
      new Set(missionOrder).size === 3 &&
      missionOrder.every((order) => Number.isInteger(order) && order >= 1 && order <= 3);
    const missingMappings = data.grandReveal.missingMappings.length;
    const waitingMission03Count = data.mission03Progress.filter((record) =>
      record.answerStatus === "waiting-for-confirmation"
    ).length;
    const revisionMission03Count = data.mission03Progress.filter((record) =>
      record.answerStatus === "revision-required"
    ).length;
    const orphanRevealCount = data.grandRevealData.revealRecords.filter((record) =>
      !participantsById.has(record.participantId)
    ).length;
    const automaticIssueCount = new Set([
      ...data.warnings,
      ...(participants.length === 0 ? ["Belum ada data peserta."] : []),
      ...(!missionSettingsValid ? ["Pengaturan tiga misi belum lengkap atau tidak konsisten."] : []),
      ...(missingMappings ? ["Ada divisi tanpa pemetaan Grand Reveal."] : []),
      ...(orphanAssignmentCount ? ["Ada penentuan companion yang merujuk pada peserta yang tidak tersedia."] : []),
      ...(orphanRevealCount ? ["Ada hasil Grand Reveal yang merujuk pada peserta yang tidak tersedia."] : [])
    ]).size;
    return {
      participants,
      activeParticipants,
      inactiveCount: participants.length - activeParticipants.length,
      missingPinCount,
      duplicatePinCount,
      ungroupedCount,
      duplicateGroupCount,
      missingAssignmentCount,
      invalidAssignmentCount,
      orphanAssignmentCount,
      missionSettingsValid,
      missingMappings,
      orphanRevealCount,
      waitingMission03Count,
      revisionMission03Count,
      automaticIssueCount,
      warnings: data.warnings
    };
  }

  function getEvidence(item, currentMetrics, currentStore) {
    if (!currentMetrics || !report) return "Data operasional belum dapat diperiksa.";
    switch (item.id) {
      case "participant-data":
        return `${currentMetrics.participants.length} peserta tercatat.`;
      case "participant-pin":
        return `${currentMetrics.missingPinCount} peserta aktif belum memiliki PIN; ${currentMetrics.duplicatePinCount} peserta memakai PIN duplikat. PIN tidak ikut dalam backup.`;
      case "participant-status":
        return `${currentMetrics.activeParticipants.length} peserta aktif dan ${currentMetrics.inactiveCount} peserta nonaktif.`;
      case "inactive-participants":
        return `${currentMetrics.inactiveCount} peserta berstatus nonaktif.`;
      case "group-membership":
        return `${currentMetrics.ungroupedCount} peserta belum masuk kelompok.`;
      case "group-unique":
        return `${currentMetrics.duplicateGroupCount} peserta ditemukan di lebih dari satu kelompok.`;
      case "group-composition":
        return `${report.groups.length} kelompok tercatat.`;
      case "mission-settings":
        return currentMetrics.missionSettingsValid
          ? "Tiga misi tersedia dengan urutan yang valid."
          : `Ditemukan ${report.missionSettings.length} pengaturan misi; periksa jumlah, ID, dan urutannya.`;
      case "companion-assignments":
        return `${currentMetrics.missingAssignmentCount} peserta aktif belum memiliki penentuan; ${currentMetrics.invalidAssignmentCount} penentuan perlu ditinjau; ${currentMetrics.orphanAssignmentCount} penentuan merujuk pada peserta yang tidak tersedia.`;
      case "event-control":
        return `Status: ${gameStatusLabels[report.eventSettings.gameStatus] || "Tidak diketahui"}. ` +
          missionIds.map((id, index) =>
            `Mission 0${index + 1}: ${report.eventSettings.missions[id] ? "dibuka" : "ditutup"}`
          ).join(" · ");
      case "mission-01-progress":
        return `${report.mission01Progress.length} catatan progres tersedia.`;
      case "mission-02-progress":
        return `${report.mission02Progress.length} catatan progres tersedia.`;
      case "mission-03-confirmation":
        return `${currentMetrics.waitingMission03Count} jawaban menunggu konfirmasi; ${currentMetrics.revisionMission03Count} perlu perbaikan.`;
      case "progress-consistency":
        return `${currentMetrics.warnings.length} temuan otomatis perlu ditinjau.`;
      case "reveal-mapping":
        return `${report.grandReveal.divisions.length} divisi terdaftar; ${currentMetrics.missingMappings} belum memiliki pemetaan; ${currentMetrics.orphanRevealCount} hasil reveal merujuk pada peserta yang tidak tersedia.`;
      case "reveal-access":
        return `Akses Grand Reveal saat ini ${report.grandReveal.revealEnabled ? "aktif" : "nonaktif"}.`;
      case "reveal-timing":
        return `${report.grandReveal.revealedParticipants} peserta sudah membuka reveal. Pastikan waktu pembukaan sesuai jadwal.`;
      case "backup-generated":
        return currentStore.lastBackupAt
          ? `Ekspor terakhir tercatat ${formatTimestamp(currentStore.lastBackupAt)}.`
          : "Belum ada ekspor backup yang tercatat di browser ini.";
      case "backup-stored":
        return "Pastikan file ada di folder unduhan atau lokasi pilihan browser, lalu salin ke tempat aman.";
      case "local-device":
        return "Penyimpanan memakai localStorage pada browser dan origin ini; perangkat lain tidak menerima perubahan otomatis.";
      default:
        return "";
    }
  }

  function formatTimestamp(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return "waktu tidak diketahui";
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(value));
  }

  function getItemState(id) {
    return storedData.items[id] || { status: "unchecked", note: "", updatedAt: null };
  }

  function persistItem(id, nextValues) {
    try {
      const nextData = {
        schemaVersion: 1,
        items: {
          ...storedData.items,
          [id]: {
            status: nextValues.status,
            note: nextValues.note,
            updatedAt: new Date().toISOString()
          }
        },
        lastBackupAt: storedData.lastBackupAt
      };
      storedData = window.BloonsGameProgress.saveEventDayReadiness(nextData);
      elements.error.hidden = true;
      updateSummary();
    } catch (error) {
      console.error("Could not save event day readiness.", error);
      renderChecklist();
      showError(error.message || "Checklist kesiapan tidak dapat disimpan.");
    }
  }

  function renderCounts(counts) {
    elements.counts.replaceChildren();
    [
      { key: "ready", label: "Siap" },
      { key: "issue", label: "Perlu perbaikan" },
      { key: "unchecked", label: "Belum diperiksa" }
    ].forEach((item) => {
      const badge = createElement("span", `event-day-readiness-count is-${item.key}`);
      badge.append(
        createElement("strong", "", counts[item.key]),
        createElement("span", "", item.label)
      );
      elements.counts.append(badge);
    });
  }

  function updateSummary() {
    const counts = { ready: 0, issue: 0, unchecked: 0 };
    checklist.forEach((item) => {
      counts[getItemState(item.id).status] += 1;
    });
    renderCounts(counts);
    const hasManualIssue = counts.issue > 0;
    const allManuallyReady = counts.ready === checklist.length;
    const hasAutomaticIssue = Boolean(metrics && metrics.automaticIssueCount > 0);
    const status = hasManualIssue || hasAutomaticIssue
      ? "Perlu Perbaikan"
      : allManuallyReady && !reportError ? "Siap (lokal)"
        : "Belum Diperiksa";
    elements.status.textContent = status;
    elements.status.dataset.status = hasManualIssue || hasAutomaticIssue
      ? "issue"
      : allManuallyReady && !reportError ? "ready" : "unchecked";
    const automaticCount = metrics ? metrics.automaticIssueCount : "—";
    elements.summary.textContent =
      `${counts.ready} siap · ${counts.issue} perlu perbaikan · ${counts.unchecked} belum diperiksa · ` +
      `${automaticCount} temuan otomatis.`;
  }

  function renderChecklist() {
    elements.list.replaceChildren();
    const categories = [...new Set(checklist.map((item) => item.category))];
    categories.forEach((category) => {
      const group = createElement("section", "event-day-readiness-group");
      group.setAttribute("aria-label", category);
      group.append(createElement("h4", "", category));
      checklist.filter((item) => item.category === category).forEach((item) => {
        const values = getItemState(item.id);
        const card = createElement("article", "event-day-readiness-item");
        const heading = createElement("div", "event-day-readiness-item-heading");
        const title = createElement("h5", "", item.title);
        const description = createElement("p", "", item.description);
        const evidence = createElement("p", "event-day-readiness-evidence",
          getEvidence(item, metrics, storedData));
        const statusLabel = createElement("label", "event-day-readiness-status-field");
        const statusSelect = document.createElement("select");
        statusSelect.dataset.readinessId = item.id;
        statusSelect.setAttribute("aria-label", `Status: ${item.title}`);
        statusOptions.forEach((option) => {
          const element = createElement("option", "", option.label);
          element.value = option.value;
          statusSelect.append(element);
        });
        statusSelect.value = values.status;
        statusLabel.append(createElement("span", "", "Status pemeriksaan"), statusSelect);
        const noteLabel = createElement("label", "event-day-readiness-note-field");
        const noteInput = document.createElement("textarea");
        noteInput.rows = 2;
        noteInput.maxLength = 500;
        noteInput.value = values.note;
        noteInput.dataset.readinessNoteId = item.id;
        noteInput.setAttribute("aria-label", `Catatan: ${item.title}`);
        noteInput.placeholder = "Catatan (opsional)";
        noteLabel.append(createElement("span", "", "Catatan"), noteInput);
        heading.append(title, statusLabel);
        card.append(heading, description, evidence, noteLabel);
        group.append(card);
      });
      elements.list.append(group);
    });
    updateSummary();
  }

  function showError(message) {
    elements.error.textContent = message;
    elements.error.hidden = false;
  }

  function refresh() {
    elements.error.hidden = true;
    try {
      storedData = window.BloonsGameProgress.getEventDayReadiness();
    } catch (error) {
      console.error("Could not read event day readiness.", error);
      showError(error.message || "Checklist kesiapan tidak dapat dibaca.");
      return;
    }
    try {
      report = window.BloonsGameProgress.getReadinessReport();
      metrics = getMetrics(report);
      reportError = "";
    } catch (error) {
      console.error("Could not inspect event day readiness data.", error);
      report = null;
      metrics = null;
      reportError = error.message || "Data operasional belum dapat diperiksa.";
      showError(reportError);
    }
    renderChecklist();
  }

  elements.list.addEventListener("change", (event) => {
    const select = event.target.closest("[data-readiness-id]");
    if (!select) return;
    const values = getItemState(select.dataset.readinessId);
    persistItem(select.dataset.readinessId, {
      status: select.value,
      note: values.note
    });
  });
  elements.list.addEventListener("focusout", (event) => {
    const textarea = event.target.closest("[data-readiness-note-id]");
    if (!textarea) return;
    const values = getItemState(textarea.dataset.readinessNoteId);
    if (textarea.value === values.note) return;
    persistItem(textarea.dataset.readinessNoteId, {
      status: values.status,
      note: textarea.value
    });
  });
  document.addEventListener("bloons:game-backup-exported", (event) => {
    if (!storedData || !event.detail || !event.detail.exportedAt) return;
    const nextData = {
      schemaVersion: 1,
      items: storedData.items,
      lastBackupAt: event.detail.exportedAt
    };
    try {
      storedData = window.BloonsGameProgress.saveEventDayReadiness(nextData);
      renderChecklist();
    } catch (error) {
      console.error("Could not record backup export time.", error);
      showError(error.message || "Waktu ekspor backup tidak dapat dicatat.");
    }
  });
  document.addEventListener("bloons:event-day-readiness-changed", () => {
    try {
      storedData = window.BloonsGameProgress.getEventDayReadiness();
      renderChecklist();
    } catch (error) {
      console.error("Could not refresh event day readiness.", error);
      showError(error.message || "Checklist kesiapan tidak dapat diperbarui.");
    }
  });
  [
    "bloons:participants-changed",
    "bloons:groups-changed",
    "bloons:companion-assignments-changed",
    "bloons:mission-progress-changed",
    "bloons:mission-02-progress-changed",
    "bloons:mission-03-progress-changed",
    "bloons:event-control-changed"
  ].forEach((eventName) => document.addEventListener(eventName, refresh));
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key.startsWith("bloons.")) refresh();
  });

  refresh();
})();

// Module: participant-dashboard.js
"use strict";

(() => {
  const dashboardMain = document.querySelector("#participant-dashboard-main");
  const welcomeTitle = document.querySelector("#participant-welcome-title");
  const fullName = document.querySelector("#participant-full-name");
  const placeOfBirth = document.querySelector("#participant-place-of-birth");
  const dateOfBirth = document.querySelector("#participant-date-of-birth");
  const pinMask = document.querySelector("#participant-pin-mask");
  const identityGroupName = document.querySelector("#participant-identity-group-name");
  const groupCard = document.querySelector("#participant-group-card");
  const groupName = document.querySelector("#participant-group-name");
  const groupColor = document.querySelector("#participant-group-color");
  const groupMembers = document.querySelector("#participant-group-members");
  const groupEmpty = document.querySelector("#participant-group-empty");
  const missionOneCard = document.querySelector("#participant-mission-01-card");
  const missionOneStatus = document.querySelector("#participant-mission-01-status");
  const missionOneTitle = document.querySelector("#participant-mission-01-title");
  const missionOneDescription = document.querySelector("#participant-mission-01-description");
  const missionOneNote = document.querySelector("#participant-mission-01-note");
  const missionOneProgressLabel = document.querySelector("#participant-mission-01-progress-label");
  const missionOneProgressTrack = document.querySelector("#participant-mission-01-progress-track");
  const missionOneAction = document.querySelector("#participant-mission-01-action");
  const missionTwoStatus = document.querySelector("#participant-mission-02-status");
  const missionTwoNote = document.querySelector("#participant-mission-02-note");
  const missionTwoProgressLabel = document.querySelector("#participant-mission-02-progress-label");
  const missionTwoProgressTrack = document.querySelector("#participant-mission-02-progress-track");
  const missionTwoAction = document.querySelector("#participant-mission-02-action");
  const journeyCount = document.querySelector("#participant-journey-count");
  const journeyPercent = document.querySelector("#participant-journey-percent");
  const journeyTrack = document.querySelector("#participant-journey-track");
  const journeyMissionOne = document.querySelector("#participant-journey-mission-01");
  const journeyMissionTwo = document.querySelector("#participant-journey-mission-02");
  const journeyMessage = document.querySelector("#participant-journey-message");
  const eventNotice = document.querySelector("#participant-event-notice");
  const feedback = document.querySelector("#participant-dashboard-feedback");
  const grandRevealCard = document.querySelector("#participant-grand-reveal-card");
  const grandRevealStatus = document.querySelector("#participant-grand-reveal-status");
  const grandRevealMessage = document.querySelector("#participant-grand-reveal-message");
  const grandRevealButton = document.querySelector("#participant-grand-reveal-button");
  const grandRevealResult = document.querySelector("#participant-grand-reveal-result");
  const grandRevealFeedback = document.querySelector("#participant-grand-reveal-feedback");
  const grandRevealFlower = document.querySelector("#participant-grand-reveal-flower");
  const grandRevealFlowerName = document.querySelector("#participant-grand-reveal-flower-name");
  const grandRevealZoneName = document.querySelector("#participant-grand-reveal-zone-name");
  const grandRevealDownload = document.querySelector("#participant-grand-reveal-download");
  const memoryList = document.querySelector("#participant-memory-list");
  const memoryEmpty = document.querySelector("#participant-memory-empty");
  const memoryCount = document.querySelector("#participant-memory-count");
  const logoutButton = document.querySelector("#participant-logout");
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const missionStorageKey = "bloons.missions.v1";
  const missionProgressStorageKey = "bloons.mission-progress.v1";
  const missionThreeProgressStorageKey = "bloons.mission-03-progress.v1";
  const groupColorLabels = {
    pink: "Merah muda",
    yellow: "Kuning cerah",
    green: "Hijau segar",
    blue: "Biru langit"
  };
  let missionOneJourney = { isComplete: false, hasStarted: false };
  let missionTwoJourneyStatus = "locked";

  if (!dashboardMain) return;
  if (!welcomeTitle || !fullName || !placeOfBirth || !dateOfBirth || !pinMask ||
    !identityGroupName || !groupCard || !groupName || !groupColor || !groupMembers ||
    !groupEmpty || !missionOneCard || !missionOneStatus || !missionOneTitle ||
    !missionOneDescription || !missionOneNote || !missionOneProgressLabel ||
    !missionOneProgressTrack || !missionOneAction || !missionTwoStatus ||
    !missionTwoNote || !missionTwoProgressLabel || !missionTwoProgressTrack ||
    !missionTwoAction || !journeyCount || !journeyPercent || !journeyTrack ||
    !journeyMissionOne || !journeyMissionTwo ||
    !journeyMessage || !eventNotice || !logoutButton || !grandRevealCard ||
    !grandRevealStatus || !grandRevealMessage || !grandRevealButton ||
    !grandRevealResult || !grandRevealFeedback || !grandRevealFlower ||
    !grandRevealFlowerName || !grandRevealZoneName ||
    !grandRevealDownload) {
    throw new Error("Participant Dashboard markup is incomplete.");
  }

  function formatDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return "Tidak tersedia";
    const [, year, month, day] = match;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 ||
      date.getDate() !== Number(day)) return "Tidak tersedia";
    return new Intl.DateTimeFormat("id-ID", {
      year: "numeric",
      month: "long",
      day: "numeric"
    }).format(date);
  }

  function renderGroupMembers(members) {
    groupMembers.replaceChildren();
    members.forEach((member) => {
      const item = document.createElement("li");
      item.className = "participant-group-member";
      const avatar = document.createElement("span");
      avatar.className = "participant-group-member-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = member.fullName.charAt(0).toLocaleUpperCase("id-ID");
      const details = document.createElement("span");
      details.className = "participant-group-member-details";
      const name = document.createElement("strong");
      name.textContent = member.fullName;
      details.append(name);
      item.append(avatar, details);
      groupMembers.append(item);
    });
  }

  function readMissionOneConfiguration() {
    const savedValue = localStorage.getItem(missionStorageKey);
    if (savedValue === null) {
      return {
        title: "GETTING TO KNOW YOU",
        description: "Kenali teman-teman yang tergabung dalam kelompok kebunmu.",
        status: "active"
      };
    }

    const parsed = JSON.parse(savedValue);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.missions)) {
      throw new Error("Mission settings use an unsupported format.");
    }
    const mission = parsed.missions.find((entry) => entry && entry.id === "mission-01");
    if (!mission || typeof mission.title !== "string" ||
      typeof mission.description !== "string" || !mission.title.trim() ||
      !mission.description.trim() || !["active", "inactive"].includes(mission.status)) {
      throw new Error("Mission 01 settings are incomplete.");
    }
    return {
      title: mission.title.trim(),
      description: mission.description.trim(),
      status: mission.status
    };
  }

  function updateJourneyProgress() {
    const completedCount = Number(missionOneJourney.isComplete) +
      Number(missionTwoJourneyStatus === "completed");
    const percentage = Number(((completedCount / 2) * 100).toFixed(2));
    journeyCount.textContent = `${completedCount}/2 Misi Selesai`;
    journeyPercent.textContent = `${percentage.toFixed(2).replace(/\.00$/, "")}%`;
    journeyTrack.setAttribute("aria-valuenow", String(percentage));
    journeyTrack.firstElementChild.style.width = `${percentage}%`;
    journeyMissionOne.textContent = missionOneJourney.isComplete
      ? "Selesai"
      : missionOneJourney.hasStarted ? "Sedang berjalan" : "Belum dimulai";
    journeyMissionTwo.textContent = missionTwoJourneyStatus === "completed"
      ? "Selesai"
      : missionTwoJourneyStatus === "in-progress" ? "Sedang berjalan" : "Belum terbuka";
    journeyMessage.textContent = completedCount === 2
      ? "Kedua misi selesai. Selamat!"
      : missionTwoJourneyStatus === "completed"
          ? "Misi selesai. Terima kasih!"
          : missionOneJourney.isComplete
            ? "Mission 01 selesai. Temukan companion-mu."
            : !missionOneJourney.hasStarted && missionTwoJourneyStatus === "locked"
              ? "Mulai dengan mengenal kelompokmu."
              : "Lanjutkan misimu.";
  }

  function renderMissionOne(participant, group) {
    let configuration;
    try {
      configuration = readMissionOneConfiguration();
      const progress = window.BloonsMission01Progress.getCurrent();
      const groupMembers = group.available && group.name && Array.isArray(group.members)
        ? group.members
        : [];
      const otherMemberIds = groupMembers
        .filter((member) => member.id !== participant.id)
        .map((member) => member.id);
      const identifiedMemberIds = new Set(progress ? progress.identifiedMemberIds : []);
      const identifiedCount = otherMemberIds.filter((memberId) =>
        identifiedMemberIds.has(memberId)
      ).length;
      const isComplete = Boolean(progress && otherMemberIds.length > 0 &&
        identifiedCount === otherMemberIds.length);
      missionOneJourney = { isComplete, hasStarted: Boolean(progress) };
      const status = isComplete ? "SELESAI" : progress ? "SEDANG BERJALAN" : "BELUM DIMULAI";
      const progressPercent = otherMemberIds.length
        ? Math.round((identifiedCount / otherMemberIds.length) * 100)
        : 0;

      missionOneTitle.textContent = configuration.title;
      missionOneDescription.textContent = configuration.description;
      missionOneStatus.textContent = status;
      missionOneStatus.dataset.status = isComplete ? "completed" : progress ? "in-progress" : "not-started";
      missionOneProgressLabel.textContent =
        `${identifiedCount} dari ${otherMemberIds.length} anggota kelompok dikenali`;
      missionOneProgressTrack.setAttribute("aria-valuenow", String(progressPercent));
      missionOneProgressTrack.firstElementChild.style.width = `${progressPercent}%`;
      const actionLabel = configuration.status === "inactive" && !isComplete
        ? "Misi dijeda "
        : isComplete ? "Tinjau misi " : progress ? "Lanjutkan misi " : "Mulai misi ";
      missionOneAction.textContent = actionLabel;
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "→";
      missionOneAction.append(arrow);
      const groupNote = !group.available
        ? "Informasi kelompokmu sementara tidak tersedia."
        : !group.name
          ? "Kamu perlu bergabung dengan kelompok sebelum memulai misi ini."
          : otherMemberIds.length === 0
            ? "Kelompokmu masih bertumbuh. Kembali lagi setelah teman-temanmu bergabung."
            : "";
      const missionNote = configuration.status === "inactive"
        ? "Misi ini sedang dijeda oleh panitia."
        : "";
      missionOneNote.textContent = [missionNote, groupNote].filter(Boolean).join(" ");
    } catch (error) {
      console.error("Could not load Mission 01 on the participant dashboard.", error);
      missionOneJourney = { isComplete: false, hasStarted: false };
      missionOneStatus.textContent = "TIDAK TERSEDIA";
      missionOneNote.textContent = "Informasi misi tidak tersedia. Silakan hubungi panitia.";
      missionOneAction.setAttribute("aria-disabled", "true");
      missionOneAction.removeAttribute("href");
      missionOneAction.removeAttribute("data-page-transition");
      missionOneTitle.textContent = "MISSION 01";
      missionOneDescription.textContent = "Informasi misi tidak dapat dimuat.";
      missionOneProgressLabel.textContent = "Progres tidak tersedia";
      missionOneProgressTrack.setAttribute("aria-valuenow", "0");
      missionOneProgressTrack.firstElementChild.style.width = "0";
      return;
    }
    missionOneAction.removeAttribute("aria-disabled");
    missionOneAction.href = "mission-01.html";
    missionOneAction.setAttribute("data-page-transition", "");
  }

  function renderMissionTwo() {
    try {
      const state = window.BloonsMission02Progress.getCurrentState();
      const photoState = window.BloonsPhotoApproval
        ? window.BloonsPhotoApproval.getPhotoStateForParticipant(
            window.BloonsParticipantAuth.getCurrentParticipant()?.id
          )
        : null;
      const statusLabels = {
        locked: "TERKUNCI",
        "not-started": "BELUM DIMULAI",
        "in-progress": "SEDANG BERJALAN",
        completed: "SELESAI"
      };
      const actionLabels = {
        locked: "Misi belum terbuka",
        "not-started": "Baca petunjuk",
        "in-progress": "Lanjutkan misi",
        completed: "Lihat hasil"
      };
      missionTwoJourneyStatus = state.status;
      missionTwoStatus.textContent = statusLabels[state.status] || "TIDAK TERSEDIA";
      missionTwoStatus.dataset.status = state.status;
      missionTwoNote.textContent = state.needsReview
        ? "Penyelesaian tercatat dan sedang ditinjau panitia."
        : state.status === "locked" ? state.message : "";
      const isComplete = state.status === "completed";
      const photoPercent = !photoState ? (state.status === "in-progress" ? 50 : 0)
        : photoState.status === "waiting-for-confirmation" ? 75
          : photoState.status === "revision-required" ? 60
            : photoState.status === "confirmed" ? 100 : 50;
      const progress = isComplete ? 100 : photoPercent;
      missionTwoProgressLabel.textContent = isComplete
        ? "Foto dikonfirmasi · Misi selesai"
        : photoState?.status === "waiting-for-confirmation" ? "Foto menunggu konfirmasi companion"
          : photoState?.status === "revision-required" ? "Foto perlu diunggah ulang"
            : state.status === "in-progress" ? "PIN diverifikasi · unggah foto" : "Progres akan tersimpan di sini";
      missionTwoProgressTrack.setAttribute("aria-valuenow", String(progress));
      missionTwoProgressTrack.firstElementChild.style.width = `${progress}%`;
      missionTwoAction.textContent = actionLabels[state.status] || "Misi tidak tersedia";
      if (state.status === "locked") {
        missionTwoAction.setAttribute("aria-disabled", "true");
        missionTwoAction.setAttribute("tabindex", "-1");
        missionTwoAction.removeAttribute("href");
        missionTwoAction.removeAttribute("data-page-transition");
      } else {
        missionTwoAction.removeAttribute("aria-disabled");
        missionTwoAction.removeAttribute("tabindex");
        missionTwoAction.href = "mission-02.html";
        missionTwoAction.setAttribute("data-page-transition", "");
      }
    } catch (error) {
      console.error("Could not load Mission 02 on the participant dashboard.", error);
      missionTwoJourneyStatus = "locked";
      missionTwoStatus.textContent = "TIDAK TERSEDIA";
      missionTwoStatus.dataset.status = "unavailable";
      missionTwoNote.textContent = "Misi belum dapat dimuat. Hubungi panitia.";
      missionTwoProgressLabel.textContent = "Progres tidak tersedia";
      missionTwoProgressTrack.setAttribute("aria-valuenow", "0");
      missionTwoProgressTrack.firstElementChild.style.width = "0";
      missionTwoAction.textContent = "Misi tidak tersedia";
      missionTwoAction.setAttribute("aria-disabled", "true");
      missionTwoAction.setAttribute("tabindex", "-1");
      missionTwoAction.removeAttribute("href");
      missionTwoAction.removeAttribute("data-page-transition");
    }
    updateJourneyProgress();
  }

  function renderDashboard() {
    const participant = window.BloonsParticipantAuth.getCurrentParticipant();
    if (!participant) {
      window.BloonsParticipantAuth.requireAuthentication();
      return;
    }

    welcomeTitle.textContent = `HALO, ${participant.fullName.toLocaleUpperCase("id-ID")}!`;
    fullName.textContent = participant.fullName;
    placeOfBirth.textContent = participant.placeOfBirth;
    dateOfBirth.textContent = formatDate(participant.dateOfBirth);
    pinMask.textContent = participant.maskedPin;

    const group = window.BloonsParticipantAuth.getGroupForParticipant(participant.id);
    groupCard.classList.toggle("is-unassigned", group.available && !group.name);
    groupCard.classList.toggle("has-error", !group.available);
    groupCard.dataset.groupColor = group.available ? group.color : "";
    identityGroupName.textContent = !group.available
      ? "Informasi kelompok belum tersedia."
      : group.name || "Informasi kelompokmu akan segera ditampilkan.";
    groupName.textContent = !group.available
      ? "Informasi kelompok belum tersedia."
      : group.name || "Kelompok kebunmu";
    groupColor.textContent = group.available && group.color ? groupColorLabels[group.color] : "";
    groupColor.hidden = !group.available || !group.color;
    groupEmpty.hidden = !group.available || Boolean(group.name);
    renderGroupMembers(group.available && group.name ? group.members : []);
    renderMissionOne(participant, group);
    renderMissionTwo();
    renderGrandReveal();
    try {
      const eventSettings = window.BloonsEventControl.getSettings();
      const eventMessages = {
        "not-started": "Permainan belum dimulai. Tunggu arahan panitia, ya!",
        paused: "Permainan sedang dihentikan sementara oleh panitia. Progresmu tetap tersimpan.",
        finished: "Permainan sudah selesai. Terima kasih sudah menjadi bagian dari BLOOMS!"
      };
      eventNotice.textContent = eventMessages[eventSettings.gameStatus] || "";
      eventNotice.hidden = !eventNotice.textContent;

      const missionOnePermission = window.BloonsEventControl.getActionPermission(
        "mission-01",
        missionOneJourney.hasStarted ? "continue" : "start",
        missionOneJourney.hasStarted
      );
      if (!missionOneJourney.isComplete && !missionOnePermission.allowed) {
        missionOneNote.textContent = [missionOneNote.textContent, missionOnePermission.message]
          .filter(Boolean).join(" ");
        missionOneAction.textContent = "Misi belum tersedia";
        missionOneAction.setAttribute("aria-disabled", "true");
        missionOneAction.setAttribute("tabindex", "-1");
        missionOneAction.removeAttribute("href");
        missionOneAction.removeAttribute("data-page-transition");
      }

    } catch (error) {
      console.error("Could not load event controls on the participant dashboard.", error);
      eventNotice.textContent = "Pengaturan permainan tidak dapat dimuat. Hubungi panitia.";
      eventNotice.hidden = false;
      [missionOneAction, missionTwoAction].forEach((action) => {
        action.setAttribute("aria-disabled", "true");
        action.setAttribute("tabindex", "-1");
        action.removeAttribute("href");
        action.removeAttribute("data-page-transition");
      });
    }
    updateJourneyProgress();
  }

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function wrapCanvasText(context, text, maxWidth) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (context.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function fitCanvasText(context, text, maxWidth, startSize, minSize, weight = "800") {
    let size = startSize;
    while (size > minSize) {
      context.font = `${weight} ${size}px Poppins, Arial`;
      if (context.measureText(String(text || "")).width <= maxWidth) break;
      size -= 2;
    }
    context.font = `${weight} ${size}px Poppins, Arial`;
  }

  function drawWrappedCanvasText(context, text, x, y, maxWidth, lineHeight, maxLines) {
    const lines = wrapCanvasText(context, text, maxWidth).slice(0, maxLines);
    lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
  }

  function drawCanvasFlower(context, x, y, size, preset) {
    context.save();
    context.translate(x, y);
    context.rotate(preset === "dahlia" ? -0.08 : preset === "wisteria" ? 0.06 : 0);
    context.save();
    context.rotate(preset === "wisteria" ? -0.05 : 0);
    context.globalAlpha = .16;
    context.fillStyle = "#3f6045";
    context.beginPath();
    context.ellipse(15, size * .75, size * .48, size * .09, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    const colors = {
      sakura: ["#ffd4df", "#ef7f9d"],
      peony: ["#fff1a8", "#efb34f"],
      dahlia: ["#ffc2d1", "#db668b"],
      camellia: ["#fff5bc", "#e5a6a0"],
      wisteria: ["#e3c7ef", "#bd86c8"],
      ranunculus: ["#ffeab5", "#eaa39c"],
      tulip: ["#ffd4df", "#df7e9a"],
      hydrangea: ["#fff1a8", "#79b3aa"]
    };
    const [light, dark] = colors[preset] || ["#ffd4df", "#e66a90"];
    const petals = preset === "hydrangea" ? 12 : 8;
    for (let index = 0; index < petals; index += 1) {
      context.save();
      context.rotate((Math.PI * 2 * index) / petals);
      const gradient = context.createRadialGradient(0, -size * 0.28, 2, 0, -size * 0.28, size * 0.5);
      gradient.addColorStop(0, "#fffdf4");
      gradient.addColorStop(0.58, light);
      gradient.addColorStop(1, dark);
      context.fillStyle = gradient;
      context.beginPath();
      context.ellipse(0, -size * 0.28, size * 0.22, size * 0.39, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    context.beginPath();
    context.arc(0, 0, size * 0.17, 0, Math.PI * 2);
    context.fillStyle = "#ffe17a";
    context.fill();
    context.lineWidth = size * 0.035;
    context.strokeStyle = "rgba(255,255,255,.9)";
    context.stroke();
    context.restore();
  }

  async function downloadGrandReveal() {
    if (!grandRevealResult || grandRevealResult.hidden) return;
    grandRevealDownload.disabled = true;
    grandRevealDownload.textContent = "Menyiapkan PNG...";
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1600;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Browser tidak mendukung pembuatan PNG.");

      const zoneColor = grandRevealResult.dataset.color || "pink";
      const palettes = {
        yellow: { top: "#fff1a8", mid: "#fff8e1", bottom: "#e7efb7", accent: "#d7a62f", text: "#6e5a20" },
        green: { top: "#dff2dc", mid: "#f5f9ee", bottom: "#bfe3bf", accent: "#65a86f", text: "#355f41" },
        blue: { top: "#d9edf8", mid: "#f4fafb", bottom: "#bddfed", accent: "#77abd0", text: "#3d6578" },
        pink: { top: "#f7cadb", mid: "#fff1f3", bottom: "#ecdac1", accent: "#dc7192", text: "#7a4e5b" }
      };
      const palette = palettes[zoneColor] || palettes.pink;
      const background = context.createLinearGradient(0, 0, 1200, 1600);
      background.addColorStop(0, palette.top);
      background.addColorStop(.48, palette.mid);
      background.addColorStop(1, palette.bottom);
      context.fillStyle = background;
      context.fillRect(0, 0, canvas.width, canvas.height);

      context.save();
      context.globalAlpha = .28;
      context.fillStyle = "#ffffff";
      for (let index = 0; index < 8; index += 1) {
        const x = 95 + index * 150;
        const y = 110 + (index % 3) * 430;
        context.beginPath();
        context.arc(x, y, 4 + (index % 2) * 3, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();

      context.save();
      context.globalAlpha = .18;
      context.fillStyle = palette.accent;
      context.beginPath();
      context.arc(1030, 260, 260, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(170, 1390, 300, 0, Math.PI * 2);
      context.fill();
      context.restore();

      roundedRect(context, 58, 58, 1084, 1484, 62);
      context.fillStyle = "rgba(255,255,255,.88)";
      context.fill();
      context.strokeStyle = "rgba(255,255,255,.96)";
      context.lineWidth = 10;
      context.stroke();

      context.textAlign = "center";
      context.fillStyle = palette.accent;
      context.font = "800 26px Poppins, Arial";
      context.fillText("BLOOMS  •  GARDEN IDENTITY", 600, 145);

      const participantName = fullName && fullName.textContent.trim()
        ? fullName.textContent.trim() : "Garden Explorer";
      context.fillStyle = palette.text;
      fitCanvasText(context, participantName, 760, 50, 34);
      context.fillText(participantName, 600, 220);

      context.fillStyle = palette.accent;
      context.font = "800 18px Poppins, Arial";
      context.fillText("YOUR BLOOM", 600, 270);

      context.save();
      context.globalAlpha = .95;
      context.fillStyle = "rgba(255,255,255,.82)";
      context.beginPath();
      context.arc(600, 610, 238, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "rgba(255,255,255,.98)";
      context.lineWidth = 14;
      context.stroke();
      context.restore();

      drawCanvasFlower(context, 600, 610, 205, grandRevealResult.dataset.flowerPreset);

      const flowerName = grandRevealFlowerName.textContent || "Nama Bunga";
      context.fillStyle = palette.text;
      fitCanvasText(context, flowerName, 860, 56, 38);
      context.fillText(flowerName, 600, 905);

      context.strokeStyle = palette.accent;
      context.globalAlpha = .38;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(470, 956);
      context.lineTo(730, 956);
      context.stroke();
      context.globalAlpha = 1;

      roundedRect(context, 150, 1000, 900, 390, 44);
      context.fillStyle = "rgba(255,255,255,.82)";
      context.fill();
      context.strokeStyle = "rgba(255,255,255,.96)";
      context.lineWidth = 6;
      context.stroke();

      context.fillStyle = palette.accent;
      context.font = "800 22px Poppins, Arial";
      context.fillText("SELAMAT DATANG DI", 600, 1070);

      const zoneName = grandRevealZoneName.textContent || "Garden Zone";
      context.fillStyle = palette.text;
      fitCanvasText(context, zoneName, 760, 50, 34);
      context.fillText(zoneName, 600, 1145);

      context.fillStyle = "#718174";
      context.font = "700 20px Poppins, Arial";
      const themeElement = grandRevealResult.querySelector(".participant-grand-reveal-theme");
      const theme = themeElement ? themeElement.textContent.trim() : "Tempat tumbuh bersamamu";
      drawWrappedCanvasText(context, theme, 600, 1230, 720, 34, 3);

      context.fillStyle = palette.accent;
      context.beginPath();
      context.arc(600, 1325, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#7d897f";
      context.font = "700 18px Poppins, Arial";
      context.fillText("NEW SEASONS TO BLOOM, NEW STORIES TO TELL", 600, 1378);

      context.fillStyle = "rgba(255,255,255,.82)";
      roundedRect(context, 350, 1458, 500, 42, 21);
      context.fill();
      context.fillStyle = palette.text;
      context.font = "800 18px Poppins, Arial";
      context.fillText("CERITAMU BERBUNGA", 600, 1487);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG gagal dibuat.")), "image/png", 1);
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeName = (grandRevealFlowerName.textContent || "garden-reveal")
        .toLocaleLowerCase("id-ID").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      link.href = url;
      link.download = `BLOOMS-${safeName || "garden-reveal"}-identity.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      grandRevealFeedback.textContent = "Hasil BLOOMS berhasil diunduh dalam format PNG.";
    } catch (error) {
      grandRevealFeedback.textContent = error.message || "Hasil BLOOMS belum dapat diunduh.";
    } finally {
      grandRevealDownload.disabled = false;
      grandRevealDownload.innerHTML = '<span aria-hidden="true">↓</span> Unduh hasil BLOOMS (PNG)';
    }
  }

  grandRevealDownload.addEventListener("click", downloadGrandReveal);

  function renderGrandReveal() {
    grandRevealFeedback.textContent = "";
    grandRevealResult.hidden = true;
    grandRevealButton.hidden = true;
    grandRevealButton.disabled = false;
    grandRevealCard.dataset.state = "waiting";
    grandRevealStatus.textContent = "MENUNGGU WAKTU YANG TEPAT";
    try {
      const status = window.BloonsGrandReveal.getParticipantStatus();
      if (status.state === "revealed") {
        const result = status.result;
        grandRevealFlower.textContent = result.flowerSymbol;
        grandRevealFlower.dataset.flowerPreset = result.flowerPreset || "";
        grandRevealFlowerName.textContent = result.flowerName;
        grandRevealZoneName.textContent = result.zoneName;
        grandRevealResult.dataset.color = result.zoneColor;
        grandRevealResult.dataset.visual = result.zoneVisual;
        grandRevealResult.dataset.flowerPreset = result.flowerPreset || "";
        grandRevealResult.hidden = false;
        grandRevealCard.dataset.state = "revealed";
        grandRevealStatus.textContent = "KEJUTANMU SUDAH TERBUKA";
        grandRevealMessage.textContent = "Identitas tamanmu tersimpan di sini dan akan tetap tersedia saat kamu kembali.";
        return;
      }
      grandRevealMessage.textContent = status.message;
      if (status.state === "ready") {
        grandRevealCard.dataset.state = "ready";
        grandRevealStatus.textContent = "KEJUTANMU SIAP";
        grandRevealButton.hidden = false;
      }
    } catch (error) {
      console.error("Could not load the participant Grand Reveal.", error);
      grandRevealStatus.textContent = "BELUM DAPAT DIMUAT";
      grandRevealMessage.textContent = "Kejutan taman belum dapat dimuat. Hubungi panitia.";
      grandRevealFeedback.textContent = error.message || "Data Grand Reveal tidak dapat dimuat.";
    }
  }

  grandRevealButton.addEventListener("click", () => {
    grandRevealButton.disabled = true;
    grandRevealFeedback.textContent = "";
    try {
      const result = window.BloonsGrandReveal.openParticipantReveal();
      if (!result.success) {
        renderGrandReveal();
        grandRevealFeedback.textContent = result.message;
        return;
      }
      renderGrandReveal();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        grandRevealResult.classList.remove("is-revealing");
        void grandRevealResult.offsetWidth;
        grandRevealResult.classList.add("is-revealing");
      }
    } catch (error) {
      console.error("Could not open the participant Grand Reveal.", error);
      grandRevealFeedback.textContent = error.message || "Kejutan taman tidak dapat dibuka.";
      grandRevealButton.disabled = false;
    }
  });

  logoutButton.addEventListener("click", () => {
    if (!window.confirm("Apakah kamu yakin ingin keluar dari kebun BLOOMS-mu?")) return;
    if (!window.BloonsParticipantAuth.endSession()) {
      feedback.textContent = "Sesi peserta tidak dapat diakhiri. Silakan coba lagi.";
      return;
    }
    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign("participant.html"), 180);
  });

  missionTwoAction.addEventListener("click", (event) => {
    if (missionTwoAction.getAttribute("aria-disabled") === "true" ||
      !missionTwoAction.href) {
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.altKey || missionTwoAction.target === "_blank") return;
    event.preventDefault();
    const destination = missionTwoAction.href;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.location.assign(destination);
      return;
    }
    document.body.classList.add("page-leaving");
    window.setTimeout(() => window.location.assign(destination), 180);
  });

  window.addEventListener("storage", (event) => {
    if (event.key === participantStorageKey || event.key === groupStorageKey ||
      event.key === missionStorageKey || event.key === missionProgressStorageKey ||
      event.key === missionThreeProgressStorageKey ||
      event.key === "bloons.companion-assignments.v1" ||
      event.key === window.BloonsMission02Progress.storageKey ||
      event.key === "bloons.mission-03-progress.v1" ||
      event.key === window.BloonsEventControl.storageKey ||
      event.key === window.BloonsGrandReveal.storageKey) {
      renderDashboard();
    }
  });
  document.addEventListener("bloons:mission-progress-changed", renderDashboard);
  ["bloons:companion-assignments-changed",
    "bloons:mission-02-progress-changed",
    "bloons:mission-03-progress-changed",
    "bloons:event-control-changed",
    "bloons:grand-reveal-changed"].forEach((eventName) => {
    document.addEventListener(eventName, renderDashboard);
  });

  renderDashboard();
})();

})();

// Module: companion-photo-approval.js
"use strict";

(() => {
  const storageKey = "bloons.photo-submissions.v1";
  const dbName = "bloons-photo-demo";
  const participantStorageKey = "bloons.participants.v1";
  const assignmentStorageKey = "bloons.companion-assignments.v1";
  const missionTwoStorageKey = "bloons.mission-02-progress.v1";
  const photoObjectUrls = new Set();
  let memoryRenderId = 0;
  let inboxRenderId = 0;
  let monitoringRenderId = 0;
  let activeReviewRequestId = 0;
  let activeViewerRequestId = 0;

  function revokePhotoUrl(url) {
    if (!url) return;
    URL.revokeObjectURL(url);
    photoObjectUrls.delete(url);
  }

  function releaseImageUrls(container) {
    container.querySelectorAll("img[data-object-url]").forEach((image) => {
      revokePhotoUrl(image.dataset.objectUrl);
      image.dataset.objectUrl = "";
      image.removeAttribute("src");
    });
  }

  function readJson(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    try { return JSON.parse(raw); } catch (error) { throw new Error("Data BLOOMS tidak dapat dibaca."); }
  }

  function readSubmissions() {
    const value = readJson(storageKey, null);
    return value && value.schemaVersion === 1 && Array.isArray(value.submissions)
      ? value.submissions : [];
  }

  function saveSubmissions(submissions) {
    localStorage.setItem(storageKey, JSON.stringify({
      schemaVersion: 1,
      mode: "DEMO_LOCAL",
      submissions
    }));
    document.dispatchEvent(new CustomEvent("bloons:photo-submissions-changed"));
  }

  function openPhotoDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("Browser ini tidak mendukung penyimpanan foto lokal."));
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Penyimpanan foto browser tidak dapat dibuka."));
    });
  }

  async function putPhoto(ref, blob) {
    const db = await openPhotoDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readwrite");
      tx.objectStore("photos").put(blob, ref);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error("Foto tidak dapat disimpan di browser."));
    });
  }

  async function getPhoto(ref) {
    const db = await openPhotoDb();
    let localPhoto;
    try {
      localPhoto = await new Promise((resolve, reject) => {
        const tx = db.transaction("photos", "readonly");
        const request = tx.objectStore("photos").get(ref);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(new Error("Foto tidak dapat dibaca dari browser."));
      });
    } finally {
      db.close();
    }
    if (localPhoto) return localPhoto;

    const client = window.BloonsSupabase && window.BloonsSupabase.client;
    if (!client) throw new Error("Foto tidak ada di perangkat ini dan koneksi Supabase tidak tersedia.");
    const { data, error } = await client.storage.from("blooms-photos").download(ref);
    if (error) throw new Error(`Foto "${ref}" tidak dapat diunduh dari Supabase.`, { cause: error });
    if (!data) throw new Error(`Foto "${ref}" tidak ditemukan di Supabase.`);
    await putPhoto(ref, data);
    return data;
  }

  async function compressImage(file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new Error("Format foto harus JPG, JPEG, PNG, atau WebP.");
    }
    if (file.size > 12 * 1024 * 1024) throw new Error("Ukuran foto maksimal 12 MB.");
    const bitmap = await createImageBitmap(file);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Foto tidak dapat diproses.")), "image/jpeg", 0.84);
    });
  }

  function currentParticipant() {
    return window.BloonsParticipantAuth ? window.BloonsParticipantAuth.getCurrentParticipant() : null;
  }

  function getAssignment(participantId) {
    const data = readJson(assignmentStorageKey, null);
    if (!data || !Array.isArray(data.assignments)) return null;
    return data.assignments.find((entry) =>
      entry.participantId === participantId && entry.status === "assigned") || null;
  }

  function getLatestForParticipant(participantId) {
    return readSubmissions()
      .filter((entry) => entry.participantId === participantId)
      .sort((a, b) => (b.version - a.version))[0] || null;
  }

  function getPhotoStateForParticipant(participantId) {
    const submission = getLatestForParticipant(participantId);
    return submission ? { status: submission.submissionStatus, submission } : null;
  }

  function getPendingForCurrentParticipant() {
    const participant = currentParticipant();
    if (!participant) return [];
    const participantsData = readJson(participantStorageKey, null);
    const participants = participantsData && Array.isArray(participantsData.participants)
      ? participantsData.participants : [];
    const names = new Map(participants.map((entry) => [entry.id, entry.fullName]));
    return readSubmissions()
      .filter((entry) => entry.companionId === participant.id && entry.submissionStatus === "waiting-for-confirmation")
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      .map((entry) => ({ ...entry, senderName: names.get(entry.participantId) || "Peserta" }));
  }

  function pinVerified(participantId) {
    const data = readJson(missionTwoStorageKey, null);
    if (!data || !Array.isArray(data.progress)) return false;
    const record = data.progress.find((entry) => entry.participantId === participantId && entry.missionId === "mission-02");
    return Boolean(record && (record.completionStatus === "completed" || record.completedAt));
  }

  async function submitPhoto(file) {
    const participant = currentParticipant();
    if (!participant) return { success: false, reason: "session", message: "Sesi peserta berakhir." };
    const assignment = getAssignment(participant.id);
    if (!assignment) return { success: false, reason: "assignment", message: "Companion-mu belum ditentukan." };
    const missionData = readJson(missionTwoStorageKey, null);
    const missionRecord = missionData && Array.isArray(missionData.progress)
      ? missionData.progress.find((entry) => entry.participantId === participant.id && entry.missionId === "mission-02")
      : null;
    if (!missionRecord || missionRecord.pinVerified !== true || missionRecord.completedAt ||
      missionRecord.assignmentId !== assignment.id ||
      missionRecord.assignmentUpdatedAt !== assignment.updatedAt) {
      return { success: false, reason: "pin", message: "PIN companion harus diverifikasi sebelum mengunggah foto." };
    }
    const latest = getLatestForParticipant(participant.id);
    if (latest && latest.submissionStatus === "waiting-for-confirmation") {
      return { success: false, reason: "waiting", message: "Foto terbaru masih menunggu konfirmasi companion." };
    }
    let blob;
    try { blob = await compressImage(file); }
    catch (error) { return { success: false, reason: "file", message: error.message }; }
    const now = new Date().toISOString();
    const version = latest ? latest.version + 1 : 1;
    const submissionId = `photo-${participant.id}-${Date.now()}-v${version}`;
    await putPhoto(submissionId, blob);
    const oldHistory = latest && Array.isArray(latest.revisionHistory) ? latest.revisionHistory : [];
    const submission = {
      submissionId,
      participantId: participant.id,
      companionId: assignment.targetParticipantId,
      assignmentId: assignment.id,
      photoStorageReference: `idb://${submissionId}`,
      version,
      submissionStatus: "waiting-for-confirmation",
      submittedAt: now,
      reviewedAt: null,
      reviewerId: null,
      rejectionReason: null,
      revisionHistory: oldHistory
    };
    saveSubmissions([...readSubmissions(), submission]);
    return { success: true, submission };
  }

  function updateMissionTwoConfirmed(participantId) {
    const data = readJson(missionTwoStorageKey, null);
    if (!data || !Array.isArray(data.progress)) return;
    const now = new Date().toISOString();
    data.progress = data.progress.map((entry) => entry.participantId === participantId && entry.missionId === "mission-02"
      ? { ...entry, completionStatus: "completed", completedAt: entry.completedAt || now, updatedAt: now }
      : entry);
    localStorage.setItem(missionTwoStorageKey, JSON.stringify(data));
    document.dispatchEvent(new CustomEvent("bloons:mission-02-progress-changed"));
  }

  function approvePhoto(submissionId) {
    const participant = currentParticipant();
    if (!participant) return { success: false, message: "Sesi peserta berakhir." };
    const submissions = readSubmissions();
    const record = submissions.find((entry) =>
      entry.submissionId === submissionId &&
      entry.companionId === participant.id &&
      entry.submissionStatus === "waiting-for-confirmation");
    if (!record) return { success: false, message: "Permintaan foto tidak ditemukan atau sudah diperiksa." };
    const now = new Date().toISOString();
    const next = submissions.map((entry) => entry.submissionId === submissionId
      ? { ...entry, submissionStatus: "confirmed", reviewedAt: now, reviewerId: participant.id, rejectionReason: null }
      : entry);
    saveSubmissions(next);
    updateMissionTwoConfirmed(record.participantId);
    return { success: true, message: "YEAY! Foto kamu sudah dikonfirmasi companion. Seluruh misi BLOOMS berhasil kamu selesaikan!" };
  }

  function rejectPhoto(submissionId, reason) {
    const participant = currentParticipant();
    const cleanReason = typeof reason === "string" ? reason.trim() : "";
    if (!cleanReason) return { success: false, message: "Tuliskan alasan penolakan." };
    if (!participant) return { success: false, message: "Sesi peserta berakhir." };
    const submissions = readSubmissions();
    const record = submissions.find((entry) =>
      entry.submissionId === submissionId &&
      entry.companionId === participant.id &&
      entry.submissionStatus === "waiting-for-confirmation");
    if (!record) return { success: false, message: "Permintaan foto tidak ditemukan atau sudah diperiksa." };
    const now = new Date().toISOString();
    const next = submissions.map((entry) => entry.submissionId === submissionId
      ? {
          ...entry,
          submissionStatus: "revision-required",
          reviewedAt: now,
          reviewerId: participant.id,
          rejectionReason: cleanReason,
          revisionHistory: [
            ...(Array.isArray(entry.revisionHistory) ? entry.revisionHistory : []),
            { version: entry.version, decision: "rejected", reason: cleanReason, reviewedAt: now, reviewerId: participant.id }
          ].slice(-20)
        }
      : entry);
    saveSubmissions(next);
    return { success: true, message: "Foto ditolak. Peserta akan menerima alasan penolakan dan dapat mengunggah versi baru." };
  }

  async function getPhotoUrl(ref) {
    const blob = await getPhoto(ref.replace("idb://", ""));
    if (!blob) throw new Error("Foto tidak ditemukan di penyimpanan browser.");
    const url = URL.createObjectURL(blob);
    photoObjectUrls.add(url);
    return url;
  }

  function getPhotoDownloadName(name, blob) {
    const safeName = String(name || "kenangan-blooms")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "kenangan-blooms";
    const extension = blob.type === "image/webp" ? "webp" : "jpg";
    return `BLOOMS-${safeName}.${extension}`;
  }

  async function downloadPhoto(ref, name) {
    const blob = await getPhoto(ref.replace("idb://", ""));
    if (!blob) throw new Error("Foto tidak ditemukan di penyimpanan browser.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = getPhotoDownloadName(name, blob);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function openPhotoViewer(entry, title, detail) {
    let dialog = document.querySelector("#photo-viewer-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "photo-viewer-dialog";
      dialog.className = "participant-dialog photo-viewer-dialog";
      dialog.innerHTML = `<form class="participant-dialog-form" method="dialog">
        <div class="participant-dialog-heading">
          <div><p class="dashboard-section-kicker">KENANGAN BLOOMS</p><h2 id="photo-viewer-title"></h2></div>
          <button class="participant-dialog-close" value="cancel" aria-label="Tutup">×</button>
        </div>
        <p id="photo-viewer-detail"></p>
        <p id="photo-viewer-error" role="status" aria-live="polite"></p>
        <img id="photo-viewer-image" alt="Foto kenangan BLOOMS">
        <div class="photo-viewer-actions">
          <button type="button" class="button button-yellow" id="photo-viewer-download">Unduh foto</button>
          <button type="submit" class="participant-secondary-button">Tutup</button>
        </div>
      </form>`;
      document.body.append(dialog);
      dialog.addEventListener("close", () => {
        activeViewerRequestId += 1;
        const image = dialog.querySelector("#photo-viewer-image");
        revokePhotoUrl(image.dataset.objectUrl);
        image.dataset.objectUrl = "";
        image.removeAttribute("src");
      });
    }
    if (dialog.open) dialog.close();
    const requestId = ++activeViewerRequestId;

    const image = dialog.querySelector("#photo-viewer-image");
    const error = dialog.querySelector("#photo-viewer-error");
    const downloadButton = dialog.querySelector("#photo-viewer-download");
    dialog.querySelector("#photo-viewer-title").textContent = title;
    dialog.querySelector("#photo-viewer-detail").textContent = detail;
    error.textContent = "Memuat foto...";
    downloadButton.disabled = true;
    try {
      const url = await getPhotoUrl(entry.photoStorageReference);
      if (requestId !== activeViewerRequestId || dialog.open) revokePhotoUrl(url);
      else {
        image.src = url;
        image.dataset.objectUrl = url;
        error.textContent = "";
        downloadButton.disabled = false;
        downloadButton.onclick = async () => {
          downloadButton.disabled = true;
          error.textContent = "";
          try {
            await downloadPhoto(entry.photoStorageReference, title);
          } catch (downloadError) {
            error.textContent = downloadError.message || "Foto gagal diunduh.";
          } finally {
            downloadButton.disabled = false;
          }
        };
        dialog.showModal();
      }
    } catch (loadError) {
      if (requestId !== activeViewerRequestId) return;
      error.textContent = loadError.message || "Foto gagal dimuat.";
      downloadButton.disabled = true;
      if (!dialog.open) dialog.showModal();
    }
  }

  async function refreshMemory() {
    const list = document.querySelector("#participant-memory-list");
    if (!list) return;
    const renderId = ++memoryRenderId;
    const participant = currentParticipant();
    if (!participant) return;
    const participantsData = readJson(participantStorageKey, null);
    const participants = participantsData && Array.isArray(participantsData.participants)
      ? participantsData.participants : [];
    const names = new Map(participants.map((entry) => [entry.id, entry.fullName]));
    const memories = readSubmissions()
      .filter((entry) => entry.submissionStatus === "confirmed" &&
        (entry.participantId === participant.id || entry.companionId === participant.id))
      .sort((a, b) => Date.parse(b.reviewedAt || b.submittedAt) - Date.parse(a.reviewedAt || a.submittedAt));
    const count = document.querySelector("#participant-memory-count");
    const empty = document.querySelector("#participant-memory-empty");
    count.textContent = `${memories.length} kenangan`;
    empty.hidden = memories.length > 0;
    releaseImageUrls(list);
    list.replaceChildren();

    for (const entry of memories) {
      const card = document.createElement("article");
      card.className = "participant-memory-card";
      const image = document.createElement("img");
      image.alt = `Foto kenangan ${names.get(entry.participantId) || "peserta"}`;
      try {
        const url = await getPhotoUrl(entry.photoStorageReference);
        if (renderId !== memoryRenderId) {
          revokePhotoUrl(url);
          return;
        }
        image.src = url;
        image.dataset.objectUrl = image.src;
      } catch (error) {
        if (renderId !== memoryRenderId) return;
        image.alt = error.message || "Foto kenangan tidak dapat dimuat.";
      }
      const copy = document.createElement("div");
      copy.className = "participant-memory-copy";
      const status = document.createElement("span");
      status.textContent = "TERKONFIRMASI";
      const heading = document.createElement("h3");
      heading.textContent = entry.participantId === participant.id
        ? "Momen bersama companion"
        : `Kenangan bersama ${names.get(entry.participantId) || "teman"}`;
      const date = document.createElement("p");
      date.textContent = `Dikonfirmasi ${new Date(entry.reviewedAt || entry.submittedAt).toLocaleString("id-ID")}`;
      const actions = document.createElement("div");
      actions.className = "participant-memory-actions";
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "participant-memory-open";
      viewButton.textContent = "Lihat foto";
      viewButton.addEventListener("click", () => openPhotoViewer(
        entry, heading.textContent, date.textContent
      ));
      const downloadButton = document.createElement("button");
      downloadButton.type = "button";
      downloadButton.className = "participant-memory-open";
      downloadButton.textContent = "Unduh foto";
      downloadButton.addEventListener("click", async () => {
        try {
          await downloadPhoto(entry.photoStorageReference, heading.textContent);
        } catch (error) {
          alert(error.message || "Foto gagal diunduh.");
        }
      });
      actions.append(viewButton, downloadButton);
      copy.append(status, heading, date, actions);
      card.append(image, copy);
      list.append(card);
    }
  }

  window.BloonsPhotoApproval = Object.freeze({
    storageKey,
    submitPhoto,
    getPhotoStateForParticipant,
    getPendingForCurrentParticipant,
    approvePhoto,
    rejectPhoto,
    getPhotoUrl,
    getSubmissions: readSubmissions
  });

  async function refreshCapturePanel() {
    const panel = document.querySelector("#capture-moment-panel");
    if (!panel) return;
    const participant = currentParticipant();
    if (!participant) return;
    const missionData = readJson(missionTwoStorageKey, null);
    const missionRecord = missionData && Array.isArray(missionData.progress)
      ? missionData.progress.find((entry) => entry.participantId === participant.id && entry.missionId === "mission-02")
      : null;
    const assignment = getAssignment(participant.id);
    if (!missionRecord || missionRecord.pinVerified !== true || !assignment ||
      missionRecord.assignmentId !== assignment.id ||
      missionRecord.assignmentUpdatedAt !== assignment.updatedAt) {
      panel.hidden = true;
      return;
    }
    const state = getPhotoStateForParticipant(participant.id);
    const statusBox = document.querySelector("#capture-photo-status");
    const submitButton = document.querySelector("#capture-photo-submit");
    if (!state) {
      panel.hidden = false;
      submitButton.hidden = false;
      statusBox.hidden = true;
      return;
    }
    panel.hidden = false;
    submitButton.hidden = ["waiting-for-confirmation", "confirmed"].includes(state.status);
    statusBox.hidden = false;
    const labels = {
      "waiting-for-confirmation": "Foto berhasil diunggah! Sekarang, tunggu companion-mu memeriksa dan mengonfirmasi foto tersebut.",
      "revision-required": `Perlu revisi. Alasan companion: ${state.submission.rejectionReason || "Tidak ada alasan."}`,
      "confirmed": "YEAY! Foto kamu sudah dikonfirmasi companion. Seluruh misi BLOOMS berhasil kamu selesaikan!"
    };
    statusBox.textContent = labels[state.status] || "";
  }

  const photoInput = document.querySelector("#capture-photo-input");
  if (photoInput) {
    let selectedFile = null;
    let previewUrl = "";
    const preview = document.querySelector("#capture-photo-preview");
    const previewImage = document.querySelector("#capture-photo-image");
    const feedback = document.querySelector("#capture-photo-feedback");
    const submitButton = document.querySelector("#capture-photo-submit");
    const progress = document.querySelector("#capture-photo-progress");

    function clearSelection() {
      selectedFile = null;
      photoInput.value = "";
      preview.hidden = true;
      submitButton.hidden = true;
      feedback.textContent = "";
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = "";
      previewImage.removeAttribute("src");
    }

    document.querySelector("#capture-photo-upload")?.addEventListener("click", () => photoInput.click());
    document.querySelector("#capture-photo-change")?.addEventListener("click", () => photoInput.click());
    document.querySelector("#capture-photo-remove")?.addEventListener("click", clearSelection);
    photoInput.addEventListener("change", () => {
      const file = photoInput.files && photoInput.files[0];
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        clearSelection();
        feedback.textContent = "Format foto harus JPG, JPEG, PNG, atau WebP.";
        return;
      }
      if (file.size > 12 * 1024 * 1024) {
        clearSelection();
        feedback.textContent = "Ukuran foto maksimal 12 MB.";
        return;
      }
      selectedFile = file;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      previewImage.src = previewUrl;
      preview.hidden = false;
      submitButton.hidden = false;
      feedback.textContent = "Preview siap. Periksa foto sebelum dikirim.";
    });
    submitButton.addEventListener("click", async () => {
      if (!selectedFile) return;
      submitButton.disabled = true;
      progress.hidden = false;
      progress.value = 20;
      feedback.textContent = "Mengompresi dan mengunggah foto DEMO lokal...";
      try {
        progress.value = 65;
        const result = await submitPhoto(selectedFile);
        progress.value = 100;
        if (!result.success) {
          feedback.textContent = result.message;
          return;
        }
        clearSelection();
        feedback.textContent = "Foto berhasil diunggah! Sekarang, tunggu companion-mu memeriksa dan mengonfirmasi foto tersebut.";
        await refreshCapturePanel();
      } catch (error) {
        feedback.textContent = error.message || "Foto gagal diunggah.";
      } finally {
        submitButton.disabled = false;
        window.setTimeout(() => { progress.hidden = true; progress.value = 0; }, 500);
      }
    });
  }

  async function refreshInbox() {
    const list = document.querySelector("#participant-approval-list");
    if (!list) return;
    const renderId = ++inboxRenderId;
    const pending = getPendingForCurrentParticipant();
    const count = document.querySelector("#participant-approval-count");
    const empty = document.querySelector("#participant-approval-empty");
    count.textContent = `${pending.length} foto menunggu konfirmasi`;
    empty.hidden = pending.length > 0;
    releaseImageUrls(list);
    list.replaceChildren();
    for (const entry of pending) {
      const card = document.createElement("article");
      card.className = "participant-approval-card";
      const img = document.createElement("img");
      img.alt = `Foto yang dikirim ${entry.senderName}`;
      try {
        const url = await getPhotoUrl(entry.photoStorageReference);
        if (renderId !== inboxRenderId) {
          revokePhotoUrl(url);
          return;
        }
        img.src = url;
        img.dataset.objectUrl = img.src;
      } catch (error) {
        if (renderId !== inboxRenderId) return;
        img.alt = error.message || "Foto tidak dapat dimuat.";
      }
      const copy = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = entry.senderName;
      const meta = document.createElement("p");
      meta.textContent = `Dikirim ${new Date(entry.submittedAt).toLocaleString("id-ID")} · Versi ${entry.version}`;
      copy.append(title, meta);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "participant-secondary-button";
      button.textContent = "VIEW PHOTO";
      button.addEventListener("click", () => openReview(entry));
      card.append(img, copy, button);
      list.append(card);
    }
  }

  function openReview(entry) {
    const requestId = ++activeReviewRequestId;
    let dialog = document.querySelector("#photo-review-dialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "photo-review-dialog";
      dialog.className = "participant-dialog photo-review-dialog";
      dialog.innerHTML = `<form class="participant-dialog-form" method="dialog">
        <div class="participant-dialog-heading"><div><p class="dashboard-section-kicker">APPROVAL INBOX</p><h2>Periksa foto companion</h2></div><button class="participant-dialog-close" value="cancel" aria-label="Tutup">×</button></div>
        <img id="photo-review-image" alt="Foto pengiriman companion">
        <p id="photo-review-meta"></p>
        <p id="photo-review-error" role="status" aria-live="polite"></p>
        <button type="button" class="participant-secondary-button" id="photo-review-download">UNDUH FOTO</button>
        <label class="photo-rejection-field" id="photo-rejection-field" hidden><span>Alasan penolakan</span><textarea id="photo-rejection-reason" maxlength="300" placeholder="Foto belum memperlihatkan kedua orang / foto kurang jelas / ..."></textarea></label>
        <div class="photo-review-actions"><button type="button" class="participant-secondary-button" id="photo-reject-button">REJECT PHOTO</button><button type="button" class="button button-yellow" id="photo-approve-button">APPROVE PHOTO</button></div>
      </form>`;
      document.body.append(dialog);
      dialog.addEventListener("close", () => {
        activeReviewRequestId += 1;
        const reviewImage = dialog.querySelector("#photo-review-image");
        revokePhotoUrl(reviewImage.dataset.objectUrl);
        reviewImage.dataset.objectUrl = "";
        reviewImage.removeAttribute("src");
      });
    }
    const image = dialog.querySelector("#photo-review-image");
    const downloadButton = dialog.querySelector("#photo-review-download");
    const photoError = dialog.querySelector("#photo-review-error");
    revokePhotoUrl(image.dataset.objectUrl);
    image.dataset.objectUrl = "";
    photoError.textContent = "Memuat foto...";
    downloadButton.disabled = true;
    getPhotoUrl(entry.photoStorageReference).then((url) => {
      if (!dialog.open || requestId !== activeReviewRequestId) {
        revokePhotoUrl(url);
        return;
      }
      image.src = url;
      image.dataset.objectUrl = url;
      photoError.textContent = "";
      downloadButton.disabled = false;
    }).catch((error) => {
      if (!dialog.open || requestId !== activeReviewRequestId) return;
      image.alt = error.message || "Foto tidak dapat dimuat.";
      photoError.textContent = error.message || "Foto tidak dapat dimuat.";
    });
    downloadButton.onclick = async () => {
      downloadButton.disabled = true;
      try {
        await downloadPhoto(entry.photoStorageReference, entry.senderName);
      } catch (error) {
        photoError.textContent = error.message || "Foto gagal diunduh.";
      } finally {
        downloadButton.disabled = false;
      }
    };
    dialog.querySelector("#photo-review-meta").textContent =
      `${entry.senderName} · Dikirim ${new Date(entry.submittedAt).toLocaleString("id-ID")} · Versi ${entry.version}`;
    const reasonField = dialog.querySelector("#photo-rejection-field");
    const reasonInput = dialog.querySelector("#photo-rejection-reason");
    reasonField.hidden = true;
    reasonInput.value = "";
    dialog.querySelector("#photo-approve-button").onclick = () => {
      if (!window.confirm("Setujui foto ini sebagai companion yang ditentukan?")) return;
      const result = approvePhoto(entry.submissionId);
      dialog.close();
      refreshInbox();
      refreshCapturePanel();
      if (!result.success) alert(result.message);
    };
    dialog.querySelector("#photo-reject-button").onclick = () => {
      reasonField.hidden = false;
      reasonInput.focus();
      if (reasonInput.value.trim()) {
        const result = rejectPhoto(entry.submissionId, reasonInput.value);
        dialog.close();
        refreshInbox();
        refreshCapturePanel();
        if (!result.success) alert(result.message);
      }
    };
    dialog.showModal();
  }

  async function refreshPhotoMonitoring() {
    const list = document.querySelector("#photo-monitoring-list");
    if (!list) return;
    const renderId = ++monitoringRenderId;
    if (!window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) return;
    const filter = document.querySelector("#photo-monitoring-filter")?.value || "all";
    const participantsData = readJson(participantStorageKey, null);
    const participants = participantsData && Array.isArray(participantsData.participants)
      ? participantsData.participants : [];
    const names = new Map(participants.map((entry) => [entry.id, entry.fullName]));
    const records = readSubmissions().filter((entry) => filter === "all" || entry.submissionStatus === filter)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    releaseImageUrls(list);
    list.replaceChildren();
    document.querySelector("#photo-monitoring-empty").hidden = records.length > 0;
    for (const entry of records) {
      const card = document.createElement("article");
      card.className = "participant-approval-card";
      const img = document.createElement("img");
      try {
        const url = await getPhotoUrl(entry.photoStorageReference);
        if (renderId !== monitoringRenderId) {
          revokePhotoUrl(url);
          return;
        }
        img.src = url;
        img.dataset.objectUrl = img.src;
      } catch (error) {
        if (renderId !== monitoringRenderId) return;
        img.alt = error.message || "Foto tidak dapat dimuat.";
      }
      const copy = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = `${names.get(entry.participantId) || "Peserta"} → ${names.get(entry.companionId) || "Companion"}`;
      const meta = document.createElement("p");
      meta.textContent = `Versi ${entry.version} · ${entry.submissionStatus} · Dikirim ${new Date(entry.submittedAt).toLocaleString("id-ID")}${entry.rejectionReason ? ` · Alasan: ${entry.rejectionReason}` : ""}`;
      copy.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "photo-monitoring-actions";
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "participant-secondary-button";
      viewButton.textContent = "LIHAT FOTO";
      const displayName = names.get(entry.participantId) || "Peserta";
      const detail = `Versi ${entry.version} · ${entry.submissionStatus} · Dikirim ${new Date(entry.submittedAt).toLocaleString("id-ID")}`;
      viewButton.addEventListener("click", () => openPhotoViewer(entry, displayName, detail));
      const downloadButton = document.createElement("button");
      downloadButton.type = "button";
      downloadButton.className = "participant-secondary-button";
      downloadButton.textContent = "UNDUH FOTO";
      downloadButton.addEventListener("click", async () => {
        try {
          await downloadPhoto(entry.photoStorageReference, displayName);
        } catch (error) {
          alert(error.message || "Foto gagal diunduh.");
        }
      });
      actions.append(viewButton, downloadButton);
      card.append(img, copy, actions);
      list.append(card);
    }
  }

  const photoFilter = document.querySelector("#photo-monitoring-filter");
  if (photoFilter) {
    photoFilter.addEventListener("change", refreshPhotoMonitoring);
    refreshPhotoMonitoring();
  }
  document.addEventListener("bloons:photo-submissions-changed", () => {
    refreshPhotoMonitoring();
    refreshInbox();
    refreshCapturePanel();
    refreshMemory();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) {
      refreshPhotoMonitoring();
      refreshInbox();
      refreshCapturePanel();
      refreshMemory();
    }
    if (event.key === missionTwoStorageKey) refreshCapturePanel();
  });
  document.querySelectorAll('[data-dashboard-view="photo-monitoring"]').forEach((button) => {
    button.addEventListener("click", () => {
      window.setTimeout(() => {
        const panel = document.querySelector("#photo-monitoring-view");
        if (!panel) return;
        document.querySelectorAll("#dashboard-main > section").forEach((section) => { section.hidden = true; });
        panel.hidden = false;
        document.querySelector("#dashboard-current-title").textContent = "Pemantauan Foto";
        refreshPhotoMonitoring();
      }, 0);
    });
  });

  if (document.querySelector("#participant-approval-list")) {
    refreshInbox();
  }
  if (document.querySelector("#participant-memory-list")) refreshMemory();
  if (document.querySelector("#capture-moment-panel")) refreshCapturePanel();
  document.addEventListener("bloons:mission-02-progress-changed", refreshCapturePanel);
})();

// Module: smooth-crystal-bloom.js
"use strict";

(() => {
  const blooms = Array.from(document.querySelectorAll(".crystal-bloom"));
  if (!blooms.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const scene = document.querySelector(".garden-scene");
  let pointerX = 0;
  let pointerY = 0;

  if (scene) {
    scene.addEventListener("pointermove", (event) => {
      const rect = scene.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    });
    scene.addEventListener("pointerleave", () => {
      pointerX = 0;
      pointerY = 0;
    });
  }

  const smoothstep = (value) => value * value * (3 - 2 * value);

  function animate(time) {
    blooms.forEach((bloom, bloomIndex) => {
      const phase = bloomIndex * 1.72;
      const bloomScale = bloomIndex === 1 ? 0.82 : bloomIndex === 2 ? 1.02 : 1.08;
      const bloomCycle = (Math.sin(time * 0.00042 + phase) + 1) * 0.5;
      const bloomEase = smoothstep(bloomCycle);
      const swayX = pointerX * (2.2 + bloomIndex * 0.35);
      const swayY = pointerY * -1.4;
      const rotateZ = -1.8 + bloomEase * 4.6;
      const rotateY = -5 + bloomEase * 11 + swayX;
      bloom.style.transform =
        `translateZ(${44 + bloomEase * 16}px) rotateZ(${rotateZ}deg) ` +
        `rotateX(${swayY}deg) rotateY(${rotateY}deg) scale(${bloomScale})`;

      const stem = bloom.querySelector(".crystal-stem");
      if (stem) {
        const stemGrow = smoothstep((Math.sin(time * 0.00036 + phase) + 1) * 0.5);
        stem.style.transform =
          `scaleY(${0.82 + stemGrow * 0.18}) rotateZ(${-2 + bloomEase * 1.5}deg) ` +
          `rotateY(${-8 + swayX * 0.7}deg) translateZ(8px)`;
      }

      const leaves = bloom.querySelectorAll(".crystal-stem i");
      leaves.forEach((leaf, leafIndex) => {
        const leafWave = (Math.sin(time * 0.0011 + phase + leafIndex * 1.7) + 1) * 0.5;
        if (leafIndex === 0) {
          leaf.style.transform =
            `rotateZ(${14 + leafWave * 13}deg) rotateY(${25 + leafWave * 14}deg) ` +
            `translateZ(${10 + leafWave * 8}px) scale(${0.91 + leafWave * 0.09})`;
        } else {
          leaf.style.transform =
            `rotateZ(${-13 - leafWave * 12}deg) rotateY(${-24 - leafWave * 14}deg) ` +
            `translateZ(${10 + leafWave * 8}px) scale(${0.91 + leafWave * 0.09})`;
        }
      });

      const head = bloom.querySelector(".crystal-head");
      if (head) {
        const headEase = smoothstep((Math.sin(time * 0.00048 + phase + 0.8) + 1) * 0.5);
        head.style.transform =
          `translateX(-50%) translateZ(${50 + headEase * 18}px) ` +
          `rotateX(${3 - headEase * 7 + swayY * 0.8}deg) ` +
          `rotateY(${-5 + headEase * 13 + swayX}deg)`;
      }

      const petals = bloom.querySelectorAll(".crystal-head span");
      petals.forEach((petal, petalIndex) => {
        const angle = petal.style.getPropertyValue("--petal-angle");
        const depth = petal.style.getPropertyValue("--petal-depth");
        const stagger = petalIndex * 0.055;
        const rawOpen = (Math.sin(time * 0.00072 + phase - 1.25 + stagger) + 1) * 0.5;
        const petalCycle = smoothstep(rawOpen);
        const openX = 68 - petalCycle * 54;
        const petalScale = 0.82 + petalCycle * 0.18;
        const y = -5 - petalCycle * 8;
        petal.style.transform =
          `translateZ(${depth}) rotateZ(${angle}) rotateX(${openX}deg) ` +
          `translateY(${y}px) scale(${petalScale})`;
      });

      const core = bloom.querySelector(".crystal-head b");
      if (core) {
        const corePulse = 0.94 + (Math.sin(time * 0.0018 + phase) + 1) * 0.03;
        core.style.transform =
          `translate(-50%, -50%) translateZ(38px) rotateX(-8deg) scale(${corePulse})`;
        core.style.filter = `brightness(${1 + (corePulse - 0.94) * 0.5})`;
      }
    });

    window.requestAnimationFrame(animate);
  }

  window.requestAnimationFrame(animate);
})();
});

