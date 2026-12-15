/**
 * Forge entry points. Each export is referenced by a `function` module in
 * manifest.yml. Keep this file thin: logic lives in src/app and src/core.
 */
export { handler as resolver } from './forge/resolvers';
export { onInstalled, onIssueEvent, nightly } from './forge/triggers';
export { why, checkWork, checkDiff, listFences, getFence, weather, recordDecision } from './forge/actions';
