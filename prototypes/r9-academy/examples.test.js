// Checks the worked examples in research/R9-academy.md. Run: node examples.test.js
var assert = require("assert");
var R = require("./ranking.js");
var spec = require("./topics-aqa-7357.js");
var TODAY = "2027-01-15";
var near = function (a, b, msg) { assert(Math.abs(a - b) < 0.006, msg + ": " + a + " != " + b); };
var part = function (label, marks, topics) { return { label: label, marks: marks, topics: topics }; };

// Example 1: four timed Paper 1s sat today. Single component, so "a set" = one paper.
var papers1 = ["X1", "X2", "X3", "X4"].map(function (id, i) {
  var parts = [part("1", 10, ["H5"]), part("4", 10, ["C2"])];
  if (i < 2) parts.push(part("2", 4, ["B10"]));
  if (i === 0) parts.push(part("3", 4, ["E2"]));
  return { id: id, component: "P1", name: id, parts: parts };
});
var h5 = [4, 5, 4, 5];
var attempts1 = papers1.map(function (p, i) {
  var r = { "1": h5[i], "4": 9 };
  if (i < 2) r["2"] = 1;
  if (i === 0) r["3"] = 2;
  return { id: "a" + i, paperId: p.id, date: TODAY, condition: "timed", results: r };
});
var r1 = R.rank(spec, papers1, attempts1, TODAY);
near(r1.average, 34 / 92, "ex1 average");
assert.deepStrictEqual(r1.ranked.map(function (x) { return x.code; }), ["H5", "B10"]);
near(r1.ranked[0].adjustedShare, (22 + 5 * 34 / 92) / 45, "H5 adjusted");
near(r1.ranked[0].atStake, 10 * (22 + 5 * 34 / 92) / 45, "H5 at stake");
near(r1.ranked[1].adjustedShare, (6 + 5 * 34 / 92) / 13, "B10 adjusted");
near(r1.ranked[1].atStake, 2 * (6 + 5 * 34 / 92) / 13, "B10 at stake");
assert.strictEqual(r1.strong[0].code, "C2");
assert.strictEqual(r1.notEnoughEvidence[0].code, "E2");
assert.strictEqual(r1.ranked[0].label, "weak");
assert.strictEqual(r1.untested.length, 88 - 4);
console.log("Example 1");
r1.ranked.concat(r1.strong, r1.notEnoughEvidence).forEach(function (x) { console.log("  " + R.explain(x)); });

// Example 2: an 8-mark part tagged H5 and E6, scored 4 (D-028).
var p2 = [{ id: "Y", component: "P1", name: "Y", parts: [part("5", 8, ["H5", "E6"])] }];
var r2 = R.rank(spec, p2, [{ id: "b", paperId: "Y", date: TODAY, condition: "timed", results: { "5": 4 } }], TODAY, { minPapers: 1, minWeightedMarks: 0 });
r2.ranked.forEach(function (x) {
  assert.strictEqual(x.rawAvailable, 4); assert.strictEqual(x.rawLost, 2);
  near(x.weightedAvailable, 3.2, "split weighted avail"); near(x.weightedLost, 1.6, "split weighted lost");
  assert.strictEqual(x.estimate, true);
});
console.log("Example 2: each topic 2 of 4 lost, weighted 1.6 of 3.2, marked as an estimate");

// Example 3: one paper sat four times; weights of the sittings.
var pz = [{ id: "Z", component: "P1", name: "Z", parts: [part("1", 10, ["H5"])] }];
var az = [
  { id: "z0", paperId: "Z", date: "2026-11-16", condition: "timed", results: { "1": 3 } },
  { id: "z1", paperId: "Z", date: "2026-12-16", condition: "timed", results: { "1": 6 } },
  { id: "z2", paperId: "Z", date: TODAY, condition: "timed", results: { "1": 8 } },
  { id: "z3", paperId: "Z", date: TODAY, condition: "timed", results: { "1": 9 } },
];
var r3 = R.rank(spec, pz, az, TODAY);
var w = r3.attempts.map(function (a) { return a.weight; });
near(w[0], 0.5, "first sitting 60 days ago"); near(w[1], Math.SQRT1_2 * 0.5, "repeat 1, 30 days ago");
near(w[2], 0.25, "repeat 2 today"); near(w[3], 0.125, "repeat 3 today");
console.log("Example 3: weights " + w.join(", "));

// Example 4: skipped part versus a part scored 0 (D-033).
var p4 = [{ id: "W", component: "P1", name: "W", parts: [part("1", 6, ["G4"]), part("2", 6, ["G4"])] }];
var r4 = R.rank(spec, p4, [{ id: "c", paperId: "W", date: TODAY, condition: "timed", results: { "1": 0, "2": "skip" } }], TODAY, { minPapers: 1 });
assert.strictEqual(r4.ranked[0].rawAvailable, 6); assert.strictEqual(r4.ranked[0].rawLost, 6);
console.log("Example 4: skipped part left out; the part scored 0 counts as 6 of 6 lost");

// Example 5: an old paper with no date and no recorded conditions.
var w5 = R.attemptWeight({ date: null, condition: undefined }, 0, TODAY, R.DEFAULTS).weight;
near(w5, 0.7 * 0.25, "undated, unknown conditions");
console.log("Example 5: weight " + w5);
console.log("All worked examples pass.");
