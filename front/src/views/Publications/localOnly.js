// Browser-only boundary for Citation.js's optional server-side URL clients.
export const Headers = globalThis.Headers

export default function refuseRemoteImport() {
  throw new Error('Only local bibliography files are accepted')
}
