#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";

const TOOLS = [
  {
    name: "json_format",
    description:
      "Format (pretty-print) or minify a JSON string. Validates the JSON and returns it indented or compact.",
    inputSchema: {
      type: "object",
      properties: {
        json: { type: "string", description: "The JSON string to format." },
        minify: {
          type: "boolean",
          description: "If true, minify instead of pretty-print. Default false.",
        },
      },
      required: ["json"],
    },
  },
  {
    name: "json_to_csv",
    description:
      "Convert a JSON array of objects into CSV text. Each object becomes a row; keys become column headers.",
    inputSchema: {
      type: "object",
      properties: {
        json: {
          type: "string",
          description: "A JSON string containing an array of objects.",
        },
        delimiter: {
          type: "string",
          description: "Column delimiter. Default is comma.",
        },
      },
      required: ["json"],
    },
  },
  {
    name: "csv_to_json",
    description:
      "Convert CSV text into a JSON array of objects. The first row is treated as column headers.",
    inputSchema: {
      type: "object",
      properties: {
        csv: { type: "string", description: "The CSV text to convert." },
        delimiter: {
          type: "string",
          description: "Column delimiter. Default is comma.",
        },
      },
      required: ["csv"],
    },
  },
  {
    name: "base64_encode",
    description: "Encode a string to Base64.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to encode." },
      },
      required: ["text"],
    },
  },
  {
    name: "base64_decode",
    description: "Decode a Base64 string back to plain text.",
    inputSchema: {
      type: "object",
      properties: {
        encoded: {
          type: "string",
          description: "The Base64 string to decode.",
        },
      },
      required: ["encoded"],
    },
  },
  {
    name: "hash",
    description:
      "Hash a string using SHA-256, SHA-512, or MD5. Returns the hex digest.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to hash." },
        algorithm: {
          type: "string",
          enum: ["sha256", "sha512", "md5"],
          description: "Hash algorithm. Default is sha256.",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "uuid",
    description: "Generate one or more random UUIDs (v4).",
    inputSchema: {
      type: "object",
      properties: {
        count: {
          type: "number",
          description: "How many UUIDs to generate. Default is 1. Max 100.",
        },
      },
    },
  },
  {
    name: "url_encode",
    description: "URL-encode a string.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to URL-encode." },
      },
      required: ["text"],
    },
  },
  {
    name: "url_decode",
    description: "Decode a URL-encoded string.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The URL-encoded text to decode." },
      },
      required: ["text"],
    },
  },
  {
    name: "text_stats",
    description:
      "Count characters, words, lines, and sentences in a text string.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to analyze." },
      },
      required: ["text"],
    },
  },
  {
    name: "json_path",
    description:
      "Extract a value from a JSON object using a dot-notation path like 'user.address.city' or 'items.0.name'.",
    inputSchema: {
      type: "object",
      properties: {
        json: { type: "string", description: "The JSON string to query." },
        path: {
          type: "string",
          description:
            "Dot-notation path to the value, e.g. 'user.name' or 'items.0.id'.",
        },
      },
      required: ["json", "path"],
    },
  },
  {
    name: "regex_match",
    description:
      "Test a string against a regular expression and return all matches.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "The text to search." },
        pattern: { type: "string", description: "The regex pattern." },
        flags: {
          type: "string",
          description: "Regex flags like 'gi'. Default is 'g'.",
        },
      },
      required: ["text", "pattern"],
    },
  },
  {
    name: "timestamp",
    description:
      "Convert between Unix timestamps and human-readable dates, or get the current time.",
    inputSchema: {
      type: "object",
      properties: {
        unix: {
          type: "number",
          description:
            "A Unix timestamp (seconds) to convert to a date string. Omit to get the current time.",
        },
        date: {
          type: "string",
          description:
            "A date string to convert to a Unix timestamp. Omit to get the current time.",
        },
      },
    },
  },
  {
    name: "number_base",
    description:
      "Convert a number between bases (binary, octal, decimal, hexadecimal).",
    inputSchema: {
      type: "object",
      properties: {
        value: { type: "string", description: "The number to convert." },
        from: {
          type: "number",
          description: "The base of the input number (2, 8, 10, 16). Default 10.",
        },
        to: {
          type: "number",
          description:
            "The base to convert to (2, 8, 10, 16). Default 16.",
        },
      },
      required: ["value"],
    },
  },
];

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

function handleTool(name, args) {
  switch (name) {
    case "json_format": {
      const parsed = JSON.parse(args.json);
      return args.minify
        ? JSON.stringify(parsed)
        : JSON.stringify(parsed, null, 2);
    }

    case "json_to_csv": {
      const data = JSON.parse(args.json);
      if (!Array.isArray(data) || data.length === 0) {
        return "Error: input must be a non-empty JSON array of objects.";
      }
      const delimiter = args.delimiter || ",";
      const headers = Object.keys(data[0]);
      const rows = [headers.map(escapeCSVField).join(delimiter)];
      for (const row of data) {
        rows.push(headers.map((h) => escapeCSVField(row[h])).join(delimiter));
      }
      return rows.join("\n");
    }

    case "csv_to_json": {
      const delimiter = args.delimiter || ",";
      const lines = args.csv.split("\n").filter((l) => l.trim());
      if (lines.length < 2) {
        return "Error: CSV must have a header row and at least one data row.";
      }
      const headers = parseCSVLine(lines[0], delimiter);
      const result = [];
      for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i], delimiter);
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h.trim()] = values[idx]?.trim() ?? "";
        });
        result.push(obj);
      }
      return JSON.stringify(result, null, 2);
    }

    case "base64_encode":
      return Buffer.from(args.text, "utf-8").toString("base64");

    case "base64_decode":
      return Buffer.from(args.encoded, "base64").toString("utf-8");

    case "hash": {
      const algo = args.algorithm || "sha256";
      return createHash(algo).update(args.text).digest("hex");
    }

    case "uuid": {
      const count = Math.min(Math.max(args.count || 1, 1), 100);
      const uuids = Array.from({ length: count }, () => randomUUID());
      return uuids.join("\n");
    }

    case "url_encode":
      return encodeURIComponent(args.text);

    case "url_decode":
      return decodeURIComponent(args.text);

    case "text_stats": {
      const text = args.text;
      const chars = text.length;
      const words = text.split(/\s+/).filter(Boolean).length;
      const lines = text.split("\n").length;
      const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length;
      return JSON.stringify({ chars, words, lines, sentences }, null, 2);
    }

    case "json_path": {
      const parsed = JSON.parse(args.json);
      const value = getByPath(parsed, args.path);
      return value === undefined
        ? "No value found at that path."
        : typeof value === "object"
          ? JSON.stringify(value, null, 2)
          : String(value);
    }

    case "regex_match": {
      const flags = args.flags || "g";
      const regex = new RegExp(args.pattern, flags);
      const matches = [...args.text.matchAll(regex)].map((m) => m[0]);
      return matches.length
        ? `Found ${matches.length} match(es):\n${matches.join("\n")}`
        : "No matches found.";
    }

    case "timestamp": {
      if (args.unix != null) {
        return new Date(args.unix * 1000).toISOString();
      }
      if (args.date) {
        const d = new Date(args.date);
        if (isNaN(d.getTime())) return "Error: invalid date string.";
        return String(Math.floor(d.getTime() / 1000));
      }
      const now = new Date();
      return JSON.stringify(
        {
          iso: now.toISOString(),
          unix: Math.floor(now.getTime() / 1000),
          utc: now.toUTCString(),
        },
        null,
        2,
      );
    }

    case "number_base": {
      const from = args.from || 10;
      const to = args.to || 16;
      const decimal = parseInt(args.value, from);
      if (isNaN(decimal)) return "Error: could not parse input number.";
      return decimal.toString(to).toUpperCase();
    }

    default:
      return `Unknown tool: ${name}`;
  }
}

const server = new Server(
  { name: "mcp-server-data-tools", version: "1.0.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    const result = handleTool(name, args || {});
    return { content: [{ type: "text", text: result }] };
  } catch (err) {
    return {
      content: [{ type: "text", text: `Error: ${err.message}` }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
