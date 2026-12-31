// 英語の読み上げの共通窓口（MQ-75）。日本語の意味の読み上げもここで行う（MQ-77）。
// 収録済みのMP3を鳴らし、使えないときだけ端末の読み上げ（Web Speech API）に切り替える。
// 音声の作り方と追加手順は scripts/english-voice/README.md を参照。
(() => {
  "use strict";
  const folder = "./assets/audio/";
  const loadTimeoutMs = 2500, deviceTimeoutMs = 8000;
  // 収録の音量（-17dBにそろえてある）を何倍で鳴らすか（約9dB）と、音割れを防ぐ上限（MQ-156）。
  const boost = 2.8, ceiling = .95;
  const buffers = new Map(); // 音声の場所 → AudioBuffer、または読み込み中のPromise
  let getContext = () => null;
  let serial = 0, source = null, timer = 0;
  let wantsOpen = false, hum = null;

  // 日本語の音声も、英単語の名前で置く（english/cat.mp3 と japanese/cat.mp3）。
  const keyOf = (text, japanese) => (japanese ? "japanese/" : "english/") + encodeURIComponent(text.toLowerCase());
  function connect(audioContextProvider) { getContext = audioContextProvider; }
  function usableContext() {
    try { return getContext() || null; } catch (_) { return null; }
  }
  // 読み込んだ音声を大きくする。上限を超える瞬間だけ、その前後ごとなめらかに下げるので、音は割れない。
  function amplify(buffer) {
    const attack = 1 / (.003 * buffer.sampleRate), release = 1 / (.03 * buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel), gains = new Float32Array(data.length);
      let gain = 1;
      for (let i = 0; i < data.length; i++) {
        gain = Math.min(gain + (1 - gain) * release, ceiling / Math.max(ceiling, Math.abs(data[i]) * boost));
        gains[i] = gain;
      }
      gain = 1;
      for (let i = data.length - 1; i >= 0; i--) {
        gain = Math.min(gain + (1 - gain) * attack, gains[i]);
        data[i] *= boost * gain;
      }
    }
    return buffer;
  }
  function load(key) {
    const known = buffers.get(key);
    if (known) return Promise.resolve(known);
    const ctx = usableContext();
    if (!ctx || typeof fetch !== "function") return Promise.resolve(null);
    const pending = fetch(folder + key + ".mp3")
      .then((response) => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.arrayBuffer();
      })
      .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
      .then(amplify)
      .then((buffer) => { buffers.set(key, buffer); return buffer; })
      .catch((error) => {
        buffers.delete(key); // 次に使うときに読み込み直す。
        console.warn("English voice failed to load", key, error);
        return null;
      });
    buffers.set(key, pending);
    return pending;
  }
  // clip は、音声の場所（例："talk/hello-boy"）を直接指定するとき。英会話モード（MQ-22）で使う。
  function prepare(texts, { japanese = false, clip = false } = {}) { for (const text of texts) void load(clip ? text : keyOf(text, japanese)); }
  // 無音が続くと端末の音声出力が眠り、次の声の頭が欠ける（MQ-22でKimiが確認）。
  // 開いている間は、聞こえないほど小さい音を流し続ける。別のアプリに移ったら止める。
  function updateHum() {
    const on = wantsOpen && !(typeof document === "object" && document.hidden);
    if (!on) { try { hum?.stop(); hum?.disconnect(); } catch (_) {} hum = null; return; }
    if (hum) return;
    try {
      const ctx = usableContext();
      // モードを選んだタップの中で呼ばれるので、ここで音声出力を使える状態にしておく。
      if (ctx.state !== "running") void Promise.resolve(ctx.resume()).catch(() => {});
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 1e-4;
      const node = ctx.createBufferSource();
      node.buffer = noise;
      node.loop = true;
      node.connect(ctx.mqMaster || ctx.destination);
      node.start();
      hum = node;
    } catch (_) { hum = null; }
  }
  function keepOpen(on) { wantsOpen = on; updateHum(); }
  if (typeof document === "object") document.addEventListener("visibilitychange", updateHum);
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
  function speakWithDevice(text, japanese, { onstart, onend, onerror }) {
    if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") { onerror?.(); return; }
    const utterance = new window.SpeechSynthesisUtterance(japanese || text.toLowerCase());
    const lang = japanese ? "ja-JP" : "en-US";
    utterance.lang = lang;
    utterance.rate = .85;
    utterance.pitch = 1.2;
    utterance.volume = 1;
    const voice = window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().replace("_", "-") === lang.toLowerCase());
    if (voice) utterance.voice = voice;
    utterance.onstart = onstart ? () => onstart() : null;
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
    node.connect(ctx.mqMaster || ctx.destination);
    node.onended = finish;
    source = node;
    node.start();
    // iPadで再生の終わりが通知されなくても、ボタンが押せないまま止まらないようにする。
    timer = window.setTimeout(finish, buffer.duration * 1000 + 3000);
    onstart?.(buffer.duration * 1000);
  }
  // 収録した音声なら、onstart に音の長さ（ミリ秒）を渡す。端末の読み上げでは長さが分からない。
  // japanese に意味の文字を渡すと、その言葉の日本語を読む。clip を渡すと、その場所の音声を鳴らす。
  // recordedOnly は、端末の読み上げでは代わりにならない音（フォニックスの1文字の音など）のとき。鳴らせなければ onerror を呼ぶ。
  // 1回だけ読み上げる。前の読み上げは止める。stop() の後は、どの通知も呼ばない。
  function speak(text, handlers = {}) {
    stop();
    const { japanese, clip, recordedOnly } = handlers, key = clip || keyOf(text, japanese);
    const mine = serial, live = (fn) => fn && ((...args) => { if (mine === serial) fn(...args); });
    const on = { onstart: live(handlers.onstart), onend: live(handlers.onend), onerror: live(handlers.onerror) };
    const ctx = usableContext();
    if (!ctx) { if (recordedOnly) on.onerror?.(); else speakWithDevice(text, japanese, on); return; }
    // タップの中で呼ばれたときに、iPadの音声出力を使える状態にする。
    const running = ctx.state === "running" ? null : Promise.resolve(ctx.resume()).catch(() => {});
    const ready = buffers.get(key);
    if (!running && ready && typeof ready.then !== "function") { playBuffer(ctx, ready, on); return; }
    let decided = false;
    const decide = (buffer) => {
      if (decided || mine !== serial) return;
      decided = true;
      window.clearTimeout(timer);
      timer = 0;
      if (buffer && ctx.state === "running") playBuffer(ctx, buffer, on);
      else if (recordedOnly) { stop(); handlers.onerror?.(); }
      else {
        // タップの外では、iPadの読み上げが始まらないことがある。その場合も待ち続けない。
        const settle = (fn) => () => { window.clearTimeout(timer); timer = 0; fn?.(); };
        timer = window.setTimeout(() => { stop(); handlers.onerror?.(); }, deviceTimeoutMs);
        speakWithDevice(text, japanese, { onstart: on.onstart, onend: settle(on.onend), onerror: settle(on.onerror) });
      }
    };
    timer = window.setTimeout(decide, loadTimeoutMs);
    Promise.all([load(key), running]).then(([buffer]) => decide(buffer));
  }
  window.MQEnglishVoice = Object.freeze({ connect, prepare, speak, stop, keepOpen });
})();
