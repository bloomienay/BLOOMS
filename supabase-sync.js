"use strict";

(() => {
  const tableName = "blooms_app_state";
  const photoBucket = "blooms-photos";
  const snapshotKey = "blooms.supabase.sync.snapshot.v1";
  const storagePrefix = "bloons.";
  const localStorage = window.localStorage;
  const originalGetItem = Storage.prototype.getItem;
  const originalSetItem = Storage.prototype.setItem;
  const originalRemoveItem = Storage.prototype.removeItem;
  const remoteRows = new Map();
  const pendingWrites = new Map();
  const conflictedKeys = new Set();
  let baseline = {};
  let authorized = false;
  let hydrating = false;
  let draining = false;
  let drainTimer = 0;
  let conflictCount = 0;

  function setStatus(state, message) {
    window.BloonsSupabaseSyncStatus = { state, message };
    const indicator = document.querySelector("#supabase-sync-status");
    if (!indicator) return;
    indicator.dataset.state = state;
    indicator.textContent = message;
  }

  function isBloomStorageKey(key) {
    return typeof key === "string" && key.indexOf(storagePrefix) === 0;
  }

  function getLocalEntries() {
    const entries = new Map();
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (isBloomStorageKey(key)) {
        entries.set(key, originalGetItem.call(localStorage, key));
      }
    }
    return entries;
  }

  function readSnapshot() {
    const raw = originalGetItem.call(localStorage, snapshotKey);
    if (raw === null) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Supabase sync metadata has an invalid format.");
    }
    return parsed;
  }

  function writeSnapshot() {
    originalSetItem.call(localStorage, snapshotKey, JSON.stringify(baseline));
  }

  async function hashValue(value) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("Secure browser hashing is unavailable. Open BLOOMS using HTTPS or localhost.");
    }
    const text = value === null ? "__BLOOMS_DELETED__" : value;
    const digest = await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text)
    );
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  function getRemoteValue(row) {
    return row.is_deleted ? null : row.storage_value;
  }

  function setLocalValue(key, value) {
    hydrating = true;
    try {
      if (value === null) originalRemoveItem.call(localStorage, key);
      else originalSetItem.call(localStorage, key, value);
    } finally {
      hydrating = false;
    }
  }

  async function writeRemote(key, value, isDeleted, expectedUpdatedAt) {
    const client = window.BloonsSupabase && window.BloonsSupabase.client;
    if (!client) throw new Error("Supabase client is not available.");

    const { data, error } = await client.rpc("sync_blooms_app_state", {
      p_storage_key: key,
      p_storage_value: value === null ? "" : value,
      p_is_deleted: isDeleted,
      p_expected_updated_at: expectedUpdatedAt
    });
    if (error) throw error;
    if (typeof data !== "string") {
      throw new Error(`Supabase did not return a version for "${key}".`);
    }

    const row = {
      storage_key: key,
      storage_value: value === null ? "" : value,
      is_deleted: isDeleted,
      updated_at: data
    };
    remoteRows.set(key, row);
    baseline[key] = {
      hash: await hashValue(isDeleted ? null : value),
      updatedAt: data
    };
    writeSnapshot();
    return row;
  }

  async function saveLocalChange(key, value, isDeleted) {
    const remote = remoteRows.get(key);
    return writeRemote(key, value, isDeleted, remote ? remote.updated_at : null);
  }

  async function reconcileRemoteState() {
    const client = window.BloonsSupabase.client;
    const { data, error } = await client
      .from(tableName)
      .select("storage_key,storage_value,is_deleted,updated_at");
    if (error) throw error;

    remoteRows.clear();
    (data || []).forEach((row) => remoteRows.set(row.storage_key, row));
    const localEntries = getLocalEntries();

    if (!remoteRows.size) {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      const confirmed = window.confirm(
        `Supabase belum memiliki data BLOOMS. Unggah ${localEntries.size} data dari perangkat ini? ` +
        "Pilih OK hanya jika ini perangkat yang menyimpan data admin paling lengkap."
      );
      if (!confirmed) {
        authorized = false;
        setStatus("warning", "Supabase masih kosong. Data lokal aman dan belum diubah.");
        return false;
      }
      for (const [key, value] of localEntries) {
        await saveLocalChange(key, value, false);
      }
      writeSnapshot();
      return true;
    }

    const keys = new Set([...remoteRows.keys(), ...localEntries.keys()]);
    conflictCount = 0;

    for (const key of keys) {
      const remote = remoteRows.get(key);
      const localValue = localEntries.has(key) ? localEntries.get(key) : null;

      if (!remote) {
        if (localValue !== null) await saveLocalChange(key, localValue, false);
        continue;
      }

      const remoteValue = getRemoteValue(remote);
      const localHash = await hashValue(localValue);
      const remoteHash = await hashValue(remoteValue);
      const previous = baseline[key];

      if (localHash === remoteHash) {
        baseline[key] = { hash: remoteHash, updatedAt: remote.updated_at };
        continue;
      }

      if (!previous) {
        if (localValue === null) {
          setLocalValue(key, remoteValue);
          baseline[key] = { hash: remoteHash, updatedAt: remote.updated_at };
        } else {
          conflictCount += 1;
          conflictedKeys.add(key);
        }
        continue;
      }

      const localChanged = localHash !== previous.hash;
      const remoteChanged = remoteHash !== previous.hash;
      if (localChanged && !remoteChanged) {
        await saveLocalChange(key, localValue, localValue === null);
      } else if (!localChanged && remoteChanged) {
        setLocalValue(key, remoteValue);
        baseline[key] = { hash: remoteHash, updatedAt: remote.updated_at };
      } else {
        conflictCount += 1;
        conflictedKeys.add(key);
      }
    }

    writeSnapshot();
    return true;
  }

  function openPhotoDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("This browser does not support local photo storage."));
        return;
      }
      const request = indexedDB.open("bloons-photo-demo", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("photos")) {
          request.result.createObjectStore("photos");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Could not open local photo storage."));
    });
  }

  async function readLocalPhoto(photoId) {
    const database = await openPhotoDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction("photos", "readonly");
        const request = transaction.objectStore("photos").get(photoId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(new Error(`Could not read local photo "${photoId}".`));
      });
    } finally {
      database.close();
    }
  }

  async function migratePhotoFiles() {
    const raw = originalGetItem.call(localStorage, "bloons.photo-submissions.v1");
    if (!raw) return { uploaded: 0, missing: 0 };

    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.submissions)) {
      throw new Error("Photo submission data has an invalid format.");
    }

    const client = window.BloonsSupabase.client;
    let uploaded = 0;
    let missing = 0;
    const seen = new Set();
    for (const submission of parsed.submissions) {
      const reference = submission && submission.photoStorageReference;
      if (typeof reference !== "string" || reference.indexOf("idb://") !== 0) continue;
      const photoId = reference.slice("idb://".length);
      if (!/^[\w-]{1,160}$/.test(photoId) || seen.has(photoId)) continue;
      seen.add(photoId);

      const blob = await readLocalPhoto(photoId);
      if (!blob) {
        const { error } = await client.storage.from(photoBucket).download(photoId);
        if (error) {
          if (String(error.statusCode) === "404") {
            missing += 1;
            continue;
          }
          throw error;
        }
        continue;
      }

      const { error } = await client.storage.from(photoBucket).upload(photoId, blob, {
        contentType: blob.type || "image/jpeg",
        upsert: false
      });
      if (error && String(error.statusCode) !== "409") throw error;
      if (!error) uploaded += 1;
    }
    return { uploaded, missing };
  }

  async function drainWrites() {
    if (draining || !authorized) return;
    draining = true;
    try {
      while (pendingWrites.size) {
        const first = pendingWrites.entries().next().value;
        const key = first[0];
        const change = first[1];
        if (conflictedKeys.has(key)) {
          pendingWrites.delete(key);
          setStatus("conflict", `Konflik sinkronisasi pada ${conflictCount} data. Data lokal tidak ditimpa.`);
          return;
        }
        try {
          await saveLocalChange(key, change.value, change.isDeleted);
          if (pendingWrites.get(key) === change) pendingWrites.delete(key);
        } catch (error) {
          if (error && error.code === "40001") {
            pendingWrites.delete(key);
            conflictCount += 1;
            conflictedKeys.add(key);
            setStatus("conflict", `Konflik sinkronisasi pada ${conflictCount} data. Data lokal tidak ditimpa.`);
          } else {
            console.error(`Could not sync BLOOMS data "${key}" to Supabase.`, error);
            setStatus("error", "Sinkronisasi gagal. Data lokal tetap tersimpan; coba lagi saat online.");
          }
          return;
        }
      }
      setStatus("synced", "Supabase: tersinkron");
    } finally {
      draining = false;
    }
  }

  function queueWrite(key, value, isDeleted) {
    if (hydrating || !authorized || !isBloomStorageKey(key)) return;
    pendingWrites.set(key, { value, isDeleted });
    window.clearTimeout(drainTimer);
    drainTimer = window.setTimeout(() => {
      drainWrites().catch((error) => {
        console.error("Could not flush BLOOMS data to Supabase.", error);
        setStatus("error", "Sinkronisasi gagal. Data lokal tetap tersimpan.");
      });
    }, 250);
  }

  function installStorageSync() {
    Storage.prototype.setItem = function (key, value) {
      const result = originalSetItem.call(this, key, value);
      if (this === localStorage) queueWrite(String(key), String(value), false);
      return result;
    };
    Storage.prototype.removeItem = function (key) {
      const result = originalRemoveItem.call(this, key);
      if (this === localStorage) queueWrite(String(key), null, true);
      return result;
    };
    window.addEventListener("storage", (event) => {
      if (!isBloomStorageKey(event.key)) return;
      queueWrite(event.key, event.newValue, event.newValue === null);
    });
    window.addEventListener("online", () => {
      drainWrites().catch((error) => {
        console.error("Could not retry BLOOMS data synchronization.", error);
        setStatus("error", "Sinkronisasi gagal. Data lokal tetap tersimpan.");
      });
    });
  }

  async function initialize() {
    setStatus("syncing", "Supabase: memeriksa sesi admin...");
    const settings = window.BloonsSupabase;
    if (!settings || !settings.client ||
      !window.BloonsAdminAuth || !window.BloonsAdminAuth.isAuthenticated()) {
      setStatus("error", "Supabase belum tersambung untuk akun admin ini.");
      return { connected: false };
    }

    const { data: sessionData, error: sessionError } = await settings.client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) {
      throw new Error("Supabase Auth session is missing. Sign in again.");
    }
    const { data: adminRecord, error: adminError } = await settings.client
      .from("admin_users")
      .select("user_id")
      .eq("user_id", sessionData.session.user.id)
      .maybeSingle();
    if (adminError) throw adminError;
    if (!adminRecord) throw new Error("This account is not listed in admin_users.");

    authorized = true;
    setStatus("syncing", "Supabase: menyinkronkan data...");
    baseline = readSnapshot();
    const reconciled = await reconcileRemoteState();
    if (!reconciled) {
      return { connected: true, synced: false, needsSourceDevice: true };
    }
    installStorageSync();

    let photoResult = { uploaded: 0, missing: 0 };
    try {
      photoResult = await migratePhotoFiles();
    } catch (error) {
      console.error("Could not sync BLOOMS photo files.", error);
      setStatus("error", "Data teks tersinkron, tetapi ada foto yang gagal disinkronkan.");
      return { connected: true, photosSynced: false };
    }

    if (conflictCount) {
      setStatus("conflict", `Konflik sinkronisasi pada ${conflictCount} data. Data lokal tidak ditimpa.`);
    } else if (photoResult.missing) {
      setStatus("warning", `Data teks tersinkron. ${photoResult.missing} foto belum ditemukan di perangkat ini.`);
    } else {
      setStatus("synced", "Supabase: tersinkron");
    }
    return { connected: true, photosUploaded: photoResult.uploaded };
  }

  window.BloonsSupabaseSyncReady = initialize().catch((error) => {
    console.error("Could not initialize BLOOMS Supabase synchronization.", error);
    setStatus("error", "Supabase gagal disinkronkan. Data lokal tetap dipertahankan.");
    return { connected: false, error };
  });
})();
