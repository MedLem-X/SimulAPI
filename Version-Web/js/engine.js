/* =====================================================================
   SimulAPI 2.0 — simulateur
   ---------------------------------------------------------------------
   Le moteur est volontairement indépendant de l'interface : il est cadencé
   par setInterval (voir app.js) et non par les événements de la souris.
   Les minuteries progressent donc même si la souris ne bouge pas.
   ===================================================================== */
(function () {
  "use strict";

  var S = window.SimulAPI = window.SimulAPI || {};

  function Simulator() {
    this.inputs = {};
    this.outputs = {};
    this.memories = {};
    this.timers = {};
    this.program = [];
    this.compiled = [];
    this.elapsed = 0;
    this.events = [];
    this.pulseToken = 0;
    this.exerciseId = null;
    this.resetValues(true);
    this.resetHistory();
  }

  Simulator.prototype.resetValues = function (silent) {
    var i;
    for (i = 0; i < S.INPUTS.length; i++) this.inputs[S.INPUTS[i]] = false;
    for (i = 0; i < S.OUTPUTS.length; i++) this.outputs[S.OUTPUTS[i]] = false;
    for (i = 0; i < S.MEMORIES.length; i++) this.memories[S.MEMORIES[i]] = false;
    for (i = 0; i < S.TIMERS.length; i++) {
      if (!this.timers[S.TIMERS[i]]) this.timers[S.TIMERS[i]] = { value: 0, done: false, preset: 2 };
      this.timers[S.TIMERS[i]].value = 0;
      this.timers[S.TIMERS[i]].done = false;
    }
    this.elapsed = 0;
    if (!silent) this.pushEvent("·", "Entrées et sorties remises à zéro.");
  };

  Simulator.prototype.reset = function () {
    this.pulseToken++;
    this.resetValues(true);
    this.resetHistory();
    this.pushEvent("·", "Simulateur réinitialisé.");
  };

  Simulator.prototype.resetHistory = function () {
    this.history = {
      q1Prev: false,
      q1Toggles: 0,
      ex1: { seenOn: false, seenOff: false, mismatch: false },
      ex2: { armed: false, latched: false, cut: false, i1Prev: false },
      ex3: { i1Seen: false, done: false },
      ex5: { on: false, cut: false },
      ex6: { checks: {}, bad: false, trueSeen: false, falseSeen: false },
      ex7: { phase: 0, red: false, green: false, orange: false },
      ex8: { opened: false, closed: false, openDone: false }
    };
  };

  Simulator.prototype.setExercise = function (id) {
    this.exerciseId = id || null;
    this.resetHistory();
  };

  Simulator.prototype.setProgram = function (rungs, keepState) {
    var list = Array.isArray(rungs) ? rungs : [];
    this.program = S.clone(list);
    this.compiled = [];
    var i;
    for (i = 0; i < this.program.length; i++) {
      var rung = this.program[i] || {};
      var item = {
        expr: String(rung.expr == null ? "" : rung.expr),
        coil: String(rung.coil || "Q1"),
        type: String(rung.type || "normal"),
        preset: Number(rung.preset || 2),
        ast: null,
        error: null
      };
      try {
        item.ast = S.Ladder.parse(item.expr);
      } catch (err) {
        item.error = err.message || "Expression invalide.";
      }
      this.compiled.push(item);
    }

    // Presets visibles avant la première évaluation.
    for (i = 0; i < this.compiled.length; i++) {
      var c = this.compiled[i];
      if (!c.error && c.coil.charAt(0) === "T" && this.timers[c.coil]) {
        this.timers[c.coil].preset = Math.max(0.1, c.preset);
      }
    }

    if (!keepState) {
      this.resetValues(true);
      this.resetHistory();
    }
  };

  Simulator.prototype.pushEvent = function (kind, text) {
    this.events.push({ kind: kind, text: text });
    if (this.events.length > 200) this.events.splice(0, this.events.length - 200);
  };

  Simulator.prototype.drainEvents = function () {
    var list = this.events.slice();
    this.events.length = 0;
    return list;
  };

  Simulator.prototype.setInput = function (name, value) {
    if (!Object.prototype.hasOwnProperty.call(this.inputs, name)) return;
    var next = !!value;
    if (this.inputs[name] === next) return;
    this.inputs[name] = next;
    this.pushEvent("E", "Entrée " + name + " → " + (next ? "1" : "0"));
  };

  Simulator.prototype.toggleInput = function (name) {
    this.setInput(name, !this.inputs[name]);
  };

  Simulator.prototype.pulseInput = function (name, milliseconds) {
    if (!Object.prototype.hasOwnProperty.call(this.inputs, name)) return;
    var self = this;
    var token = ++this.pulseToken;
    this.setInput(name, true);
    window.setTimeout(function () {
      if (token !== self.pulseToken) return;
      self.setInput(name, false);
    }, Math.max(60, Number(milliseconds) || 420));
  };

  Simulator.prototype.allInputsOff = function () {
    this.pulseToken++;
    for (var i = 0; i < S.INPUTS.length; i++) this.inputs[S.INPUTS[i]] = false;
    this.pushEvent("E", "Toutes les entrées sont coupées.");
  };

  Simulator.prototype.stateForLadder = function () {
    return {
      inputs: this.inputs,
      outputs: this.outputs,
      memories: this.memories,
      timers: this.timers
    };
  };

  Simulator.prototype.applyCoil = function (rung, cond, timerDrive, timerPreset) {
    var target = rung.coil;
    if (!target) return;
    if (target.charAt(0) === "T") {
      if (cond) {
        timerDrive[target] = true;
        timerPreset[target] = Math.max(0.1, Number(rung.preset) || 2);
      }
      return;
    }
    var bank = target.charAt(0) === "Q" ? this.outputs : this.memories;
    if (!Object.prototype.hasOwnProperty.call(bank, target)) return;
    if (rung.type === "set") {
      if (cond) bank[target] = true;
    } else if (rung.type === "reset") {
      if (cond) bank[target] = false;
    } else {
      bank[target] = cond;
    }
  };

  Simulator.prototype.tick = function (dt) {
    var delta = Number(dt);
    if (!isFinite(delta) || delta <= 0) delta = 0;
    if (delta > 1) delta = 1;

    var timerDrive = { T1: false, T2: false };
    var timerPreset = {};
    var i;

    for (i = 0; i < this.compiled.length; i++) {
      var rung = this.compiled[i];
      if (rung.error || !rung.ast) continue;
      var cond = S.Ladder.evaluate(rung.ast, this);
      this.applyCoil(rung, cond, timerDrive, timerPreset);
    }

    for (i = 0; i < S.TIMERS.length; i++) {
      var name = S.TIMERS[i];
      var timer = this.timers[name];
      var drive = !!timerDrive[name];
      var preset = timerPreset[name] != null ? timerPreset[name] : timer.preset;
      timer.preset = Math.max(0.1, Number(preset) || 2);

      if (drive) {
        if (!timer.done) {
          timer.value += delta;
          if (timer.value >= timer.preset) {
            timer.value = timer.preset;
            timer.done = true;
            this.pushEvent("T", "Minuterie " + name + " terminée (" + timer.preset.toFixed(1) + " s).");
          }
        }
      } else {
        timer.value = 0;
        timer.done = false;
      }
    }

    this.elapsed += delta;
    this.detectChanges();
    this.updateHistory();
  };

  Simulator.prototype.detectChanges = function () {
    var i;
    var outputs = this.history.lastOutputs || {};
    var memories = this.history.lastMemories || {};
    for (i = 0; i < S.OUTPUTS.length; i++) {
      var q = S.OUTPUTS[i];
      if (!!outputs[q] !== !!this.outputs[q]) {
        this.pushEvent("S", "Sortie " + q + " → " + (this.outputs[q] ? "ON" : "OFF"));
      }
    }
    for (i = 0; i < S.MEMORIES.length; i++) {
      var m = S.MEMORIES[i];
      if (!!memories[m] !== !!this.memories[m]) {
        this.pushEvent("M", "Mémoire " + m + " → " + (this.memories[m] ? "1" : "0"));
      }
    }
    this.history.lastOutputs = {};
    this.history.lastMemories = {};
    for (i = 0; i < S.OUTPUTS.length; i++) this.history.lastOutputs[S.OUTPUTS[i]] = !!this.outputs[S.OUTPUTS[i]];
    for (i = 0; i < S.MEMORIES.length; i++) this.history.lastMemories[S.MEMORIES[i]] = !!this.memories[S.MEMORIES[i]];
  };

  Simulator.prototype.updateHistory = function () {
    var h = this.history;
    var i1 = !!this.inputs.I1;
    var i2 = !!this.inputs.I2;
    var q1 = !!this.outputs.Q1;

    if (q1 !== h.q1Prev) {
      h.q1Toggles++;
      h.q1Prev = q1;
    }

    // Exercice 1 — Q1 doit recopier I1.
    if (i1 && q1) h.ex1.seenOn = true;
    if (!i1 && !q1) h.ex1.seenOff = true;
    if (q1 !== i1) h.ex1.mismatch = true;

    // Exercice 2 — auto-maintien puis coupure par I2.
    if (i1 && !h.ex2.i1Prev) h.ex2.armed = true;
    if (h.ex2.armed && !i1 && q1) h.ex2.latched = true;
    if (i2 && !q1) h.ex2.cut = true;
    h.ex2.i1Prev = i1;

    // Exercice 3 — Q1 après la fin de T1.
    if (i1) h.ex3.i1Seen = true;
    if (this.timers.T1.done && q1) h.ex3.done = true;

    // Exercice 5 — marche puis défaut.
    if (i1 && q1) h.ex5.on = true;
    if (i2 && !q1) h.ex5.cut = true;

    // Exercice 6 — Q1 = I1.I2 + I3.I4.
    var key = (this.inputs.I1 ? "1" : "0") + (this.inputs.I2 ? "1" : "0") +
              (this.inputs.I3 ? "1" : "0") + (this.inputs.I4 ? "1" : "0");
    var expected = (this.inputs.I1 && this.inputs.I2) || (this.inputs.I3 && this.inputs.I4);
    h.ex6.checks[key] = { q1: q1, expected: !!expected };
    if (q1 !== !!expected) h.ex6.bad = true;
    if (expected) h.ex6.trueSeen = true;
    else h.ex6.falseSeen = true;

    // Exercice 7 — séquence GRAFCET rouge → vert → orange.
    if (this.outputs.Q3 && !h.ex7.green) {
      h.ex7.red = true;
      if (h.ex7.phase < 1) h.ex7.phase = 1;
    }
    if (this.outputs.Q1 && h.ex7.phase >= 1) {
      h.ex7.green = true;
      if (h.ex7.phase < 2) h.ex7.phase = 2;
    }
    if (this.outputs.Q2 && h.ex7.phase >= 2) {
      h.ex7.orange = true;
      if (h.ex7.phase < 3) h.ex7.phase = 3;
    }

    // Exercice 8 — portail : ouverture puis fermeture.
    if (this.outputs.Q1) h.ex8.opened = true;
    if (this.outputs.Q4) h.ex8.openDone = true;
    if (this.outputs.Q2) h.ex8.closed = true;
  };

  Simulator.prototype.checkExercise = function (id) {
    var h = this.history;
    if (!id) return false;
    if (id === "ex1") return h.ex1.seenOn && h.ex1.seenOff && !h.ex1.mismatch;
    if (id === "ex2") return h.ex2.latched && h.ex2.cut;
    if (id === "ex3") return h.ex3.i1Seen && h.ex3.done;
    if (id === "ex4") return h.q1Toggles >= 4;
    if (id === "ex5") return h.ex5.on && h.ex5.cut;
    if (id === "ex6") {
      var count = Object.keys(h.ex6.checks).length;
      return count >= 4 && !h.ex6.bad && h.ex6.trueSeen && h.ex6.falseSeen;
    }
    if (id === "ex7") return h.ex7.phase >= 3;
    if (id === "ex8") return h.ex8.opened && h.ex8.closed;
    return false;
  };

  Simulator.prototype.snapshot = function () {
    return {
      inputs: S.clone(this.inputs),
      outputs: S.clone(this.outputs),
      memories: S.clone(this.memories),
      timers: S.clone(this.timers),
      elapsed: this.elapsed
    };
  };

  Simulator.prototype.inputBits = function () {
    var out = "";
    for (var i = 0; i < S.INPUTS.length; i++) out += this.inputs[S.INPUTS[i]] ? "1" : "0";
    return out;
  };

  Simulator.prototype.outputBits = function () {
    var out = "";
    for (var i = 0; i < S.OUTPUTS.length; i++) out += this.outputs[S.OUTPUTS[i]] ? "1" : "0";
    return out;
  };

  S.Simulator = Simulator;
})();
