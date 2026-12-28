// 英語の読み上げの共通窓口（MQ-75）。
// 収録済みのMP3を鳴らし、使えないときだけ端末の読み上げ（Web Speech API）に切り替える。
// 音声の作り方と追加手順は scripts/english-voice/README.md を参照。
(() => {
  "use strict";
  const folder = "./assets/audio/english/";
  const loadTimeoutMs = 2500, deviceTimeoutMs = 8000;
  const buffers = new Map(); // 言葉 → AudioBuffer、または読み込み中のPromise
  let getContext = () => null;
  let serial = 0, source = null, timer = 0;

  const keyOf = (text) => text.toLowerCase();
  function connect(audioContextProvider) { getContext = audioContextProvider; }
  function usableContext() {
    try { return getContext() || null; } catch (_) { return null; }
  }
  function load(text) {
    const key = keyOf(text), known = buffers.get(key);
    if (known) return Promise.resolve(known);
    const ctx = usableContext();
    if (!ctx || typeof fetch !== "function") return Promise.resolve(null);
    const pending = fetch(folder + encodeURIComponent(key) + ".mp3")
      .then((response) => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.arrayBuffer();
      })
      .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
      .then((buffer) => { buffers.set(key, buffer); return buffer; })
      .catch((error) => {
        buffers.delete(key); // 次に使うときに読み込み直す。
        console.warn("English voice failed to load", key, error);
        return null;
      });
    buffers.set(key, pending);
    return pending;
  }
  function prepare(texts) { for (const text of texts) void load(text); }
  function stop() {
    serial++;
    window.clearTimeout(timer);
    timer = 0;
    if (source) {
      source.onended = null;
      try { source.stop(); } catch (_) {}
      source = null;
    }
    try { window.speechSynthesis?.cancel(); } catch (_) {}
  }
  function speakWithDevice(text, { onstart, onend, onerror }) {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") { onerror?.(); return; }
    const utterance = new window.SpeechSynthesisUtterance(text.toLowerCase());
    utterance.lang = "en-US";
    utterance.rate = .85;
    utterance.pitch = 1.2;
    utterance.volume = 1;
    const voice = window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().replace("_", "-") === "en-us");
    if (voice) utterance.voice = voice;
    utterance.onstart = onstart || null;
    utterance.onend = onend || null;
    utterance.onerror = onerror || null;
    window.speechSynthesis.speak(utterance);
  }
  function playBuffer(ctx, buffer, { onstart, onend }) {
    const mine = serial, node = ctx.createBufferSource();
    const finish = () => {
      if (mine !== serial || source !== node) return;
      window.clearTimeout(timer);
      timer = 0;
      source = null;
      onend?.();
    };
    node.buffer = buffer;
    node.connect(ctx.destination);
    node.onended = finish;
    source = node;
    node.start();
    // iPadで再生の終わりが通知されなくても、ボタンが押せないまま止まらないようにする。
    timer = window.setTimeout(finish, buffer.duration * 1000 + 3000);
    onstart?.();
  }
  // 1回だけ読み上げる。前の読み上げは止める。stop() の後は、どの通知も呼ばない。
  function speak(text, handlers = {}) {
    stop();
    const mine = serial, live = (fn) => fn && ((...args) => { if (mine === serial) fn(...args); });
    const on = { onstart: live(handlers.onstart), onend: live(handlers.onend), onerror: live(handlers.onerror) };
    const ctx = usableContext();
    if (!ctx) { speakWithDevice(text, on); return; }
    // タップの中で呼ばれたときに、iPadの音声出力を使える状態にする。
    const running = ctx.state === "running" ? null : Promise.resolve(ctx.resume()).catch(() => {});
    const ready = buffers.get(keyOf(text));
    if (!running && ready && typeof ready.then !== "function") { playBuffer(ctx, ready, on); return; }
    let decided = false;
    const decide = (buffer) => {
      if (decided || mine !== serial) return;
      decided = true;
      window.clearTimeout(timer);
      timer = 0;
      if (buffer && ctx.state === "running") playBuffer(ctx, buffer, on);
      else {
        // タップの外では、iPadの読み上げが始まらないことがある。その場合も待ち続けない。
        const settle = (fn) => () => { window.clearTimeout(timer); timer = 0; fn?.(); };
        timer = window.setTimeout(() => { stop(); handlers.onerror?.(); }, deviceTimeoutMs);
        speakWithDevice(text, { onstart: on.onstart, onend: settle(on.onend), onerror: settle(on.onerror) });
      }
    };
    timer = window.setTimeout(decide, loadTimeoutMs);
    Promise.all([load(text), running]).then(([buffer]) => decide(buffer));
  }
  window.MQEnglishVoice = Object.freeze({ connect, prepare, speak, stop });
})();
