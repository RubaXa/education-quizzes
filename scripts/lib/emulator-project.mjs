/** @see ../../docs/decisions/scoped-sync-modes-2026-12-22.md */
// A test cannot accidentally use a live project or an arbitrary emulator host.
export function localEmulatorProject(env=process.env) {
  if(!env.FIRESTORE_EMULATOR_HOST)return null
  if(!/^(?:127\.0\.0\.1|localhost):\d+$/.test(env.FIRESTORE_EMULATOR_HOST)||!/^demo-[a-z0-9-]+$/.test(env.GCLOUD_PROJECT??''))throw Error('local-demo-emulator-required')
  return env.GCLOUD_PROJECT
}
