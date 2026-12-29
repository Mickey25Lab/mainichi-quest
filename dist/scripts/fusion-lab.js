// MQ-80: rules for the fusion lab crystal. One light a day, seven days in a row.
// This file only calculates; saving and drawing live in app.js and fusion-lab-scene.js.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MQFusionLab = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const REQUIRED_LEVEL = 10;
  const FULL = 7;

  const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  function previousDate(date) {
    const day = new Date(`${date}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - 1);
    return day.toISOString().slice(0, 10);
  }
  // Saves from before this feature have no value, and read as "not invited yet".
  function normalize(value) {
    const invited = value?.invited === true;
    const lights = invited && Number.isInteger(value.lights) ? Math.max(0, Math.min(FULL, value.lights)) : 0;
    const lastLightDate = lights > 0 && isDate(value.lastLightDate) ? value.lastLightDate : null;
    return { invited, lights: lastLightDate ? lights : 0, lastLightDate };
  }
  function canInvite(value, level) {
    return !normalize(value).invited && Number(level) >= REQUIRED_LEVEL;
  }
  function invite() {
    return { invited: true, lights: 0, lastLightDate: null };
  }
  // What the child sees today. A finished crystal never fades.
  function view(value, today) {
    const state = normalize(value);
    const kept = state.lights === FULL || state.lights === 0 || state.lastLightDate >= previousDate(today);
    return { invited: state.invited, lights: kept ? state.lights : 0, lost: !kept };
  }
  // The day's quest bonus was received: returns the next save and the change to show, or null.
  function light(value, today) {
    const state = normalize(value);
    if (!state.invited || !isDate(today) || state.lights === FULL) return null;
    if (state.lastLightDate && state.lastLightDate >= today) return null;
    const from = view(state, today).lights;
    return { from, to: from + 1, state: { invited: true, lights: from + 1, lastLightDate: today } };
  }
  // The professor has told the child about the lost lights; do not repeat it next time.
  function acknowledgeLoss(value, today) {
    return view(value, today).lost ? invite() : normalize(value);
  }
  function qaScenario(key, today) {
    if (key === "fusion-lab-invite") return normalize(null);
    if (key === "fusion-lab-lost") return { invited: true, lights: 4, lastLightDate: previousDate(previousDate(today)) };
    const lights = Number(/^fusion-lab-([0-7])$/.exec(key)?.[1] ?? NaN);
    if (Number.isNaN(lights)) throw new Error("unknown fusion lab QA scenario");
    return { invited: true, lights, lastLightDate: lights ? previousDate(today) : null };
  }
  return { REQUIRED_LEVEL, FULL, normalize, canInvite, invite, view, light, acknowledgeLoss, qaScenario };
});
