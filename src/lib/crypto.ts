const storagePrefix = "axon_vault_key_";

function encodeBase64(bytes: ArrayBuffer): string {
  let binary = "";
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.byteLength; i++) binary += String.fromCharCode(view[i]);
  return btoa(binary);
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function getOrCreateUserCryptoKey(userId: string): Promise<CryptoKey> {
  if (typeof window === "undefined") throw new Error("Vault encryption requires a browser.");
  const storageKey = `${storagePrefix}${userId}`;
  const stored = window.localStorage.getItem(storageKey);

  if (stored) {
    return window.crypto.subtle.importKey("jwk", JSON.parse(stored), { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
  }

  const legacyStorageKey = Object.keys(window.localStorage)
    .find((key) => key !== storageKey && key.endsWith(`_vault_key_${userId}`));
  const legacyStored = legacyStorageKey ? window.localStorage.getItem(legacyStorageKey) : null;
  if (legacyStorageKey && legacyStored) {
    const migratedKey = await window.crypto.subtle.importKey(
      "jwk",
      JSON.parse(legacyStored),
      { name: "AES-GCM" },
      true,
      ["encrypt", "decrypt"],
    );
    window.localStorage.setItem(storageKey, legacyStored);
    window.localStorage.removeItem(legacyStorageKey);
    return migratedKey;
  }

  const key = await window.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const jwk = await window.crypto.subtle.exportKey("jwk", key);
  window.localStorage.setItem(storageKey, JSON.stringify(jwk));
  return key;
}

export async function encryptJsonPayload(data: unknown, userId: string) {
  const key = await getOrCreateUserCryptoKey(userId);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const encrypted = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  return { ciphertext: encodeBase64(encrypted), iv: encodeBase64(iv.buffer) };
}

export async function decryptJsonPayload<T>(encrypted: { ciphertext: string; iv: string }, userId: string): Promise<T> {
  const key = await getOrCreateUserCryptoKey(userId);
  const iv = decodeBase64(encrypted.iv);
  const ciphertext = decodeBase64(encrypted.ciphertext);
  const decrypted = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

export async function encryptBinaryBlob(blob: Blob, userId: string): Promise<Blob> {
  const key = await getOrCreateUserCryptoKey(userId);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const plaintext = await blob.arrayBuffer();
  const encrypted = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  const output = new Uint8Array(iv.byteLength + encrypted.byteLength);
  output.set(iv, 0);
  output.set(new Uint8Array(encrypted), iv.byteLength);
  return new Blob([output], { type: "application/octet-stream" });
}

export async function decryptBinaryBlob(encryptedBlob: Blob, mimeType: string, userId: string): Promise<Blob> {
  const key = await getOrCreateUserCryptoKey(userId);
  const bytes = new Uint8Array(await encryptedBlob.arrayBuffer());
  if (bytes.byteLength < 13) throw new Error("Encrypted audio is incomplete.");
  const iv = bytes.slice(0, 12);
  const ciphertext = bytes.slice(12);
  const decrypted = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return new Blob([decrypted], { type: mimeType });
}
