// Transcripts stay on this device. Only the signed-in owner can fetch their key.
const encode = (bytes) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function practiceFetch(url, options) {
  const response = await fetch(url, options);
  if (response.status === 401) window.dispatchEvent(new Event("session-ended"));
  return response;
}

export async function practiceStore(id, signal) {
  const response = await practiceFetch("/api/practice-key", { signal });
  if (!response.ok) throw Error("Sign in to open practice.");
  const session = await response.json();
  if (session.userId !== id)
    throw Error("Your account changed. Reload practice.");
  const key = await crypto.subtle.importKey(
    "raw",
    decode(session.key),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const name = "cadence-practice:" + id;
  let history = [];
  const raw = localStorage.getItem(name);
  if (raw) {
    const [iv, encrypted] = raw.split(".");
    const data = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(iv) },
      key,
      decode(encrypted),
    );
    history = JSON.parse(new TextDecoder().decode(data));
  }
  let pending = Promise.resolve();
  return {
    history,
    name,
    write(items) {
      pending = pending
        .catch(() => {})
        .then(async () => {
          if (!items.length) {
            localStorage.removeItem(name);
            return;
          }
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const encrypted = await crypto.subtle.encrypt(
            { name: "AES-GCM", iv },
            key,
            new TextEncoder().encode(JSON.stringify(items)),
          );
          localStorage.setItem(
            name,
            encode(iv) + "." + encode(new Uint8Array(encrypted)),
          );
        });
      return pending;
    },
  };
}
