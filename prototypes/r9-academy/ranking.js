// Weak-topic ranking for Academy (R9). Throwaway prototype (D-024): it exists to check the
// worked examples in research/R9-academy.md and to run on real papers during the timing test.
// It is not Entelechy's code and does not choose a stack.
//
// Every rule and constant is described in research/R9-academy.md, section "The ranking".

var ENTELECHY_RANKING = (function () {
  var DEFAULTS = {
    conditionWeight: { timed: 1.0, untimed: 0.7, help: 0.4, unknown: 0.7 },
    halfLifeDays: 60,         // a paper from 60 days ago counts half
    unknownDateAgeDays: 120,  // an old paper with no date counts as four months old
    repeatFactor: 0.5,        // nth repeat of a paper counts 0.5^n
    splitEvidence: 0.8,       // a part with two topics counts 0.8 as evidence for each
    minWeightedMarks: 5,      // below this a topic has "not enough evidence"
    minPapers: 2,             // ...or if its evidence comes from fewer distinct papers
    priorMarks: 5,            // adjusted share = (lost + 5 x average) / (available + 5)
    weakAt: 0.35,             // adjusted share lost at or above this: weak
    strongAt: 0.15,           // at or below this: strong
  };

  function daysBetween(a, b) {
    return (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000;
  }

  function round(x, dp) {
    var f = Math.pow(10, dp === undefined ? 2 : dp);
    return Math.round(x * f) / f;
  }

  // Weight of one attempt, with the reasons, so every number can be explained.
  function attemptWeight(attempt, repeatNumber, today, o) {
    var c = o.conditionWeight[attempt.condition || "unknown"];
    if (c === undefined) c = o.conditionWeight.unknown;
    var age = attempt.date ? Math.max(0, daysBetween(attempt.date, today)) : o.unknownDateAgeDays;
    var r = Math.pow(0.5, age / o.halfLifeDays);
    var p = Math.pow(o.repeatFactor, repeatNumber);
    return { weight: c * r * p, condition: c, recency: r, repeat: p, ageDays: age, repeatNumber: repeatNumber };
  }

  // Order sittings of each paper to find repeats: undated (old) sittings first, then by date,
  // then by the order they were logged.
  function repeatNumbers(attempts) {
    var byPaper = {};
    attempts.forEach(function (a, i) {
      (byPaper[a.paperId] = byPaper[a.paperId] || []).push({ a: a, i: i });
    });
    var n = {};
    Object.keys(byPaper).forEach(function (pid) {
      byPaper[pid]
        .sort(function (x, y) {
          var dx = x.a.date || "", dy = y.a.date || "";
          return dx < dy ? -1 : dx > dy ? 1 : x.i - y.i;
        })
        .forEach(function (e, k) { n[e.a.id] = k; });
    });
    return n;
  }

  function rank(spec, papers, attempts, today, opts) {
    var o = Object.assign({}, DEFAULTS, opts || {});
    var paperById = {};
    papers.forEach(function (p) { paperById[p.id] = p; });
    var titles = {};
    spec.topics.forEach(function (t) { titles[t[0]] = t[1]; });

    var stats = {};
    function S(code) {
      return stats[code] || (stats[code] = {
        code: code, title: titles[code] || "(unknown topic)",
        rawAvailable: 0, rawLost: 0, parts: 0, splitParts: 0, papers: {}, repeatsUsed: 0,
        wAvailable: 0, wLost: 0, lastEvidence: null,
      });
    }

    // 1. Evidence from attempts.
    var reps = repeatNumbers(attempts);
    var explainAttempts = [];
    attempts.forEach(function (att) {
      var paper = paperById[att.paperId];
      if (!paper) return;
      var w = attemptWeight(att, reps[att.id], today, o);
      explainAttempts.push({ id: att.id, paper: paper.name, date: att.date, condition: att.condition || "unknown",
        weight: round(w.weight, 3), conditionWeight: w.condition, recencyWeight: round(w.recency, 3),
        repeatWeight: w.repeat, repeatNumber: w.repeatNumber });
      paper.parts.forEach(function (part) {
        var scored = att.results ? att.results[part.label] : undefined;
        if (scored === undefined || scored === null || scored === "skip") return; // skipped: left out (D-033)
        var k = part.topics.length;
        var e = k > 1 ? o.splitEvidence : 1;
        part.topics.forEach(function (code) {
          var s = S(code);
          var avail = part.marks / k, lost = (part.marks - scored) / k; // marks conserved (D-028)
          s.rawAvailable += avail;
          s.rawLost += lost;
          s.parts += 1;
          if (k > 1) s.splitParts += 1;
          s.papers[paper.id] = true;
          if (w.repeatNumber > 0) s.repeatsUsed += 1;
          s.wAvailable += w.weight * e * avail;
          s.wLost += w.weight * e * lost;
          if (att.date && (!s.lastEvidence || att.date > s.lastEvidence)) s.lastEvidence = att.date;
        });
      });
    });

    // 2. How many marks a topic is worth in one full set of papers (one of each component),
    //    from the mappings of distinct papers. A property of the papers, not of Dan.
    var perComponent = {};
    papers.forEach(function (p) {
      var c = perComponent[p.component] || (perComponent[p.component] = { papers: 0, marks: {} });
      c.papers += 1;
      p.parts.forEach(function (part) {
        part.topics.forEach(function (code) {
          c.marks[code] = (c.marks[code] || 0) + part.marks / part.topics.length;
        });
      });
    });
    function marksPerSet(code) {
      var total = 0;
      Object.keys(perComponent).forEach(function (cid) {
        var c = perComponent[cid];
        total += (c.marks[code] || 0) / c.papers;
      });
      return total;
    }

    // 3. Subject average, adjusted shares, labels, order.
    var sumA = 0, sumL = 0;
    Object.keys(stats).forEach(function (k) { sumA += stats[k].wAvailable; sumL += stats[k].wLost; });
    var average = sumA > 0 ? sumL / sumA : 0;

    var ranked = [], strong = [], notEnough = [], untested = [];
    spec.topics.forEach(function (t) {
      var code = t[0];
      var s = stats[code];
      if (!s) {
        untested.push({ code: code, title: t[1], marksPerSet: round(marksPerSet(code), 1) });
        return;
      }
      var nPapers = Object.keys(s.papers).length;
      var adjusted = (s.wLost + o.priorMarks * average) / (s.wAvailable + o.priorMarks);
      var row = {
        code: code, title: s.title,
        rawAvailable: round(s.rawAvailable, 1), rawLost: round(s.rawLost, 1),
        rawShare: s.rawAvailable > 0 ? round(s.rawLost / s.rawAvailable, 3) : null,
        parts: s.parts, splitParts: s.splitParts, papers: nPapers, repeatsUsed: s.repeatsUsed,
        weightedAvailable: round(s.wAvailable, 2), weightedLost: round(s.wLost, 2),
        adjustedShare: round(adjusted, 3),
        marksPerSet: round(marksPerSet(code), 1),
        estimate: s.splitParts > 0,
        lastEvidence: s.lastEvidence,
      };
      var rev = spec.lastRevised && spec.lastRevised[code];
      row.revisedSince = !!(rev && s.lastEvidence && rev > s.lastEvidence);
      if (s.wAvailable < o.minWeightedMarks || nPapers < o.minPapers) {
        row.label = "not enough evidence";
        notEnough.push(row);
        return;
      }
      row.atStake = round(adjusted * marksPerSet(code), 2);
      row.label = adjusted >= o.weakAt ? "weak" : adjusted <= o.strongAt ? "strong" : "";
      (row.label === "strong" ? strong : ranked).push(row);
    });

    ranked.sort(function (a, b) {
      return b.atStake - a.atStake || b.adjustedShare - a.adjustedShare || (a.code < b.code ? -1 : 1);
    });
    strong.sort(function (a, b) { return a.adjustedShare - b.adjustedShare || (a.code < b.code ? -1 : 1); });
    notEnough.sort(function (a, b) { return b.marksPerSet - a.marksPerSet || (a.code < b.code ? -1 : 1); });

    return { today: today, average: round(average, 3), attempts: explainAttempts,
      ranked: ranked, strong: strong, notEnoughEvidence: notEnough, untested: untested, options: o };
  }

  // One sentence per ranked topic, in the words Cockpit would use.
  function explain(row) {
    var pct = function (x) { return Math.round(x * 100) + "%"; };
    var s = row.code + " " + row.title + ": lost " + row.rawLost + " of " + row.rawAvailable + " marks (" +
      pct(row.rawShare) + ") over " + row.papers + " paper" + (row.papers === 1 ? "" : "s");
    if (row.label === "not enough evidence") return s + ". Not enough evidence yet: try a few questions.";
    if (row.label === "strong") return s + ". Strong.";
    s += "; worth about " + row.marksPerSet + " marks a set, so about " + row.atStake + " marks at stake";
    if (row.estimate) s += " (estimate: includes parts shared with another topic)";
    if (row.revisedSince) s += ". Revised since your last paper on it: try a few questions to confirm";
    return s + ".";
  }

  return { rank: rank, explain: explain, attemptWeight: attemptWeight, DEFAULTS: DEFAULTS };
})();
if (typeof module !== "undefined") module.exports = ENTELECHY_RANKING;
