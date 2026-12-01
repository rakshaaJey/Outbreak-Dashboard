// "arima/async" exports a Promise as its module.exports. Dynamically importing it directly makes the
// bundler's module namespace look like a (broken) thenable, so `await import("arima/async")` throws.
// Importing it statically here, and dynamically importing *this* module instead, keeps the ~500 KB
// WASM build out of the main bundle without tripping over that.
import arimaReady from "arima/async";

export function loadArima() {
  return arimaReady;
}
