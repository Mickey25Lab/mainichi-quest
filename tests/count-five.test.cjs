const test = require("node:test");
const assert = require("node:assert/strict");
const {runApp} = require("./app-runtime-helper.cjs");

test("count-five: prompts, 700 ms beats, all passes, retry and both final grids", () => {
  const state = {runId:1};
  const answers = [], voice = [], delays = [];
  const globals = () => ({
    state, noteQuestionActivity(){}, playWrongSound(){}, playNumberCardCorrectSound(){},
    recordMathAnswer(mark) { answers.push(mark); },
    judge(answer) { answers.push(answer.quotient); },
    vehicleArtworkPath:n => String(n),
    window:{
      speechSynthesis:{ speak(u){voice.push(u.text);}, cancel(){} },
      SpeechSynthesisUtterance:class { constructor(text){this.text=text;} },
      setTimeout(fn,ms){delays.push({fn,ms});}
    }
  });
  runApp({take:["$", "shuffle","setupCounting","setupFive","clearFive","makeCountingQuestions"],globals}, app => {
    const el = id => app.document.getElementById(id);
    const pad = () => el("five-pad").children;
    const drain = () => { while (delays.length) delays.shift().fn(); };
    const questions = app.get("makeCountingQuestions")(5,true);
    assert.equal(questions.map(q=>q.step).join(""),"ABBBBCCCCCDDDDDEEEEEFFFFFG1G2");
    for (const q of questions) {
      state.current = q;
      app.get("setupCounting")(q);
      state.counting.start();
      if (q.step === "A") {
        for (const intro of ["かずをかぞえるね","もういっかい","いっしょにかぞえよう"]) {
          assert.equal(voice.at(-1),intro);
          delays.shift().fn();
          for (const word of "いち に さん よん ご ろく なな はち きゅう じゅう".split(" ")) {
            assert.equal(voice.at(-1),word);
            const timer = delays.shift();
            assert.equal(timer.ms,700);
            timer.fn();
          }
        }
      }
      drain();
      const numbers = () => Array.from(pad(),b=>Number(b.dataset.fiveValue));
      if (q.step === "C") {
        for (let pass=1;pass<=2;pass++) {
          assert.equal(state.counting.pass, pass);
          assert.equal(!!el("counting-dots").querySelector(".five-replay"),pass===1);
          for (const b of Array.from(pad())) { b.click(); drain(); }
        }
      } else if (q.step === "D") {
        assert.equal(pad()[0].textContent,"できた！");
        pad()[0].click();
      } else if (q.step.startsWith("G")) {
        assert.equal(numbers().join("")==="12345",q.step==="G1");
        for (let n=1;n<=5;n++) { pad()[numbers().indexOf(n)].click(); drain(); }
        assert.equal(voice.at(-1),"ご");
      } else {
        assert.deepEqual(numbers(),numbers().sort((a,b)=>a-b));
        if (q.step==="F" && q.value===5) {
          pad()[0].click();drain();
          assert.equal(voice.at(-1),"もういっかい");
        }
        pad()[numbers().indexOf(q.value)].click();
      }
      drain();
      assert.equal(answers.at(-1),q.value);
    }
    assert.equal(answers.length,28);
    assert.equal(voice.filter(x=>x==="くるまとおなじかずはどれ？").length,1);
  });
});
