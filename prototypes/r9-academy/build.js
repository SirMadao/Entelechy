// Inlines the topic list and ranking into one self-contained page: node build.js
var fs = require("fs"), path = require("path");
var dir = __dirname;
var src = fs.readFileSync(path.join(dir, "paper-logger.src.html"), "utf8");
var js = ["topics-aqa-7357.js", "ranking.js"].map(function (f) {
  return "<script>\n" + fs.readFileSync(path.join(dir, f), "utf8") + "</script>";
}).join("\n");
fs.writeFileSync(path.join(dir, "paper-logger.html"), src.replace("<!--INLINE_SCRIPTS-->", function () { return js; }));
console.log("Wrote paper-logger.html");
