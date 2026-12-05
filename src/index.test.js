import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";

function escapeCSVField(field) {
  const str = String(field ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function parseCSVLine(line, delimiter = ",") {
  const fields = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function getByPath(obj, path) {
  const parts = path.split(".");
  let current = obj;
  for (const part of parts) {
    if (current == null) return undefined;
    current = current[part];
  }
  return current;
}

describe("json_format", () => {
  it("pretty-prints JSON", () => {
    const input = '{"a":1,"b":2}';
    const result = JSON.stringify(JSON.parse(input), null, 2);
    assert.equal(result, '{\n  "a": 1,\n  "b": 2\n}');
  });

  it("minifies JSON", () => {
    const input = '{\n  "a": 1,\n  "b": 2\n}';
    const result = JSON.stringify(JSON.parse(input));
    assert.equal(result, '{"a":1,"b":2}');
  });
});

describe("json_to_csv", () => {
  it("converts array of objects to CSV", () => {
    const data = [
      { name: "Alice", age: 30 },
      { name: "Bob", age: 25 },
    ];
    const headers = Object.keys(data[0]);
    const rows = [headers.join(",")];
    for (const row of data) {
      rows.push(headers.map((h) => escapeCSVField(row[h])).join(","));
    }
    assert.equal(rows.join("\n"), "name,age\nAlice,30\nBob,25");
  });
});

describe("csv_to_json", () => {
  it("converts CSV to array of objects", () => {
    const csv = "name,age\nAlice,30\nBob,25";
    const lines = csv.split("\n").filter((l) => l.trim());
    const headers = parseCSVLine(lines[0]);
    const result = [];
    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h.trim()] = values[idx]?.trim() ?? "";
      });
      result.push(obj);
    }
    assert.deepEqual(result, [
      { name: "Alice", age: "30" },
      { name: "Bob", age: "25" },
    ]);
  });
});

describe("base64", () => {
  it("encodes and decodes", () => {
    const text = "Hello, World!";
    const encoded = Buffer.from(text).toString("base64");
    const decoded = Buffer.from(encoded, "base64").toString("utf-8");
    assert.equal(decoded, text);
  });
});

describe("hash", () => {
  it("produces a sha256 hex digest", () => {
    const result = createHash("sha256").update("hello").digest("hex");
    assert.equal(
      result,
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );
  });
});

describe("uuid", () => {
  it("generates a valid v4 UUID", () => {
    const id = randomUUID();
    assert.match(
      id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("json_path", () => {
  it("extracts nested values", () => {
    const obj = { user: { name: "Alice", address: { city: "NYC" } } };
    assert.equal(getByPath(obj, "user.address.city"), "NYC");
  });
});

describe("number_base", () => {
  it("converts decimal to hex", () => {
    assert.equal(parseInt("255", 10).toString(16).toUpperCase(), "FF");
  });

  it("converts binary to decimal", () => {
    assert.equal(parseInt("1010", 2).toString(10), "10");
  });
});
