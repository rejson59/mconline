/** Pinned official metadata contract, shared by CLI and server; no I/O. */
export const PIN = Object.freeze({
  version: "26.4",
  manifestSHA1: "939140a66838424aa7b3e2e2457bdfba2577f29c",
  manifestURL:
    "https://piston-meta.mojang.com/v1/packages/939140a66838424aa7b3e2e2457bdfba2577f29c/26.4.json",
  clientSHA1: "4c2bf9e253762186ec9d85a4583ace96caa2a82e",
  clientBytes: 42626456,
  storageURL: "https://hzbqzfimtroixnldzjeq.supabase.co/storage/v1/status",
});
export function validateManifest(manifest, pin = PIN) {
  if (manifest.id !== pin.version || manifest.type !== "release")
    throw new Error("Unexpected reference version");
  const client = manifest.downloads?.client;
  if (
    client?.sha1 !== pin.clientSHA1 ||
    client?.size !== pin.clientBytes ||
    client?.url !==
      `https://piston-data.mojang.com/v1/objects/${pin.clientSHA1}/client.jar`
  )
    throw new Error("Unexpected client download");
  const index = manifest.assetIndex;
  if (
    !index ||
    !/^[a-f0-9]{40}$/.test(index.sha1) ||
    !Number.isSafeInteger(index.size) ||
    index.size < 1 ||
    index.size > 2 * 1024 * 1024 ||
    index.url !==
      `https://piston-meta.mojang.com/v1/packages/${index.sha1}/${index.id}.json`
  )
    throw new Error("Unexpected asset index");
  return { client, index };
}
