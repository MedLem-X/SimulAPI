/* =====================================================================
   SimulAPI 2.0 — moteur d'expressions ladder
   ---------------------------------------------------------------------
   Syntaxe acceptée :
     I1, Q1, M1, T1 ...   contacts travail (NO)
     !I1, /I1, ~I1        contacts repos (NF)
     .  *  &              ET  (série)
     +  |                 OU  (parallèle)
     ( )                  parenthèses
     0 1                  constantes
   Exemples : I1.I2 + I3.I4      (I1 + Q1).!I2      (I1+I2).(I3+I4)
   ===================================================================== */
(function () {
  "use strict";

  var S = window.SimulAPI = window.SimulAPI || {};

  var CONTACT_RE = /^(I[1-8]|Q[1-4]|M[1-4]|T[1-2])$/;

  function ParseError(message) {
    this.name = "ParseError";
    this.message = message;
  }
  ParseError.prototype = Object.create(Error.prototype);

  function tokenize(source) {
    var tokens = [];
    var text = String(source == null ? "" : source);
    var i = 0;
    while (i < text.length) {
      var c = text.charAt(i);
      if (/\s/.test(c)) { i++; continue; }
      if (c === "." || c === "*" || c === "&") { tokens.push({ t: "and", p: i }); i++; continue; }
      if (c === "+" || c === "|") { tokens.push({ t: "or", p: i }); i++; continue; }
      if (c === "!" || c === "~" || c === "/") { tokens.push({ t: "not", p: i }); i++; continue; }
      if (c === "(") { tokens.push({ t: "(", p: i }); i++; continue; }
      if (c === ")") { tokens.push({ t: ")", p: i }); i++; continue; }
      if (c === "0" || c === "1") { tokens.push({ t: "const", v: c === "1", p: i }); i++; continue; }
      if (/[A-Za-z]/.test(c)) {
        var start = i;
        while (i < text.length && /[A-Za-z0-9_]/.test(text.charAt(i))) i++;
        var word = text.slice(start, i).toUpperCase();
        if (!CONTACT_RE.test(word)) {
          throw new ParseError("Contact inconnu « " + text.slice(start, i) + " » (utilisez I1..I8, Q1..Q4, M1..M4 ou T1..T2).");
        }
        tokens.push({ t: "id", v: word, p: start });
        continue;
      }
      throw new ParseError("Caractère inattendu « " + c + " » à la position " + (i + 1) + ".");
    }
    return tokens;
  }

  function parse(source) {
    var tokens = tokenize(source);
    var pos = 0;

    function peek() { return tokens[pos] || null; }
    function eat(type) {
      var tok = peek();
      if (tok && tok.t === type) { pos++; return tok; }
      return null;
    }
    function expect(type, label) {
      var tok = eat(type);
      if (!tok) throw new ParseError("Expression incomplète : " + label + " attendu.");
      return tok;
    }
    function startsPrimary(tok) {
      return !!tok && (tok.t === "id" || tok.t === "const" || tok.t === "not" || tok.t === "(");
    }

    function parseOr() {
      var left = parseAnd();
      while (peek() && peek().t === "or") {
        pos++;
        left = { type: "or", left: left, right: parseAnd() };
      }
      return left;
    }

    function parseAnd() {
      var left = parseUnary();
      while (true) {
        var tok = peek();
        if (tok && tok.t === "and") {
          pos++;
          left = { type: "and", left: left, right: parseUnary() };
        } else if (startsPrimary(tok)) {
          // ET implicite : "I1 I2" vaut "I1.I2"
          left = { type: "and", left: left, right: parseUnary() };
        } else {
          break;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().t === "not") {
        pos++;
        return { type: "not", child: parseUnary() };
      }
      return parsePrimary();
    }

    function parsePrimary() {
      var tok = peek();
      if (!tok) throw new ParseError("Expression vide ou incomplète.");
      if (tok.t === "(") {
        pos++;
        var inner = parseOr();
        expect(")", "« ) »");
        return inner;
      }
      if (tok.t === "id") {
        pos++;
        return { type: "contact", name: tok.v, neg: false };
      }
      if (tok.t === "const") {
        pos++;
        return { type: "const", value: tok.v };
      }
      if (tok.t === "or" || tok.t === "and") {
        throw new ParseError("Opérateur « " + (tok.t === "or" ? "+" : ".") + " » sans opérande.");
      }
      throw new ParseError("Élément inattendu dans l'expression.");
    }

    if (!tokens.length) throw new ParseError("Expression vide.");
    var ast = parseOr();
    if (pos < tokens.length) {
      var extra = tokens[pos];
      throw new ParseError("Élément inattendu « " + (extra.v || extra.t) + " » après la fin de l'expression.");
    }
    return normalizeNot(ast);
  }

  function normalizeNot(node) {
    if (!node) return node;
    if (node.type === "not") {
      var child = normalizeNot(node.child);
      if (child.type === "contact") {
        return { type: "contact", name: child.name, neg: !child.neg };
      }
      if (child.type === "const") {
        return { type: "const", value: !child.value };
      }
      if (child.type === "not") {
        return normalizeNot(child.child);
      }
      if (child.type === "and") {
        return { type: "or", left: normalizeNot({ type: "not", child: child.left }), right: normalizeNot({ type: "not", child: child.right }) };
      }
      if (child.type === "or") {
        return { type: "and", left: normalizeNot({ type: "not", child: child.left }), right: normalizeNot({ type: "not", child: child.right }) };
      }
    }
    if (node.type === "and" || node.type === "or") {
      return { type: node.type, left: normalizeNot(node.left), right: normalizeNot(node.right) };
    }
    return node;
  }

  function signal(name, state) {
    if (!state) return false;
    if (name.charAt(0) === "I") return !!(state.inputs && state.inputs[name]);
    if (name.charAt(0) === "Q") return !!(state.outputs && state.outputs[name]);
    if (name.charAt(0) === "M") return !!(state.memories && state.memories[name]);
    if (name.charAt(0) === "T") return !!(state.timers && state.timers[name] && state.timers[name].done);
    return false;
  }

  function evaluate(node, state) {
    if (!node) return false;
    if (node.type === "contact") {
      var v = signal(node.name, state);
      return node.neg ? !v : v;
    }
    if (node.type === "const") return !!node.value;
    if (node.type === "and") return evaluate(node.left, state) && evaluate(node.right, state);
    if (node.type === "or") return evaluate(node.left, state) || evaluate(node.right, state);
    return false;
  }

  function contactsOf(node, result) {
    result = result || [];
    if (!node) return result;
    if (node.type === "contact") result.push(node);
    else if (node.type === "and" || node.type === "or") {
      contactsOf(node.left, result);
      contactsOf(node.right, result);
    }
    return result;
  }

  /* ------------------------------------------------------------------
     Rendu du schéma ladder en SVG
     ------------------------------------------------------------------ */
  var CONTACT_W = 80;
  var CONTACT_H = 34;
  var AND_GAP = 16;
  var OR_GAP = 20;
  var COIL_W = 68;

  function layout(node) {
    if (!node) return { w: 30, h: CONTACT_H };
    if (node.type === "contact") return { w: CONTACT_W, h: CONTACT_H };
    if (node.type === "const") return { w: 46, h: CONTACT_H };
    if (node.type === "and") {
      var l = layout(node.left);
      var r = layout(node.right);
      return { w: l.w + AND_GAP + r.w, h: Math.max(l.h, r.h) };
    }
    var lo = layout(node.left);
    var ro = layout(node.right);
    return { w: Math.max(lo.w, ro.w), h: lo.h + OR_GAP + ro.h };
  }

  function esc(text) {
    return String(text).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function liveClass(active) {
    return active ? " live" : "";
  }

  function svgLine(x1, y1, x2, y2, active) {
    return '<line class="wire' + liveClass(active) + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
  }

  function drawNode(node, x, cy, live, state, out) {
    if (node.type === "contact") {
      var passes = signal(node.name, state);
      if (node.neg) passes = !passes;
      var liveOut = live && passes;
      var mid = x + CONTACT_W / 2;
      var leftPlate = mid - 12;
      var rightPlate = mid + 12;
      out.push(svgLine(x, cy, leftPlate, cy, live));
      out.push('<line class="contact-bar' + liveClass(liveOut) + '" x1="' + leftPlate + '" y1="' + (cy - 12) + '" x2="' + leftPlate + '" y2="' + (cy + 12) + '"/>');
      out.push('<line class="contact-bar' + liveClass(liveOut) + '" x1="' + rightPlate + '" y1="' + (cy - 12) + '" x2="' + rightPlate + '" y2="' + (cy + 12) + '"/>');
      if (node.neg) {
        out.push('<line class="contact-nc' + liveClass(liveOut) + '" x1="' + (leftPlate + 1) + '" y1="' + (cy + 11) + '" x2="' + (rightPlate - 1) + '" y2="' + (cy - 11) + '"/>');
      }
      out.push(svgLine(rightPlate, cy, x + CONTACT_W, cy, liveOut));
      out.push('<text class="contact-label" x="' + mid + '" y="' + (cy - 15) + '" text-anchor="middle">' + esc(node.name) + '</text>');
      if (node.neg) out.push('<text class="contact-nf" x="' + (mid + 20) + '" y="' + (cy - 15) + '" text-anchor="middle">NF</text>');
      return { out: liveOut, end: x + CONTACT_W };
    }

    if (node.type === "const") {
      var w = 46;
      if (node.value) {
        out.push(svgLine(x, cy, x + w, cy, live));
        out.push('<text class="contact-label" x="' + (x + w / 2) + '" y="' + (cy - 15) + '" text-anchor="middle">1</text>');
        return { out: live, end: x + w };
      }
      out.push(svgLine(x, cy, x + w / 2 - 8, cy, live));
      out.push(svgLine(x + w / 2 + 8, cy, x + w, cy, false));
      out.push('<text class="contact-label" x="' + (x + w / 2) + '" y="' + (cy - 15) + '" text-anchor="middle">0</text>');
      return { out: false, end: x + w };
    }

    if (node.type === "and") {
      var leftBox = layout(node.left);
      var left = drawNode(node.left, x, cy, live, state, out);
      out.push(svgLine(left.end, cy, left.end + AND_GAP, cy, left.out));
      var right = drawNode(node.right, left.end + AND_GAP, cy, left.out, state, out);
      return { out: right.out, end: right.end };
    }

    // OU : deux branches empilées, reliées par deux bus verticaux.
    var lb = layout(node.left);
    var rb = layout(node.right);
    var totalH = lb.h + OR_GAP + rb.h;
    var top = cy - totalH / 2;
    var cy1 = top + lb.h / 2;
    var cy2 = top + lb.h + OR_GAP + rb.h / 2;
    var width = Math.max(lb.w, rb.w);

    out.push('<line class="wire' + liveClass(live) + '" x1="' + x + '" y1="' + cy1 + '" x2="' + x + '" y2="' + cy2 + '"/>');
    var a = drawNode(node.left, x, cy1, live, state, out);
    var b = drawNode(node.right, x, cy2, live, state, out);
    out.push(svgLine(a.end, cy1, x + width, cy1, a.out));
    out.push(svgLine(b.end, cy2, x + width, cy2, b.out));
    var resultLive = a.out || b.out;
    out.push('<line class="wire' + liveClass(resultLive) + '" x1="' + (x + width) + '" y1="' + cy1 + '" x2="' + (x + width) + '" y2="' + cy2 + '"/>');
    return { out: resultLive, end: x + width };
  }

  function drawCoil(x, cy, target, type, preset, active) {
    var out = [];
    var label = target;
    var sub = "";
    if (type === "set") sub = "SET";
    else if (type === "reset") sub = "RESET";
    else if (target.charAt(0) === "T") sub = Number(preset || 2).toFixed(1) + " s";

    // Symbole ( Q1 ) : les parenthèses s'ouvrent vers l'extérieur de la bobine.
    var arcTop = 16;
    var leftEnd = x + 22;
    var rightEnd = x + COIL_W - 22;
    var leftMid = x + 13;
    var rightMid = x + COIL_W - 13;

    out.push(svgLine(x, cy, leftMid, cy, active));
    out.push('<path class="coil-arc' + liveClass(active) + '" d="M ' + leftEnd + ' ' + (cy - arcTop) + ' Q ' + (x + 4) + ' ' + cy + ' ' + leftEnd + ' ' + (cy + arcTop) + '"/>');
    out.push('<path class="coil-arc' + liveClass(active) + '" d="M ' + rightEnd + ' ' + (cy - arcTop) + ' Q ' + (x + COIL_W - 4) + ' ' + cy + ' ' + rightEnd + ' ' + (cy + arcTop) + '"/>');
    out.push(svgLine(rightMid, cy, x + COIL_W, cy, active));
    out.push('<text class="coil-label' + liveClass(active) + '" x="' + (x + COIL_W / 2) + '" y="' + (cy + 4) + '" text-anchor="middle">' + esc(label) + '</text>');
    if (sub) {
      out.push('<text class="coil-sub' + liveClass(active) + '" x="' + (x + COIL_W / 2) + '" y="' + (cy + 25) + '" text-anchor="middle">' + esc(sub) + '</text>');
    }
    return out.join("");
  }

  function renderSvg(rungs, state) {
    var safeRungs = Array.isArray(rungs) ? rungs : [];
    var parsed = [];
    var maxExprW = 240;
    var i;

    for (i = 0; i < safeRungs.length; i++) {
      var rung = safeRungs[i] || {};
      var item = {
        expr: String(rung.expr == null ? "" : rung.expr),
        coil: String(rung.coil || "Q1"),
        type: String(rung.type || "normal"),
        preset: Number(rung.preset || 2),
        ast: null,
        error: null
      };
      try {
        item.ast = parse(item.expr);
        item.layout = layout(item.ast);
        if (item.layout.w > maxExprW) maxExprW = item.layout.w;
      } catch (err) {
        item.error = err.message || "Expression invalide.";
      }
      parsed.push(item);
    }

    var width = Math.max(680, 66 + maxExprW + 46 + COIL_W + 78);
    var paddingTop = 22;
    var paddingBottom = 22;
    var rows = [];
    var y = paddingTop;

    for (i = 0; i < parsed.length; i++) {
      var p = parsed[i];
      var rowH = p.layout ? Math.max(86, p.layout.h + 48) : 86;
      rows.push({ item: p, y: y, h: rowH, cy: y + rowH / 2 });
      y += rowH;
    }

    var height = Math.max(160, y + paddingBottom);
    var leftRail = 22;
    var rightRail = width - 22;
    var exprX = 64;
    var coilX = rightRail - COIL_W - 20;
    var out = [];
    out.push('<svg class="ladder-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Schéma ladder du programme">');
    out.push('<line class="rail" x1="' + leftRail + '" y1="10" x2="' + leftRail + '" y2="' + (height - 10) + '"/>');
    out.push('<line class="rail" x1="' + rightRail + '" y1="10" x2="' + rightRail + '" y2="' + (height - 10) + '"/>');

    if (!parsed.length) {
      out.push('<text class="empty-svg" x="' + (width / 2) + '" y="' + (height / 2) + '" text-anchor="middle">Aucune rangée — ajoutez une rangée pour commencer.</text>');
    }

    for (i = 0; i < rows.length; i++) {
      var row = rows[i];
      var r = row.item;
      var cy = row.cy;
      out.push('<text class="rung-tag" x="4" y="' + (cy + 4) + '">R' + (i + 1) + '</text>');

      if (r.error) {
        out.push(svgLine(leftRail, cy, rightRail, cy, false));
        out.push('<text class="rung-error" x="' + (leftRail + 16) + '" y="' + (cy - 8) + '">⚠ ' + esc(r.error) + '</text>');
        continue;
      }

      var exprLive = evaluate(r.ast, state);
      out.push(svgLine(leftRail, cy, exprX, cy, true));
      var drawn = drawNode(r.ast, exprX, cy, true, state, out);
      out.push(svgLine(drawn.end, cy, coilX, cy, drawn.out));
      out.push(drawCoil(coilX, cy, r.coil, r.type, r.preset, drawn.out));
      out.push(svgLine(coilX + COIL_W, cy, rightRail, cy, drawn.out));
    }

    out.push('</svg>');
    return out.join("");
  }

  function describe(node) {
    if (!node) return "0";
    if (node.type === "contact") return (node.neg ? "!" : "") + node.name;
    if (node.type === "const") return node.value ? "1" : "0";
    if (node.type === "and") return "(" + describe(node.left) + "." + describe(node.right) + ")";
    if (node.type === "or") return "(" + describe(node.left) + "+" + describe(node.right) + ")";
    return "0";
  }

  S.Ladder = {
    ParseError: ParseError,
    parse: parse,
    evaluate: evaluate,
    contactsOf: contactsOf,
    signal: signal,
    renderSvg: renderSvg,
    describe: describe,
    CONTACT_RE: CONTACT_RE
  };
})();
