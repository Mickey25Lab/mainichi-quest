// MQ-80: rules for the fusion lab crystal. Five quest days in a row: one colour a day,
// and the fifth day lights the three that are left, so "lights" goes 0, 1, 2, 3, 4, 7.
// A finished crystal is used up by one fusion.
// This file only calculates; saving and drawing live in app.js and fusion-lab-scene.js.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MQFusionLab = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const REQUIRED_LEVEL = 10;
  const FULL = 7;
  const DAYS = 5;

  const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const isNumber = (value) => typeof value === "string" && /^\d{2}$/.test(value);
  function previousDate(date) {
    const day = new Date(`${date}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - 1);
    return day.toISOString().slice(0, 10);
  }
  // Five or more quest days make a full crystal (saves from the seven-day rule may hold 5 or 6).
  const filled = (lights) => lights >= DAYS ? FULL : Math.max(0, lights);
  // Saves from before this feature have no value, and read as "not invited yet".
  // Anything else in the save stays as it is: the record of finished fusions, and what later versions add.
  function normalize(value) {
    const others = value && typeof value === "object" ? value : {};
    const invited = value?.invited === true;
    const lights = invited && Number.isInteger(value.lights) ? filled(value.lights) : 0;
    const lastLightDate = lights > 0 && isDate(value.lastLightDate) ? value.lastLightDate : null;
    return { ...others, invited, lights: lastLightDate ? lights : 0, lastLightDate };
  }
  function canInvite(value, level) {
    return !normalize(value).invited && Number(level) >= REQUIRED_LEVEL;
  }
  function invite(value) {
    return { ...normalize(value), invited: true, lights: 0, lastLightDate: null };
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
    const to = filled(from + 1);
    return { from, to, state: { ...state, lights: to, lastLightDate: today } };
  }
  // The professor has told the child about the lost lights; do not repeat it next time.
  function acknowledgeLoss(value, today) {
    return view(value, today).lost ? invite(value) : normalize(value);
  }
  // Every finished fusion: which two (numbers of the vehicle master, as in the file names) and on what day.
  function fusions(value) {
    const list = normalize(value).fusions;
    return (Array.isArray(list) ? list : []).filter((item) => isNumber(item?.main) && isNumber(item?.sub) && isDate(item?.date));
  }
  // The child has seen the new robot: it goes on record and the crystal turns clear, in one save. Null if there is no finished crystal to use.
  function fuse(value, { main, sub }, today) {
    const state = normalize(value);
    if (state.lights !== FULL || !isNumber(main) || !isNumber(sub) || main === sub || !isDate(today)) return null;
    const list = Array.isArray(state.fusions) ? state.fusions : [];
    return { ...state, lights: 0, lastLightDate: null, fusions: [...list, { main, sub, date: today }] };
  }
  function qaScenario(key, today) {
    if (key === "fusion-lab-invite") return normalize(null);
    if (key === "fusion-lab-lost") return { invited: true, lights: 4, lastLightDate: previousDate(previousDate(today)) };
    const lights = Number(/^fusion-lab-([0-47])$/.exec(key)?.[1] ?? NaN);
    if (Number.isNaN(lights)) throw new Error("unknown fusion lab QA scenario");
    return { invited: true, lights, lastLightDate: lights ? previousDate(today) : null };
  }
  return { REQUIRED_LEVEL, FULL, DAYS, normalize, canInvite, invite, view, light, acknowledgeLoss, fusions, fuse, qaScenario };
});
