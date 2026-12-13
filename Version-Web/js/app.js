/* =====================================================================
   SimulAPI 2.0 — interface et orchestration
   ---------------------------------------------------------------------
   L'horloge de simulation est un setInterval : elle ne dépend ni des
   mouvements de la souris, ni du survol de la fenêtre. Les minuteries
   avancent donc en continu après un simple clic sur « Impulsion ».
   ===================================================================== */
(function () {
  "use strict";

  var S = window.SimulAPI;
  var sim = new S.Simulator();

  var program = [];
  var currentExampleId = null;
  var currentExerciseId = null;
  var exerciseCompleted = false;
  var nfMode = false;
  var activeExprInput = null;
  var lastSignature = "";
  var lastTick = performance.now();
  var saveTimeout = null;
  var lastLogKey = "";
  var lastLogAt = 0;

  var inputGrid = document.getElementById("input-grid");
  var outputList = document.getElementById("output-list");
  var memoryGrid = document.getElementById("memory-grid");
  var timerList = document.getElementById("timer-list");
  var journal = document.getElementById("journal");
  var ladderContainer = document.getElementById("ladder-container");
  var rungList = document.getElementById("rung-list");
  var exampleSelect = document.getElementById("example-select");
  var impulseSelect = document.getElementById("impulse-input");
  var impulseButton = document.getElementById("btn-impulse");
  var exerciseBanner = document.getElementById("exercise-banner");
  var exerciseList = document.getElementById("exercise-list");

  /* ============================== UTILITAIRES ============================== */
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function formatRun(seconds) {
    var total = Math.max(0, Math.floor(Number(seconds) || 0));
    return pad2(Math.floor(total / 60)) + ":" + pad2(total % 60);
  }

  function formatSec(value) { return (Number(value) || 0).toFixed(1); }

  function isValidCoil(name) { return S.COIL_TARGETS.indexOf(name) >= 0; }

  function normalizeRung(rung) {
    var r = rung || {};
    var coil = String(r.coil || "Q1");
    if (!isValidCoil(coil)) coil = "Q1";
    var type = String(r.type || "normal");
    if (coil.charAt(0) === "T") type = "normal";
    if (type !== "set" && type !== "reset") type = "normal";
    var preset = Number(r.preset);
    if (!isFinite(preset) || preset < 0.1) preset = 2;
    return { expr: String(r.expr == null ? "I1" : r.expr), coil: coil, type: type, preset: preset };
  }

  function programTitle() {
    var ex = S.findExample(currentExampleId);
    return ex ? ex.name : "Programme personnalisé";
  }

  /* ============================== JOURNAL ============================== */
  function addLog(kind, text) {
    var key = kind + "|" + text;
    var now = performance.now();
    if (key === lastLogKey && now - lastLogAt < 90) return;
    lastLogKey = key;
    lastLogAt = now;

    var item = document.createElement("div");
    item.className = "log-item" + (kind === "·" ? " info" : "");
    var time = document.createElement("span");
    time.className = "log-time";
    time.textContent = formatRun(sim.elapsed);
    var tag = document.createElement("span");
    tag.className = "log-kind " + (kind === "·" ? "info" : kind);
    tag.textContent = kind === "·" ? "·" : kind;
    var body = document.createElement("span");
    body.className = "log-text";
    body.textContent = text;
    item.appendChild(time);
    item.appendChild(tag);
    item.appendChild(body);
    journal.insertBefore(item, journal.firstChild);

    while (journal.children.length > 80) journal.removeChild(journal.lastChild);
  }

  /* ============================== PANNEAUX ============================== */
  function buildInputs() {
    S.INPUTS.forEach(function (name) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "io-button";
      button.setAttribute("data-input", name);
      button.setAttribute("aria-pressed", "false");
      button.innerHTML =
        '<span class="io-led"></span>' +
        '<span class="io-main"><strong>' + name + "</strong><small>ENTRÉE</small></span>" +
        '<span class="io-value">0</span>';
      button.addEventListener("click", function () {
        sim.toggleInput(name);
        updateDynamic(true);
      });
      inputGrid.appendChild(button);
    });
  }

  function buildOutputs() {
    S.OUTPUTS.forEach(function (name) {
      var row = document.createElement("div");
      row.className = "io-output";
      row.setAttribute("data-output", name);
      row.innerHTML =
        '<span class="io-led"></span>' +
        "<strong>" + name + "</strong>" +
        '<span class="io-value">OFF</span>';
      outputList.appendChild(row);
    });
  }

  function buildMemories() {
    S.MEMORIES.forEach(function (name) {
      var cell = document.createElement("div");
      cell.className = "memory-button";
      cell.setAttribute("data-memory", name);
      cell.textContent = name;
      memoryGrid.appendChild(cell);
    });
  }

  function buildTimers() {
    S.TIMERS.forEach(function (name) {
      var card = document.createElement("div");
      card.className = "timer-card";
      card.setAttribute("data-timer", name);
      card.innerHTML =
        '<div class="timer-head"><strong>' + name + '</strong><span class="timer-value">0.0 / 2.0 s</span></div>' +
        '<div class="progress"><div class="progress-fill"></div></div>';
      timerList.appendChild(card);
    });
  }

  function buildImpulseSelect() {
    S.INPUTS.forEach(function (name) {
      var option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      impulseSelect.appendChild(option);
    });
    impulseSelect.addEventListener("change", updateImpulseLabel);
    updateImpulseLabel();
  }

  function updateImpulseLabel() {
    impulseButton.textContent = "Impulsion " + impulseSelect.value;
  }

  function buildExampleSelect() {
    var custom = document.createElement("option");
    custom.value = "custom";
    custom.textContent = "Programme personnalisé";
    exampleSelect.appendChild(custom);

    S.EXAMPLES.forEach(function (ex) {
      var option = document.createElement("option");
      option.value = ex.id;
      option.textContent = ex.name;
      exampleSelect.appendChild(option);
    });
    exampleSelect.addEventListener("change", function () {
      if (exampleSelect.value === "custom") return;
      loadProgram(exampleSelect.value, { keepExercise: false });
    });
  }

  function setExampleSelect(id) {
    exampleSelect.value = S.findExample(id) ? id : "custom";
  }

  /* ============================== EXERCICES ============================== */
  function renderExercises() {
    var html = "";
    S.EXERCISES.forEach(function (ex) {
      var steps = (ex.steps || []).map(function (step) { return "<li>" + esc(step) + "</li>"; }).join("");
      html +=
        '<article class="exercise-card' + (ex.id === currentExerciseId ? " selected" : "") + '">' +
          '<div class="exercise-num">EXERCICE ' + pad2(ex.number) + "</div>" +
          "<h3>" + esc(ex.title) + "</h3>" +
          '<p class="objective"><strong>Objectif :</strong> ' + esc(ex.objective) + "</p>" +
          "<p><strong>Indice :</strong> " + esc(ex.hint) + "</p>" +
          (steps ? "<ul>" + steps + "</ul>" : "") +
          '<div class="card-actions"><button class="btn primary small" type="button" data-load-exercise="' + esc(ex.id) + '">' +
            (ex.id === currentExerciseId ? "Recharger l'exercice" : "Charger l'exercice") +
          "</button></div>" +
        "</article>";
    });
    exerciseList.innerHTML = html;
  }

  function loadExercise(id) {
    var ex = S.findExercise(id);
    if (!ex) return;
    currentExerciseId = ex.id;
    exerciseCompleted = false;
    loadProgram(ex.exampleId, { keepExercise: true });
    sim.setExercise(ex.id);
    exerciseCompleted = false;
    updateBanner();
    renderExercises();
    switchTab("programme");
    addLog("·", "Exercice " + ex.number + " chargé : " + ex.title + ".");
  }

  function updateBanner() {
    var ex = S.findExercise(currentExerciseId);
    if (!ex) {
      exerciseBanner.className = "exercise-banner hidden";
      exerciseBanner.innerHTML = "";
      return;
    }
    var valid = exerciseCompleted;
    exerciseBanner.className = "exercise-banner" + (valid ? " valid" : "");
    var actions = '<button class="btn tiny ghost" type="button" data-action="close">Fermer</button>';
    if (valid) actions = '<button class="btn tiny primary" type="button" data-action="next">Exercice suivant</button>' + actions;
    exerciseBanner.innerHTML =
      '<div class="exercise-banner-head">' +
        "<h3>Exercice " + ex.number + " — " + esc(ex.title) + "</h3>" +
        '<span class="badge">' + (valid ? "Exercice validé" : "Objectif en cours") + "</span>" +
      "</div>" +
      "<p><strong>Objectif :</strong> " + esc(ex.objective) + "</p>" +
      "<p><strong>Indice :</strong> " + esc(ex.hint) + "</p>" +
      '<div class="exercise-banner-actions">' + actions + "</div>";
  }

  function nextExercise() {
    var index = -1;
    for (var i = 0; i < S.EXERCISES.length; i++) {
      if (S.EXERCISES[i].id === currentExerciseId) { index = i; break; }
    }
    var next = S.EXERCISES[(index + 1 + S.EXERCISES.length) % S.EXERCISES.length];
    if (next) loadExercise(next.id);
  }

  /* ============================== PROGRAMME ============================== */
  function loadProgram(exampleId, options) {
    var ex = S.findExample(exampleId) || S.findExample(S.DEFAULT_EXAMPLE) || S.EXAMPLES[0];
    var opts = options || {};
    program = S.clone(ex.rungs).map(normalizeRung);
    currentExampleId = ex.id;
    if (!opts.keepExercise) {
      currentExerciseId = null;
      exerciseCompleted = false;
      updateBanner();
    }
    sim.setProgram(program, false);
    sim.setExercise(currentExerciseId);
    lastSignature = "";
    renderEditor();
    renderSchematic(true);
    updateDynamic(true);
    setExampleSelect(currentExampleId);
    saveProgram();
    addLog("·", "Programme « " + ex.name + " » chargé.");
    if (currentExerciseId) {
      exerciseCompleted = false;
      updateBanner();
    }
    renderExercises();
  }

  function syncProgram(keepState) {
    sim.setProgram(program, keepState !== false);
    lastSignature = "";
    renderSchematic(true);
    saveProgram();
  }

  function markCustom() {
    currentExampleId = "custom";
    setExampleSelect("custom");
  }

  function validateExpression(input, status, expr) {
    try {
      S.Ladder.parse(expr);
      input.classList.remove("invalid");
      input.classList.add("valid");
      status.className = "expr-status ok";
      status.textContent = "Expression valide — " + (nfMode ? "un contact sera inséré en NF" : "syntaxe reconnue");
      return true;
    } catch (err) {
      input.classList.remove("valid");
      input.classList.add("invalid");
      status.className = "expr-status error";
      status.textContent = err && err.message ? err.message : "Expression invalide.";
      return false;
    }
  }

  function updateRungVisual(card, rung) {
    var typeSelect = card.querySelector(".type-select");
    var presetField = card.querySelector(".preset-field");
    var isTimer = rung.coil.charAt(0) === "T";
    if (isTimer) {
      rung.type = "normal";
      typeSelect.value = "normal";
      typeSelect.disabled = true;
    } else {
      typeSelect.disabled = false;
    }
    if (presetField) presetField.classList.toggle("hidden", !isTimer);
  }

  function insertToken(card, text) {
    var input = activeExprInput && card.contains(activeExprInput) ? activeExprInput : card.querySelector(".expr-input");
    if (!input) return;
    var start = input._selStart;
    var end = input._selEnd;
    if (start == null || start < 0) start = input.value.length;
    if (end == null || end < start) end = start;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    var pos = start + text.length;
    input._selStart = pos;
    input._selEnd = pos;
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { }
    var event = document.createEvent("Event");
    event.initEvent("input", true, true);
    input.dispatchEvent(event);
  }

  function makePalette(card) {
    var palette = card.querySelector(".palette");
    S.CONTACT_GROUPS.forEach(function (group, index) {
      var label = document.createElement("span");
      label.className = "palette-label";
      label.textContent = (index ? "· " : "") + group.label + " :";
      palette.appendChild(label);
      group.items.forEach(function (name) {
        var chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.setAttribute("data-token", name);
        chip.textContent = name;
        chip.addEventListener("mousedown", function (e) { e.preventDefault(); });
        chip.addEventListener("click", function () {
          insertToken(card, (nfMode ? "!" : "") + name);
        });
        palette.appendChild(chip);
      });
    });

    var ops = [
      { label: "ET (.)", value: "." },
      { label: "OU (+)", value: "+" },
      { label: "(", value: "(" },
      { label: ")", value: ")" }
    ];
    var opsLabel = document.createElement("span");
    opsLabel.className = "palette-label";
    opsLabel.textContent = "Opérateurs :";
    palette.appendChild(opsLabel);
    ops.forEach(function (op) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip op";
      chip.textContent = op.label;
      chip.addEventListener("mousedown", function (e) { e.preventDefault(); });
      chip.addEventListener("click", function () { insertToken(card, op.value); });
      palette.appendChild(chip);
    });

    var nf = document.createElement("button");
    nf.type = "button";
    nf.className = "chip nf-toggle" + (nfMode ? " active" : "");
    nf.setAttribute("data-nf", "1");
    nf.textContent = "NF";
    nf.title = "Insérer le prochain contact en contact repos";
    nf.addEventListener("mousedown", function (e) { e.preventDefault(); });
    nf.addEventListener("click", function () {
      nfMode = !nfMode;
      document.querySelectorAll(".chip.nf-toggle").forEach(function (button) {
        button.classList.toggle("active", nfMode);
      });
      var status = card.querySelector(".expr-status");
      if (status) validateExpression(card.querySelector(".expr-input"), status, card.querySelector(".expr-input").value);
    });
    palette.insertBefore(nf, palette.children[1] || null);

    var back = document.createElement("button");
    back.type = "button";
    back.className = "chip danger";
    back.textContent = "⌫";
    back.title = "Effacer le caractère précédent";
    back.addEventListener("mousedown", function (e) { e.preventDefault(); });
    back.addEventListener("click", function () {
      var input = activeExprInput && card.contains(activeExprInput) ? activeExprInput : card.querySelector(".expr-input");
      if (!input) return;
      var pos = input.selectionStart == null ? input.value.length : input.selectionStart;
      var end = input.selectionEnd == null ? pos : input.selectionEnd;
      if (pos === end && pos > 0) pos--;
      input.value = input.value.slice(0, pos) + input.value.slice(end);
      input._selStart = pos;
      input._selEnd = pos;
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch (e) { }
      var ev = document.createEvent("Event");
      ev.initEvent("input", true, true);
      input.dispatchEvent(ev);
    });
    palette.appendChild(back);

    var clear = document.createElement("button");
    clear.type = "button";
    clear.className = "chip danger";
    clear.textContent = "C";
    clear.title = "Vider l'expression";
    clear.addEventListener("mousedown", function (e) { e.preventDefault(); });
    clear.addEventListener("click", function () {
      var input = card.querySelector(".expr-input");
      input.value = "";
      input._selStart = 0;
      input._selEnd = 0;
      input.focus();
      var ev = document.createEvent("Event");
      ev.initEvent("input", true, true);
      input.dispatchEvent(ev);
    });
    palette.appendChild(clear);
  }

  function buildRungCard(rung, index) {
    var card = document.createElement("div");
    card.className = "rung-card";
    card.setAttribute("data-rung", String(index));

    var coilOptions = "";
    [["Sorties", S.OUTPUTS], ["Mémoires", S.MEMORIES], ["Minuteries", S.TIMERS]].forEach(function (group) {
      coilOptions += '<optgroup label="' + group[0] + '">';
      group[1].forEach(function (name) {
        coilOptions += '<option value="' + name + '"' + (name === rung.coil ? " selected" : "") + ">" + name + "</option>";
      });
      coilOptions += "</optgroup>";
    });

    card.innerHTML =
      '<div class="rung-card-head">' +
        '<span class="rung-index">Rangée ' + (index + 1) + '<small>condition → bobine</small></span>' +
        '<button type="button" class="btn tiny danger" data-delete-rung="' + index + '">Supprimer</button>' +
      "</div>" +
      '<div class="rung-grid">' +
        '<div class="field">' +
          '<label>Condition (contacts)</label>' +
          '<input class="expr-input" type="text" spellcheck="false" autocomplete="off" value="' + esc(rung.expr) + '" aria-label="Expression de la rangée ' + (index + 1) + '">' +
          '<div class="expr-status"></div>' +
        "</div>" +
        '<div class="coil-grid">' +
          '<div class="field"><label>Bobine</label><select class="coil-select">' + coilOptions + "</select></div>" +
          '<div class="field"><label>Type</label><select class="type-select">' +
            '<option value="normal"' + (rung.type === "normal" ? " selected" : "") + ">Bobine</option>" +
            '<option value="set"' + (rung.type === "set" ? " selected" : "") + ">Set (S)</option>" +
            '<option value="reset"' + (rung.type === "reset" ? " selected" : "") + ">Reset (R)</option>" +
          "</select></div>" +
          '<div class="field preset-field"><label>Durée</label><span><input type="number" class="preset-input" min="0.1" max="60" step="0.1" value="' + esc(rung.preset) + '"><span class="unit">s</span></span></div>' +
        "</div>" +
      "</div>" +
      '<div class="palette"></div>';

    var input = card.querySelector(".expr-input");
    var status = card.querySelector(".expr-status");
    var coilSelect = card.querySelector(".coil-select");
    var typeSelect = card.querySelector(".type-select");
    var presetInput = card.querySelector(".preset-input");

    input.addEventListener("focus", function () { activeExprInput = input; });
    input.addEventListener("select", function () {
      input._selStart = input.selectionStart;
      input._selEnd = input.selectionEnd;
    });
    input.addEventListener("keyup", function () {
      input._selStart = input.selectionStart;
      input._selEnd = input.selectionEnd;
    });
    input.addEventListener("click", function () {
      input._selStart = input.selectionStart;
      input._selEnd = input.selectionEnd;
    });
    input.addEventListener("blur", function () {
      input._selStart = input.selectionStart;
      input._selEnd = input.selectionEnd;
    });
    input.addEventListener("input", function () {
      rung.expr = input.value;
      program[index].expr = input.value;
      markCustom();
      syncProgram(true);
      validateExpression(input, status, input.value);
    });

    coilSelect.addEventListener("change", function () {
      rung.coil = coilSelect.value;
      program[index].coil = coilSelect.value;
      if (rung.coil.charAt(0) === "T") {
        rung.type = "normal";
        program[index].type = "normal";
      }
      markCustom();
      updateRungVisual(card, rung);
      syncProgram(true);
    });

    typeSelect.addEventListener("change", function () {
      rung.type = typeSelect.value;
      program[index].type = typeSelect.value;
      markCustom();
      syncProgram(true);
    });

    presetInput.addEventListener("input", function () {
      var value = parseFloat(presetInput.value);
      if (!isFinite(value) || value < 0.1) value = 0.1;
      if (value > 60) value = 60;
      rung.preset = value;
      program[index].preset = value;
      markCustom();
      syncProgram(true);
    });

    card.querySelector("[data-delete-rung]").addEventListener("click", function () {
      program.splice(index, 1);
      markCustom();
      sim.setProgram(program, true);
      lastSignature = "";
      renderEditor();
      renderSchematic(true);
      saveProgram();
    });

    makePalette(card);
    updateRungVisual(card, rung);
    validateExpression(input, status, rung.expr);
    return card;
  }

  function renderEditor() {
    rungList.innerHTML = "";
    activeExprInput = null;
    if (!program.length) {
      var empty = document.createElement("div");
      empty.className = "card help-card";
      empty.innerHTML = "<h2>Aucune rangée</h2><p>Cliquez sur <strong>+ Rangée</strong> pour construire votre premier programme ladder.</p>";
      rungList.appendChild(empty);
      return;
    }
    program.forEach(function (rung, index) {
      rungList.appendChild(buildRungCard(rung, index));
    });
  }

  function addRung() {
    program.push({ expr: "I1", coil: "Q1", type: "normal", preset: 2 });
    markCustom();
    sim.setProgram(program, true);
    lastSignature = "";
    renderEditor();
    renderSchematic(true);
    saveProgram();
    var cards = rungList.querySelectorAll(".rung-card");
    if (cards.length) {
      var last = cards[cards.length - 1];
      last.scrollIntoView({ behavior: "smooth", block: "nearest" });
      var input = last.querySelector(".expr-input");
      if (input) { input.focus(); input.select(); }
    }
  }

  function renderSchematic(force) {
    var signature = sim.inputBits() + "|" + sim.outputBits() + "|" + memoryBits() + "|" + timerDoneBits();
    if (!force && signature === lastSignature) return;
    lastSignature = signature;
    ladderContainer.innerHTML = S.Ladder.renderSvg(program, sim.stateForLadder());
  }

  function memoryBits() {
    var out = "";
    for (var i = 0; i < S.MEMORIES.length; i++) out += sim.memories[S.MEMORIES[i]] ? "1" : "0";
    return out;
  }

  function timerDoneBits() {
    var out = "";
    for (var i = 0; i < S.TIMERS.length; i++) out += sim.timers[S.TIMERS[i]].done ? "1" : "0";
    return out;
  }

  /* ============================== MISE À JOUR ============================== */
  function updateDynamic(force) {
    var i, name, value;

    for (i = 0; i < S.INPUTS.length; i++) {
      name = S.INPUTS[i];
      var button = inputGrid.querySelector('[data-input="' + name + '"]');
      if (!button) continue;
      var on = !!sim.inputs[name];
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      value = button.querySelector(".io-value");
      if (value) value.textContent = on ? "1" : "0";
    }

    for (i = 0; i < S.OUTPUTS.length; i++) {
      name = S.OUTPUTS[i];
      var row = outputList.querySelector('[data-output="' + name + '"]');
      if (!row) continue;
      var onQ = !!sim.outputs[name];
      row.classList.toggle("active", onQ);
      value = row.querySelector(".io-value");
      if (value) value.textContent = onQ ? "ON" : "OFF";
    }

    for (i = 0; i < S.MEMORIES.length; i++) {
      name = S.MEMORIES[i];
      var mem = memoryGrid.querySelector('[data-memory="' + name + '"]');
      if (mem) mem.classList.toggle("active", !!sim.memories[name]);
    }

    for (i = 0; i < S.TIMERS.length; i++) {
      name = S.TIMERS[i];
      var timer = sim.timers[name];
      var card = timerList.querySelector('[data-timer="' + name + '"]');
      if (!card) continue;
      card.classList.toggle("done", timer.done);
      var text = card.querySelector(".timer-value");
      if (text) text.textContent = formatSec(timer.value) + " / " + formatSec(timer.preset) + " s";
      var fill = card.querySelector(".progress-fill");
      if (fill) {
        var ratio = timer.preset > 0 ? timer.value / timer.preset : 0;
        fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + "%";
      }
    }

    document.getElementById("screen-run").textContent = "RUN " + formatRun(sim.elapsed);
    document.getElementById("screen-i").textContent = sim.inputBits();
    document.getElementById("screen-q").textContent = sim.outputBits();
    document.getElementById("screen-timers").textContent =
      "T1: " + formatSec(sim.timers.T1.value) + "  T2: " + formatSec(sim.timers.T2.value);

    if (currentExerciseId && !exerciseCompleted && sim.checkExercise(currentExerciseId)) {
      exerciseCompleted = true;
      var ex = S.findExercise(currentExerciseId);
      addLog("·", "Exercice " + (ex ? ex.number : "") + " validé : " + (ex ? ex.title : "") + ".");
      updateBanner();
      renderExercises();
    }

    renderSchematic(force === true);
  }

  function tick() {
    var now = performance.now();
    var dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.02;
    sim.tick(dt);
    var events = sim.drainEvents();
    for (var i = 0; i < events.length; i++) addLog(events[i].kind, events[i].text);
    updateDynamic(false);
  }

  /* ============================== ONGLETS ============================== */
  function switchTab(name) {
    document.querySelectorAll(".tab").forEach(function (tab) {
      var active = tab.getAttribute("data-tab") === name;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-content").forEach(function (panel) {
      panel.classList.toggle("hidden", panel.id !== "tab-" + name);
    });
    if (name === "programme") renderSchematic(true);
    if (name === "exercices") renderExercises();
  }

  /* ============================== PERSISTANCE ============================== */
  function saveProgram() {
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(function () {
      try {
        localStorage.setItem(S.STORAGE_KEY, JSON.stringify({
          exampleId: currentExampleId,
          rungs: program
        }));
      } catch (e) { }
    }, 220);
  }

  function loadSaved() {
    try {
      var raw = localStorage.getItem(S.STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.rungs) || !data.rungs.length) return null;
      var cleaned = data.rungs.map(normalizeRung);
      return { exampleId: data.exampleId || "custom", rungs: cleaned };
    } catch (e) {
      return null;
    }
  }

  function restoreSaved() {
    var saved = loadSaved();
    if (!saved) return false;
    program = saved.rungs;
    currentExampleId = S.findExample(saved.exampleId) ? saved.exampleId : "custom";
    sim.setProgram(program, false);
    sim.setExercise(null);
    lastSignature = "";
    renderEditor();
    renderSchematic(true);
    updateDynamic(true);
    setExampleSelect(currentExampleId);
    var restored = S.findExample(currentExampleId);
    addLog("·", "Dernier programme restauré : " + (restored ? restored.name : "programme personnalisé") + ".");
    return true;
  }

  /* ============================== INITIALISATION ============================== */
  function bindStaticEvents() {
    document.querySelectorAll(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () { switchTab(tab.getAttribute("data-tab")); });
    });

    document.getElementById("btn-all-off").addEventListener("click", function () {
      sim.allInputsOff();
      updateDynamic(true);
    });

    impulseButton.addEventListener("click", function () {
      sim.pulseInput(impulseSelect.value, 420);
      updateDynamic(true);
    });

    document.getElementById("btn-reset").addEventListener("click", function () {
      sim.reset();
      sim.setExercise(currentExerciseId);
      exerciseCompleted = false;
      updateBanner();
      renderExercises();
      updateDynamic(true);
    });

    document.getElementById("btn-add-rung").addEventListener("click", addRung);

    document.getElementById("btn-clear-log").addEventListener("click", function () {
      journal.innerHTML = "";
      addLog("·", "Journal effacé.");
    });

    exerciseBanner.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) return;
      var action = target.getAttribute("data-action");
      if (action === "close") {
        currentExerciseId = null;
        exerciseCompleted = false;
        updateBanner();
        renderExercises();
        saveProgram();
      } else if (action === "next") {
        nextExercise();
      }
    });

    exerciseList.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || !target.getAttribute) return;
      var id = target.getAttribute("data-load-exercise");
      if (id) loadExercise(id);
    });

    document.addEventListener("visibilitychange", function () {
      lastTick = performance.now();
    });
  }

  function init() {
    buildInputs();
    buildOutputs();
    buildMemories();
    buildTimers();
    buildImpulseSelect();
    buildExampleSelect();
    bindStaticEvents();
    renderExercises();
    updateBanner();

    if (!restoreSaved()) {
      loadProgram(S.DEFAULT_EXAMPLE, { keepExercise: false });
    }

    addLog("·", "Simulateur prêt — " + programTitle() + ". Les minuteries avancent sans déplacer la souris.");
    lastTick = performance.now();
    setInterval(tick, 20);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
