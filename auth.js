// Module: participant-auth.js
"use strict";

(() => {
  const participantStorageKey = "bloons.participants.v1";
  const groupStorageKey = "bloons.groups.v1";
  const sessionKey = "bloons.participant.session.v1";
  const maskedPinKey = "bloons.participant.masked-pin.v1";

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
        typeof participant.id !== "string" || typeof participant.fullName !== "string" ||
        typeof participant.division !== "string" ||
        !["active", "inactive"].includes(participant.status) ||
        !participant.id.trim() || !participant.fullName.trim() || !participant.division.trim()) {
        throw new Error(`Participant record ${index + 1} is invalid.`);
      }
      if (ids.has(participant.id)) throw new Error("Participant storage contains duplicate IDs.");
      ids.add(participant.id);
      return {
        id: participant.id,
        fullName: participant.fullName.trim(),
        placeOfBirth: typeof participant.placeOfBirth === "string" ? participant.placeOfBirth.trim() : "",
        dateOfBirth: typeof participant.dateOfBirth === "string" ? participant.dateOfBirth : "",
        pin: typeof participant.pin === "string" ? participant.pin.trim() : "",
        hasPin: participant.hasPin === true,
        division: participant.division.trim(),
        status: participant.status
      };
    });
  }

  function protectGroupName(groupName, participants) {
    const terms = new Set();
    participants.forEach((participant) => {
      const division = participant.division.trim();
      terms.add(division);
      const initials = division.split(/[\s&\/.-]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0))
        .join("");
      if (initials.length >= 2) terms.add(initials);
    });

    const safeGroupName = [...terms].sort((first, second) => second.length - first.length)
      .reduce((name, term) => {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const expression = new RegExp(`(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`, "gi");
        return name.replace(expression, "$1kelompok lain");
      }, groupName)
      .replace(/\b(?:divisions?|divisi(?:-divisi)?)\b/gi, "latar belakang");
    return safeGroupName === groupName ? groupName : "Kelompok awal";
  }

  function authenticate(pin) {
    if (typeof pin !== "string" || !pin.trim()) {
      return { success: false, reason: "invalid-credentials" };
    }

    try {
      const normalizedPin = pin.trim().toLocaleUpperCase("en-US");
      const participant = readParticipants().find((entry) =>
        entry.pin.toLocaleUpperCase("en-US") === normalizedPin
      );
      if (!participant) return { success: false, reason: "pin-not-found" };
      if (participant.status !== "active") return { success: false, reason: "participant-inactive" };

      sessionStorage.setItem(sessionKey, participant.id);
      sessionStorage.setItem(maskedPinKey, "•".repeat(Math.min(participant.pin.length, 12)));
      return { success: true, participantId: participant.id, reason: "" };
    } catch (error) {
      console.error("Could not authenticate participant with PIN.", error);
      return {
        success: false,
        reason: error instanceof DOMException ? "session-storage-unavailable" : "participant-data-unavailable"
      };
    }
  }

  function getCurrentParticipant() {
    let participantId;
    try {
      participantId = sessionStorage.getItem(sessionKey);
      if (!participantId) return null;

      const participant = readParticipants().find((entry) => entry.id === participantId);
      if (!participant || participant.status !== "active") {
        endSession();
        return null;
      }
      return {
        id: participant.id,
        fullName: participant.fullName,
        placeOfBirth: participant.placeOfBirth,
        dateOfBirth: participant.dateOfBirth,
        maskedPin: sessionStorage.getItem(maskedPinKey) || "Disimpan aman"
      };
    } catch (error) {
      console.error("Could not load the signed-in participant.", error);
      endSession();
      return null;
    }
  }

  function getGroupForParticipant(participantId) {
    try {
      const savedValue = localStorage.getItem(groupStorageKey);
      if (savedValue === null) return { available: true, name: "", color: "", members: [] };

      const parsed = JSON.parse(savedValue);
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.groups)) {
        throw new Error("Group storage uses an unsupported format.");
      }

      const matchingGroups = parsed.groups.filter((group, index) => {
        if (!group || typeof group !== "object" || typeof group.id !== "string" ||
          typeof group.name !== "string" || typeof group.color !== "string" ||
          !Array.isArray(group.memberIds) ||
          group.memberIds.some((memberId) => typeof memberId !== "string")) {
          throw new Error(`Group record ${index + 1} is invalid.`);
        }
        return group.memberIds.includes(participantId);
      });
      if (matchingGroups.length > 1) {
        throw new Error("Participant is assigned to more than one group.");
      }
      const group = matchingGroups[0];
      if (!group) return { available: true, name: "", color: "", members: [] };
      const allowedColors = ["pink", "yellow", "green", "blue", "purple", "orange"];
      if (!allowedColors.includes(group.color)) throw new Error(`Group "${group.name}" has an invalid color.`);

      const participants = readParticipants();
      const participantMap = new Map(participants.map((participant) => [
        participant.id,
        { id: participant.id, fullName: participant.fullName }
      ]));
      const members = group.memberIds
        .map((memberId) => participantMap.get(memberId))
        .filter(Boolean);
      return {
        available: true,
        name: protectGroupName(group.name.trim(), participants),
        color: group.color,
        members
      };
    } catch (error) {
      console.error("Could not load the participant's group information.", error);
      return { available: false, name: "", color: "", members: [] };
    }
  }

  function verifyCompanionPin(pin, targetParticipantId) {
    if (typeof pin !== "string" ||
      typeof targetParticipantId !== "string") {
      return { valid: false, reason: "wrong-target" };
    }
    const normalizedPin = pin.trim().toLocaleUpperCase("en-US");
    const participant = readParticipants().find((entry) => entry.id === targetParticipantId);
    return participant && participant.status === "active" && participant.pin &&
      participant.pin.toLocaleUpperCase("en-US") === normalizedPin
      ? { valid: true, reason: "" }
      : { valid: false, reason: "wrong-target" };
  }

  function endSession() {
    try {
      sessionStorage.removeItem(sessionKey);
      sessionStorage.removeItem(maskedPinKey);
      return true;
    } catch (error) {
      console.error("Could not clear the participant session.", error);
      return false;
    }
  }

  function isAuthenticated() {
    try {
      return Boolean(sessionStorage.getItem(sessionKey));
    } catch (error) {
      console.error("Could not read the participant session.", error);
      return false;
    }
  }

  function requireAuthentication() {
    if (isAuthenticated()) return true;
    void endSession();
    window.location.replace("participant.html");
    return false;
  }

  window.BloonsParticipantAuth = Object.freeze({
    authenticate,
    isAuthenticated,
    verifyCompanionPin,
    getCurrentParticipant,
    getGroupForParticipant,
    endSession,
    requireAuthentication
  });
})();

// Module: admin-auth.js
"use strict";

(() => {
  const sessionKey = "bloons.admin.supabase.session.v1";

  async function endUnverifiedSession(settings) {
    try {
      const { error } = await settings.client.auth.signOut();
      if (error) console.error("Could not end the unverified Supabase session.", error);
    } catch (error) {
      console.error("Could not end the unverified Supabase session.", error);
    }
  }

  async function authenticate(email, password) {
    const settings = window.BloonsSupabase;
    if (!settings || !settings.client) {
      return { authenticated: false, reason: "supabase-unavailable" };
    }
    if (typeof email !== "string" || typeof password !== "string" ||
      !email.trim() || !password) {
      return { authenticated: false, reason: "invalid-credentials" };
    }

    let signedIn = false;
    try {
      const { data, error } = await settings.client.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (error) {
        console.error("Could not sign in Garden Keeper with Supabase.", error);
        return {
          authenticated: false,
          reason: error.status === 400 || error.status === 401
            ? "invalid-credentials"
            : "supabase-unavailable"
        };
      }
      if (!data || !data.user) {
        throw new Error("Supabase sign-in did not return a user.");
      }
      signedIn = true;

      const { data: adminRecord, error: adminError } = await settings.client
        .from("admin_users")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (adminError) {
        console.error("Could not verify Garden Keeper authorization.", adminError);
        await endUnverifiedSession(settings);
        return { authenticated: false, reason: "supabase-unavailable" };
      }
      if (!adminRecord) {
        await endUnverifiedSession(settings);
        return { authenticated: false, reason: "not-admin" };
      }

      sessionStorage.setItem(sessionKey, "authenticated");
      return { authenticated: true, reason: "" };
    } catch (error) {
      console.error("Could not complete the Garden Keeper sign-in.", error);
      if (signedIn) {
        await endUnverifiedSession(settings);
      }
      return {
        authenticated: false,
        reason: error instanceof DOMException ? "session-storage-unavailable" : "supabase-unavailable"
      };
    }
  }

  function isAuthenticated() {
    try {
      return sessionStorage.getItem(sessionKey) === "authenticated";
    } catch (error) {
      console.error("Could not read the Garden Keeper session.", error);
      return false;
    }
  }

  async function endSession() {
    try {
      const settings = window.BloonsSupabase;
      if (!settings || !settings.client) {
        throw new Error("Supabase client is unavailable.");
      }
      const { error } = await settings.client.auth.signOut();
      if (error) throw error;
      sessionStorage.removeItem(sessionKey);
      return true;
    } catch (error) {
      console.error("Could not end the Garden Keeper Supabase session.", error);
      return false;
    }
  }

  function requireAuthentication() {
    if (isAuthenticated()) return true;
    window.location.replace("admin.html");
    return false;
  }

  window.BloonsAdminAuth = Object.freeze({
    authenticate,
    isAuthenticated,
    endSession,
    requireAuthentication
  });
})();

