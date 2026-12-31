// ガレージの扉が開く音（MQ-196）。いつ鳴らすかは app.js の playGarageEntryTransition が決める。
// Safari は、最後のタップから数秒たつと音つきの動画を始めさせない（ボーナスの充填の後、結果画面の自動移動など）。
// そのため、扉の音もほかの効果音と同じ Web Audio で鳴らし、動画は消音で再生する。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.MQGarageEntrySound = factory({ fetch:(url) => root.fetch(url) });
})(typeof globalThis !== "undefined" ? globalThis : this, function (tools) {
  "use strict";
  const path = "./assets/audio/garage-entry.mp3";
  let buffer = null, loading = null;
  // 失敗した時は、次に呼ばれた時にもう一度読みこむ。
  function load(getContext) {
    loading ||= (async () => {
      const response = await tools.fetch(path);
      if (!response.ok) throw new Error(path);
      const file = await response.arrayBuffer();
      buffer = await new Promise((resolve, reject) => getContext().decodeAudioData(file, resolve, reject));
    })().catch(() => { loading = null; });
    return loading;
  }
  const ready = (context) => Boolean(buffer) && context.state === "running";
  // 動画の今の位置（from 秒）から鳴らす。止める関数を返す。まだ鳴らせない時は何もしない。
  // 音量は動画に入っていた音と同じ。MQ-156 と MQ-200 で下げてあるので、効果音の共通の音量（mqOutput）は通さず、全部の音の出口（mqMaster）へ直接つなぐ。
  function play(context, from) {
    try {
      if (!ready(context)) return () => {};
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.mqMaster);
      source.start(0, from);
      return () => { try { source.stop(); } catch (_) { /* もう止まっている */ } };
    } catch (_) { return () => {}; } // 音が出なくても、ガレージは開く。
  }
  return Object.freeze({ load, ready, play });
});
