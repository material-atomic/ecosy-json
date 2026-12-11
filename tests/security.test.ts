import { describe, it, expect } from "vitest";
import { JSONPath, JSONQuery } from "../src/index";

// JSONPath strings may come from outside (a query parameter, a ruleset). A path
// must only reach the document's own data: never an inherited member such as
// `constructor` (the road to Function in jsonpath-plus' CVE-2026-135499) and
// never a call.
const data = { a: [{ x: 1 }, { x: 2 }], o: { k: "v" } };

describe("paths reach own properties only", () => {
  it.each(["$.constructor", "$.__proto__", "$.a.constructor", "$.o.toString", "$.o.hasOwnProperty"])(
    "%s finds nothing",
    (path) => {
      expect(JSONPath.query(data, path)).toEqual([]);
    },
  );

  it("a union name that is inherited finds nothing", () => {
    expect(JSONPath.query(data, "$.o['constructor','k']")).toEqual(["v"]);
  });

  it("a filter cannot read an inherited member", () => {
    expect(JSONPath.query(data, "$.a[?(@.constructor)]")).toEqual([]);
  });

  it("an own property named like an inherited one is still found", () => {
    expect(JSONPath.query({ constructor: 5 }, "$.constructor")).toEqual([5]);
  });

  it("a call in a filter is refused when parsed", () => {
    expect(() => JSONPath.query(data, "$..[?(@.constructor.constructor('return 1')())]")).toThrow();
    expect(() => JSONPath.query(data, "$[?(@.x && (globalThis.X=1))]")).toThrow();
  });
});

describe("pipe and aggregation names resolve to registered entries only", () => {
  it.each(["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"])(
    "pipe %s leaves the value as it was",
    (name) => {
      expect(JSONQuery.evaluate(data, `o | ${name}`)).toEqual({ k: "v" });
    },
  );

  it("an inherited name is not an aggregation", () => {
    expect(JSONQuery.evaluate(data, "CONSTRUCTOR(a)")).toBeUndefined();
  });

  it.each(["__proto__", "constructor", "prototype"])("%s cannot be registered", (name) => {
    expect(() => JSONQuery.registerPipe(name, (v) => v)).toThrow();
    expect(() => JSONQuery.registerAggregation(name, () => 0)).toThrow();
  });

  it("Object.prototype is left untouched", () => {
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
