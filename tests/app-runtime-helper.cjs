// MQ-155: run real pieces of dist/app.js without a browser, so tests can check
// what the code DOES instead of how its source text is written.
//
// app.js is one big function. This helper cuts its body into top-level
// statements, lets a test pick some of them by the name they declare, and runs
// them in a vm with a small stand-in page (made from the real index.html) and
// with the collaborators the test supplies.
//
//   const app = runApp({ take:["parentModeDefinitions", "modeLaunchers"], globals:{ startGameFromGesture:spy } });
//   app.get("modeLaunchers").game({ id:"normal" });
//
// A test names the functions it calls. It does not depend on line shapes,
// spacing, argument names or the order of statements inside app.js.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dist = path.resolve(__dirname, "../dist");
const appSource = fs.readFileSync(path.join(dist, "app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const vehicleMaster = require(path.join(dist, "scripts/vehicle-master.js"));
const storageKeys = require(path.join(dist, "scripts/storage-keys.js"));

// ---------------------------------------------------------------------------
// Cutting app.js into top-level statements
// ---------------------------------------------------------------------------

const regexAfterWord = new Set(["return", "typeof", "case", "in", "of", "void", "delete", "throw", "new", "else", "do", "instanceof", "yield", "await"]);

// Walks JavaScript source and reports every bracket and semicolon that is real
// code (not inside a string, template, comment or regular expression).
function scan(source, from, to, onToken) {
  let index = from;
  let lastKind = "start"; // "value" (a division may follow) or "operator" (a regex may follow)
  const templateDepths = [];
  let depth = 0;
  const skipString = (quote) => {
    index += 1;
    while (index < to && source[index] !== quote) index += source[index] === "\\" ? 2 : 1;
    index += 1;
  };
  const skipTemplateText = () => {
    // index is just after a backtick or after the } that closed ${...}
    while (index < to) {
      if (source[index] === "\\") { index += 2; continue; }
      if (source[index] === "`") { index += 1; return false; }
      if (source[index] === "$" && source[index + 1] === "{") { index += 2; return true; }
      index += 1;
    }
    return false;
  };
  while (index < to) {
    const char = source[index];
    if (char === "/" && source[index + 1] === "/") { const end = source.indexOf("\n", index); index = end < 0 ? to : end; continue; }
    if (char === "/" && source[index + 1] === "*") { const end = source.indexOf("*/", index + 2); index = end < 0 ? to : end + 2; continue; }
    if (/\s/.test(char)) { index += 1; continue; }
    if (char === '"' || char === "'") { skipString(char); lastKind = "value"; continue; }
    if (char === "`") {
      index += 1;
      if (skipTemplateText()) { templateDepths.push(depth); depth += 1; lastKind = "operator"; } else lastKind = "value";
      continue;
    }
    if (char === "/" && lastKind !== "value") {
      index += 1;
      let inClass = false;
      while (index < to && (inClass || source[index] !== "/")) {
        if (source[index] === "\\") index += 1;
        else if (source[index] === "[") inClass = true;
        else if (source[index] === "]") inClass = false;
        index += 1;
      }
      index += 1;
      while (index < to && /[a-z]/i.test(source[index])) index += 1;
      lastKind = "value";
      continue;
    }
    if (/[A-Za-z0-9_$]/.test(char)) {
      const start = index;
      while (index < to && /[A-Za-z0-9_$]/.test(source[index])) index += 1;
      const word = source.slice(start, index);
      lastKind = regexAfterWord.has(word) ? "operator" : "value";
      onToken({ type:"word", word, start, end:index, depth });
      continue;
    }
    if (char === "(" || char === "[" || char === "{") { onToken({ type:"open", char, start:index, depth }); depth += 1; index += 1; lastKind = "operator"; continue; }
    if (char === ")" || char === "]" || char === "}") {
      depth -= 1;
      if (char === "}" && templateDepths.length && templateDepths[templateDepths.length - 1] === depth) {
        templateDepths.pop();
        index += 1;
        if (skipTemplateText()) { templateDepths.push(depth); depth += 1; lastKind = "operator"; } else lastKind = "value";
        continue;
      }
      onToken({ type:"close", char, start:index, depth });
      index += 1;
      lastKind = char === "}" ? "operator" : "value";
      continue;
    }
    onToken({ type:"punctuation", char, start:index, depth });
    index += 1;
    lastKind = "operator";
  }
}

const continuesAfterBrace = new Set(["else", "catch", "finally"]);

function splitStatements(source, from, to) {
  const tokens = [];
  scan(source, from, to, (token) => tokens.push(token));
  const statements = [];
  let start = from;
  const push = (end) => {
    const text = source.slice(start, end);
    if (text.trim()) statements.push({ start, end, text });
    start = end;
  };
  tokens.forEach((token, position) => {
    if (token.depth !== 0) return;
    if (token.type === "punctuation" && token.char === ";") { push(token.start + 1); return; }
    if (token.type !== "close" || token.char !== "}") return;
    const next = tokens[position + 1];
    if (!next) { push(token.start + 1); return; }
    if (next.type === "word" && continuesAfterBrace.has(next.word)) return;
    if (next.type === "punctuation" || next.type === "close" || (next.type === "open" && next.char !== "{" && !/\n/.test(source.slice(token.start, next.start)))) return;
    if (next.type === "open" && next.char !== "{") return;
    push(token.start + 1);
  });
  push(to);
  return statements;
}

function declaredNames(text) {
  const code = text.replace(/^(?:\s|\/\/[^\n]*\n|\/\*[^]*?\*\/)*/, "");
  const fn = /^(?:async\s+)?function\s*\*?\s*([A-Za-z0-9_$]+)/.exec(code);
  if (fn) return { kind:"function", names:[fn[1]] };
  const variable = /^(const|let|var)\s+/.exec(code);
  if (!variable) return { kind:"statement", names:[] };
  const names = [];
  let expectName = true;
  scan(code, variable[0].length, code.length, (token) => {
    if (token.depth === 0 && token.type === "punctuation" && token.char === ",") { expectName = true; return; }
    if (!expectName) return;
    if (token.type === "word") { if (token.depth === 0) { names.push(token.word); expectName = false; } else names.push(token.word); return; }
    if (token.type === "punctuation" && token.char === "=" && token.depth === 0) expectName = false;
    if (token.type === "close" && token.depth === 0) expectName = false;
  });
  return { kind:variable[1], names };
}

let cachedStatements = null;
// Every top-level statement of app.js, in order: { text, names, kind, index }.
function appStatements() {
  if (cachedStatements) return cachedStatements;
  const open = appSource.indexOf("{");
  const close = appSource.lastIndexOf("}");
  assert.ok(open >= 0 && close > open, "app.js must be one function body");
  cachedStatements = splitStatements(appSource, open + 1, close).map((statement, index) => ({ ...statement, ...declaredNames(statement.text), index }));
  return cachedStatements;
}

function statementDeclaring(name) {
  const found = appStatements().filter((statement) => statement.names.includes(name));
  assert.equal(found.length, 1, `app.js must declare "${name}" exactly once at its top level (found ${found.length})`);
  return found[0];
}

// Runs `run` while the statement that declares `name` reads edit(its text) instead, for every helper built on this file.
// For "what if app.js said this instead" questions, such as one more row in a table (tests/mode-select-helper.cjs, withModes).
async function withEditedStatement(name, edit, run) {
  const statement = statementDeclaring(name), original = statement.text;
  statement.text = edit(original);
  assert.notEqual(statement.text, original, `${name}: the edit changed nothing`);
  try { return await run(); } finally { statement.text = original; }
}

// Top-level statements that are not declarations (event wiring and other work
// done while the app starts) and that use every one of the given names.
function startupStatementsUsing(...names) {
  const uses = (text, name) => new RegExp(`(^|[^A-Za-z0-9_$.]|\\.\\.\\.)${name.replace(/[$]/g, "\\$")}(?![A-Za-z0-9_$])`).test(text.replace(/\/\/[^\n]*/g, ""));
  return appStatements().filter((statement) => statement.kind === "statement" && names.every((name) => uses(statement.text, name)));
}

// Every top-level name of app.js that the code of the given names uses, and the
// names those use in turn, without going past the names in `stop`. With this a
// test names only where it starts and where it wants the real code to end; what
// lies between may be renamed, split or merged freely.
// `statements` (e.g. from startupStatementsUsing) are starting points as well.
function namesReachedFrom(entries, stop = [], statements = []) {
  const byName = new Map();
  appStatements().forEach((statement) => statement.names.forEach((name) => byName.set(name, statement)));
  const stopAt = new Set(stop);
  const reached = new Set();
  const todo = entries.map((name) => statementDeclaring(name) && name);
  const follow = (text) => {
    // `...name` uses the name; `object.name` does not. Comments and the insides of plain strings are not code. (Quotes around ${…} are part of a template.)
    const code = text.replace(/\/\/[^\n]*/g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, (quoted) => quoted.includes("${") ? quoted : '""');
    for (const match of code.matchAll(/(?:^|[^A-Za-z0-9_$.]|\.\.\.)([A-Za-z_$][A-Za-z0-9_$]*)/g)) if (byName.has(match[1]) && !reached.has(match[1])) todo.push(match[1]);
  };
  statements.forEach((statement) => follow(statement.text));
  while (todo.length) {
    const name = todo.pop();
    if (reached.has(name) || stopAt.has(name)) continue;
    reached.add(name);
    follow(byName.get(name).text);
  }
  return [...reached];
}

// ---------------------------------------------------------------------------
// A stand-in for anything the test does not care about
// ---------------------------------------------------------------------------

// Can be called, read and written in any way without failing. Calls are
// recorded so a test can still ask whether something was used.
function makeDummy(name, calls) {
  const target = function dummy() {};
  const proxy = new Proxy(target, {
    get(_, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return function* empty() {};
      if (key === "length" || key === "size") return 0;
      if (key === "then" || key === "catch" || key === "finally") return () => proxy;
      if (key === "toString" || key === "valueOf") return () => "";
      if (key === "toJSON") return () => null;
      if (typeof key === "symbol") return undefined;
      return makeDummy(`${name}.${key}`, calls);
    },
    set() { return true; },
    has() { return true; },
    apply(_, __, args) { calls.push([name, ...args]); return makeDummy(`${name}()`, calls); },
    construct() { return makeDummy(`new ${name}`, calls); }
  });
  return proxy;
}

// ---------------------------------------------------------------------------
// A small stand-in page
// ---------------------------------------------------------------------------

const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const rawTextTags = new Set(["script", "style"]);
const decode = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function createPage({ html = indexHtml, calls = [] } = {}) {
  const lookups = [];
  const created = [];
  const documentListeners = new Map();
  const makeText = (value) => ({ nodeType:3, value, parent:null });

  function makeElement(tagName) {
    const node = {
      nodeType:1, tagName:tagName.toUpperCase(), localName:tagName.toLowerCase(), attributes:new Map(), childNodes:[], parent:null, listeners:new Map(), properties:{}
    };
    const classNames = () => (node.attributes.get("class") || "").split(/\s+/).filter(Boolean);
    const setClasses = (names) => node.attributes.set("class", [...new Set(names)].join(" "));
    const descendants = () => { const out = []; const visit = (parent) => parent.childNodes.forEach((child) => { if (child.nodeType === 1) { out.push(child); visit(child); } }); visit(node); return out; };
    const adopt = (items) => items.map((item) => {
      const child = item && item.__node ? item.__node : makeText(String(item));
      if (child.parent) child.parent.childNodes = child.parent.childNodes.filter((entry) => entry !== child);
      child.parent = node;
      return child;
    });
    const api = {
      get id() { return node.attributes.get("id") || ""; }, set id(value) { node.attributes.set("id", String(value)); },
      get className() { return node.attributes.get("class") || ""; }, set className(value) { node.attributes.set("class", String(value)); },
      get hidden() { return node.attributes.has("hidden"); }, set hidden(value) { if (value) node.attributes.set("hidden", ""); else node.attributes.delete("hidden"); },
      get disabled() { return node.attributes.has("disabled"); }, set disabled(value) { if (value) node.attributes.set("disabled", ""); else node.attributes.delete("disabled"); },
      get tagName() { return node.tagName; },
      get parentElement() { return node.parent ? node.parent.element : null; },
      get children() { return node.childNodes.filter((child) => child.nodeType === 1).map((child) => child.element); },
      get firstElementChild() { return api.children[0] || null; },
      get lastElementChild() { return api.children[api.children.length - 1] || null; },
      get textContent() { const read = (item) => item.nodeType === 3 ? item.value : item.childNodes.map(read).join(""); return read(node); },
      set textContent(value) { node.childNodes.forEach((child) => { child.parent = null; }); node.childNodes = []; if (String(value)) adopt([String(value)]).forEach((child) => node.childNodes.push(child)); },
      get innerHTML() { return node.childNodes.map(serialize).join(""); },
      set innerHTML(value) { node.childNodes.forEach((child) => { child.parent = null; }); node.childNodes = []; parseInto(node, String(value)); },
      classList:{
        add:(...names) => setClasses([...classNames(), ...names]),
        remove:(...names) => setClasses(classNames().filter((name) => !names.includes(name))),
        contains:(name) => classNames().includes(name),
        toggle:(name, force) => { const on = force === undefined ? !classNames().includes(name) : Boolean(force); setClasses(on ? [...classNames(), name] : classNames().filter((entry) => entry !== name)); return on; }
      },
      dataset:new Proxy({}, {
        get:(_, key) => typeof key === "string" ? node.attributes.get("data-" + key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())) : undefined,
        set:(_, key, value) => { node.attributes.set("data-" + key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()), String(value)); return true; },
        has:(_, key) => node.attributes.has("data-" + String(key).replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()))
      }),
      getAttribute:(name) => node.attributes.has(name) ? node.attributes.get(name) : null,
      setAttribute:(name, value) => { node.attributes.set(name, String(value)); },
      removeAttribute:(name) => { node.attributes.delete(name); },
      hasAttribute:(name) => node.attributes.has(name),
      append:(...items) => { adopt(items).forEach((child) => node.childNodes.push(child)); },
      appendChild:(item) => { adopt([item]).forEach((child) => node.childNodes.push(child)); return item; },
      replaceChildren:(...items) => { node.childNodes.forEach((child) => { child.parent = null; }); node.childNodes = []; adopt(items).forEach((child) => node.childNodes.push(child)); },
      remove:() => { if (node.parent) node.parent.childNodes = node.parent.childNodes.filter((entry) => entry !== node); node.parent = null; },
      querySelectorAll:(selector) => select(descendants(), selector, node),
      querySelector:(selector) => select(descendants(), selector, node)[0] || null,
      matches:(selector) => select([node], selector, null).length === 1,
      addEventListener:(type, listener) => { if (!node.listeners.has(type)) node.listeners.set(type, []); node.listeners.get(type).push(listener); },
      removeEventListener:(type, listener) => { node.listeners.set(type, (node.listeners.get(type) || []).filter((entry) => entry !== listener)); },
      closest:(selector) => { for (let item = node; item && item.localName !== "#root"; item = item.parent) if (select([item], selector, null).length) return item.element; return null; },
      get isConnected() { let item = node; while (item.parent) item = item.parent; return item.localName === "#root"; },
      insertBefore:(item, before) => { const [child] = adopt([item]); const at = before ? node.childNodes.indexOf(before.__node) : -1; node.childNodes.splice(at < 0 ? node.childNodes.length : at, 0, child); return item; },
      // A copy has the same tags, attributes, texts and inline style, but none of the listeners, as in a browser.
      cloneNode:(deep = false) => {
        const copyOf = (item) => {
          if (item.nodeType === 3) return makeText(item.value);
          const copy = makeElement(item.localName);
          item.attributes.forEach((value, name) => copy.attributes.set(name, value));
          Object.assign(copy.element.style, item.element.style);
          if (deep) item.childNodes.forEach((child) => { const inner = copyOf(child); inner.parent = copy; copy.childNodes.push(inner); });
          return copy;
        };
        return copyOf(node).element;
      },
      // What a tap does: every "click" listener gets an event object.
      click:() => { const event = { type:"click", target:node.element, currentTarget:node.element, isTrusted:true, preventDefault() {}, stopPropagation() {} }; (node.listeners.get("click") || []).forEach((listener) => listener.call(node.element, event)); return event; },
      listenerCount:(type) => (node.listeners.get(type) || []).length,
      // What the code writes with element.style.x = … or style.setProperty(…) is kept, so a test can read it back.
      style:{ setProperty(name, value) { this[name] = String(value); }, getPropertyValue(name) { return name in this ? this[name] : ""; }, removeProperty(name) { delete this[name]; } },
      __node:node
    };
    // Anything a test did not need (layout, focus, animation, …) is a dummy.
    node.element = new Proxy(api, {
      get(target, key) {
        if (key in target) return target[key];
        if (key in node.properties) return node.properties[key];
        // element.src reads what the markup says until the code sets another one.
        if (key === "src" && node.attributes.has("src")) return node.attributes.get("src");
        if (typeof key === "symbol" || key === "then") return undefined;
        return makeDummy(`<${node.localName}#${api.id}>.${key}`, calls);
      },
      set(target, key, value) { if (key in target) target[key] = value; else node.properties[key] = value; return true; }
    });
    return node;
  }

  function serialize(item) {
    if (item.nodeType === 3) return item.value;
    const attributes = [...item.attributes].map(([name, value]) => ` ${name}="${value}"`).join("");
    return voidTags.has(item.localName) ? `<${item.localName}${attributes}>` : `<${item.localName}${attributes}>${item.childNodes.map(serialize).join("")}</${item.localName}>`;
  }

  function parseInto(root, markup) {
    const stack = [root];
    const tagPattern = /<!--[^]*?-->|<!doctype[^>]*>|<\/([A-Za-z][\w-]*)\s*>|<([A-Za-z][\w-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*(\/?)>/gi;
    let last = 0;
    let match;
    const addText = (text) => { if (text) { const item = makeText(decode(text)); item.parent = stack[stack.length - 1]; item.parent.childNodes.push(item); } };
    while ((match = tagPattern.exec(markup))) {
      addText(markup.slice(last, match.index));
      last = tagPattern.lastIndex;
      if (match[1]) {
        const name = match[1].toLowerCase();
        const at = stack.map((item) => item.localName).lastIndexOf(name);
        if (at > 0) stack.length = at;
        continue;
      }
      if (!match[2]) continue;
      const child = makeElement(match[2]);
      for (const attribute of match[3].matchAll(/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) child.attributes.set(attribute[1], decode(attribute[2] ?? attribute[3] ?? attribute[4] ?? ""));
      // style="--item-x:10px;top:4px" can be read back with style.getPropertyValue.
      for (const rule of (child.attributes.get("style") || "").split(";")) { const colon = rule.indexOf(":"); if (colon > 0) child.element.style.setProperty(rule.slice(0, colon).trim(), rule.slice(colon + 1).trim()); }
      child.parent = stack[stack.length - 1];
      child.parent.childNodes.push(child);
      if (voidTags.has(child.localName) || match[4]) continue;
      if (rawTextTags.has(child.localName)) {
        const end = markup.toLowerCase().indexOf(`</${child.localName}`, last);
        const stop = end < 0 ? markup.length : end;
        if (stop > last) { const item = makeText(markup.slice(last, stop)); item.parent = child; child.childNodes.push(item); }
        last = tagPattern.lastIndex = stop;
        continue;
      }
      stack.push(child);
    }
    addText(markup.slice(last));
  }

  // Selectors used by the code under test: tag, #id, .class, [attr], [attr="value"], :last-child,
  // and a space for "anywhere inside".
  function matchesCompound(item, compound) {
    const parts = compound.match(/^[A-Za-z][\w-]*|#[\w-]+|\.[\w-]+|\[[^\]]+\]|:last-child/g);
    assert.ok(parts && parts.join("") === compound, `selector "${compound}" is not supported by the stand-in page`);
    return parts.every((part) => {
      if (part[0] === "#") return item.attributes.get("id") === part.slice(1);
      if (part[0] === ".") return (item.attributes.get("class") || "").split(/\s+/).includes(part.slice(1));
      if (part === ":last-child") return Boolean(item.parent) && item.parent.childNodes.filter((child) => child.nodeType === 1).at(-1) === item;
      if (part[0] === "[") {
        const [, name, value] = /^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(part) || [];
        assert.ok(name, `selector "${part}" is not supported by the stand-in page`);
        return item.attributes.has(name) && (value === undefined || item.attributes.get(name) === value);
      }
      return item.localName === part.toLowerCase();
    });
  }
  function select(candidates, selector, scope) {
    const found = [];
    for (const alternative of selector.split(",").map((entry) => entry.trim())) {
      const compounds = alternative.split(/\s+/);
      for (const item of candidates) {
        if (!matchesCompound(item, compounds[compounds.length - 1])) continue;
        let ancestor = item.parent;
        let position = compounds.length - 2;
        while (position >= 0 && ancestor && ancestor !== scope?.parent) {
          if (ancestor.nodeType === 1 && ancestor.localName !== "#root" && matchesCompound(ancestor, compounds[position])) position -= 1;
          ancestor = ancestor.parent;
        }
        if (position < 0 && !found.includes(item)) found.push(item);
      }
    }
    const order = new Map(candidates.map((item, index) => [item, index]));
    return found.sort((a, b) => order.get(a) - order.get(b)).map((item) => item.element);
  }

  const root = makeElement("#root");
  parseInto(root, html);
  const all = () => { const out = []; const visit = (parent) => parent.childNodes.forEach((child) => { if (child.nodeType === 1) { out.push(child); visit(child); } }); visit(root); return out; };
  const documentApi = {
    getElementById:(id) => { lookups.push(["getElementById", id]); const found = all().find((item) => item.attributes.get("id") === id); return found ? found.element : null; },
    querySelectorAll:(selector) => { lookups.push(["querySelectorAll", selector]); return select(all(), selector, null); },
    querySelector:(selector) => { lookups.push(["querySelector", selector]); return select(all(), selector, null)[0] || null; },
    // Elements the code makes are remembered (page.created), so a test can
    // find one even when it was never put on the page.
    createElement:(tagName) => { const element = makeElement(tagName).element; created.push(element); return element; },
    addEventListener:(type, listener) => { if (!documentListeners.has(type)) documentListeners.set(type, []); documentListeners.get(type).push(listener); },
    removeEventListener:(type, listener) => { documentListeners.set(type, (documentListeners.get(type) || []).filter((entry) => entry !== listener)); }
  };
  // What the browser does when the child touches the page or presses a key:
  // every listener the code put on the document for that event is called.
  const fire = (type, event = {}) => { const listeners = [...(documentListeners.get(type) || [])]; listeners.forEach((listener) => listener.call(document, { type, target:document, preventDefault() {}, stopPropagation() {}, ...event })); return listeners.length; };
  const document = new Proxy(documentApi, {
    get(target, key) { if (key in target) return target[key]; if (typeof key === "symbol") return undefined; return makeDummy(`document.${key}`, calls); },
    // A property a test or the code sets is kept (e.g. document.hidden = false).
    set(target, key, value) { target[key] = value; return true; }
  });
  return { document, lookups, created, fire };
}

// ---------------------------------------------------------------------------
// Running pieces of app.js
// ---------------------------------------------------------------------------

// Records every call: spy.calls is a list of argument lists. onCall, if given,
// is told about each call as it happens (to keep one shared order of events).
function spy(result, onCall = null) {
  const record = (...args) => { record.calls.push(args); if (onCall) onCall(args); return typeof result === "function" ? result(...args) : result; };
  record.calls = [];
  return record;
}

// Copies a value made inside the vm into a plain object of this file's world,
// so assert.deepEqual can compare it.
const plain = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

const knownAutoNames = new Map();

// Runs app.js from its first statement, one statement at a time, on the
// stand-in page, and stops as soon as done(app) is true. Nothing is replaced
// by a dummy here, so this shows what the app really does first.
function runStartupUntil(done, limit = 40) {
  const standIn = createPage();
  const context = vm.createContext({ document:standIn.document });
  const app = { context, document:standIn.document, lookups:standIn.lookups, get:(expression) => vm.runInContext(expression, context), statementsRun:0 };
  for (const statement of appStatements().slice(0, limit)) {
    vm.runInContext(statement.text, context, { filename:"dist/app.js (startup)" });
    app.statementsRun += 1;
    if (done(app)) return app;
  }
  assert.fail(`the first ${limit} statements of app.js did not reach the expected state`);
}

// take      … names declared at the top level of app.js; their real code runs.
// startup   … extra top-level statements (from startupStatementsUsing) to run.
// globals   … function returning the collaborators the test supplies. It is
//             called again, and the body run again from a clean start, each
//             time an unknown name is found; so make spies inside it.
// page      … false to run without the stand-in page.
// body      … what the test does with the running app. It may be async.
// Timers never wait: window.setTimeout and window.setInterval only remember
// what they were given (app.timers, app.intervals, app.tick). To move the
// clock, supply your own Date in globals.
// Every other name the code touches becomes a dummy (listed in app.autoNames).
function runApp({ take = [], startup = [], globals = () => ({}), page = true } = {}, body = null) {
  const statements = [...new Set([...take.map(statementDeclaring), ...startup])].sort((a, b) => a.index - b.index);
  const code = '"use strict";\n' + statements.map((statement) => statement.text).join("\n");
  // Names that turned out to be needed are remembered, so the same pieces start faster next time.
  if (!knownAutoNames.has(code)) knownAutoNames.set(code, []);
  const autoNames = knownAutoNames.get(code);
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const calls = [];
    const supplied = globals();
    const standIn = page ? createPage({ calls }) : null;
    const timers = [];
    const intervals = [];
    const sandbox = {
      console:{ log() {}, info() {}, warn() {}, error() {}, debug() {} },
      ...(standIn ? { document:standIn.document } : {}),
      ...Object.fromEntries(autoNames.map((name) => [name, makeDummy(name, calls)])),
      ...supplied
    };
    if (!("window" in sandbox)) {
      sandbox.window = new Proxy({
        setTimeout:(callback, delay) => { timers.push({ callback, delay }); return timers.length; },
        clearTimeout:(id) => { if (timers[id - 1]) timers[id - 1].cancelled = true; },
        setInterval:(callback, delay) => { intervals.push({ callback, delay }); return intervals.length; },
        clearInterval:(id) => { if (intervals[id - 1]) intervals[id - 1].cancelled = true; },
        requestAnimationFrame:() => 0, cancelAnimationFrame() {},
        document:sandbox.document,
        // MQ-165: the vehicle master is plain data that app.js reads while it starts, so the real one is always there.
        MQVehicleMaster:vehicleMaster,
        MQStorageKeys:storageKeys, // MQ-176: the names of the saved items, plain data as well.
        ...(supplied.windowProperties || {})
      }, {
        get(target, key) { if (key in target) return target[key]; if (typeof key === "symbol") return undefined; return makeDummy(`window.${key}`, calls); },
        set(target, key, value) { target[key] = value; return true; }
      });
    }
    delete sandbox.windowProperties;
    const context = vm.createContext(sandbox);
    const app = {
      context, calls, autoNames, timers, intervals,
      lookups:standIn ? standIn.lookups : [],
      document:standIn ? standIn.document : null,
      // Elements made with document.createElement, in the order they were made.
      created:standIn ? standIn.created : [],
      // fire("pointerdown") calls the listeners the code put on the document.
      fire:standIn ? standIn.fire : () => 0,
      // What the page does every `delay` milliseconds: calls the functions the
      // code gave to window.setInterval with that delay (no real waiting).
      tick:(delay) => { const due = intervals.filter((entry) => !entry.cancelled && entry.delay === delay); due.forEach((entry) => entry.callback()); return due.length; },
      // Reads a name (or any expression) as the app code sees it.
      get:(expression) => vm.runInContext(expression, context),
      // Calls made to a dummy, by its name.
      callsTo:(name) => calls.filter((call) => call[0] === name).map((call) => call.slice(1))
    };
    const unknownName = (error) => {
      const missing = error && error.name === "ReferenceError" && /^([A-Za-z0-9_$]+) is not defined$/.exec(error.message);
      if (!missing || autoNames.includes(missing[1])) throw error;
      autoNames.push(missing[1]);
    };
    try {
      vm.runInContext(code, context, { filename:"dist/app.js (pieces)" });
      const result = body ? body(app, supplied) : app;
      // An async body: an unknown name found while it waits starts it over, too.
      if (result instanceof Promise) {
        return result.catch((error) => { unknownName(error); return runApp({ take, startup, globals, page }, body); });
      }
      return result;
    } catch (error) {
      unknownName(error);
    }
  }
  throw new Error("too many unknown names: " + autoNames.join(", "));
}

module.exports = { appStatements, statementDeclaring, withEditedStatement, startupStatementsUsing, namesReachedFrom, runApp, runStartupUntil, createPage, makeDummy, spy, plain };
