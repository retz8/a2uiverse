// src/config.ts
import { build } from "esbuild";
import { existsSync } from "node:fs";
import { join } from "node:path";
var CONFIG_FILE = "stellify.config.ts";
var KEYS = ["entry", "schema", "catalogId", "outDir"];
function defineConfig(config) {
  return config;
}
async function loadConfig(packageDir) {
  const path = join(packageDir, CONFIG_FILE);
  if (!existsSync(path)) return { config: {}, findings: [] };
  let exported;
  try {
    const result = await build({
      entryPoints: [path],
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22",
      write: false,
      logLevel: "silent",
      plugins: [
        {
          name: "stellify-self",
          setup(api) {
            api.onResolve({ filter: /^@a2uiverse\/stellify$/ }, () => ({
              path: "stellify",
              namespace: "stellify-self"
            }));
            api.onLoad({ filter: /.*/, namespace: "stellify-self" }, () => ({
              contents: "export const defineConfig = config => config;",
              loader: "js"
            }));
          }
        }
      ]
    });
    const code = result.outputFiles[0].text;
    const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
    exported = module.default;
  } catch (error) {
    return { config: {}, findings: [{ file: CONFIG_FILE, reason: messageOf(error) }] };
  }
  return checkConfig(exported);
}
function checkConfig(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      config: {},
      findings: [{ file: CONFIG_FILE, reason: "the default export is not a config object" }]
    };
  }
  const findings = [];
  const config = {};
  for (const [key, field] of Object.entries(value)) {
    if (!KEYS.includes(key)) {
      findings.push({ file: CONFIG_FILE, reason: `unknown key ${JSON.stringify(key)}` });
    } else if (typeof field !== "string") {
      findings.push({ file: CONFIG_FILE, reason: `${key} must be a string` });
    } else {
      config[key] = field;
    }
  }
  return { config, findings };
}
var messageOf = (error) => error instanceof Error ? error.message : String(error);

// ../sdk/js/dist/a2uiverse.js
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function scopesOf(scopes) {
  if (!Array.isArray(scopes))
    return void 0;
  if (!scopes.every((scope) => typeof scope === "string" && scope !== ""))
    return void 0;
  if (new Set(scopes).size !== scopes.length)
    return void 0;
  return [...scopes];
}
function requirementOf(schemes, scopesIn) {
  if (!isRecord(schemes))
    return void 0;
  const entries = Object.entries(schemes);
  if (entries.length === 0)
    return void 0;
  const requirement = { schemes: {} };
  for (const [scheme, value] of entries) {
    const list = scheme === "" ? void 0 : scopesOf(scopesIn(value));
    if (!list)
      return void 0;
    requirement.schemes[scheme] = { list };
  }
  return requirement;
}
function readAuthRequired(data) {
  if (!isRecord(data))
    return void 0;
  const inV1 = "securityRequirements" in data;
  const alternatives = inV1 ? data.securityRequirements : data.security;
  if (!Array.isArray(alternatives) || alternatives.length === 0)
    return void 0;
  const securityRequirements = [];
  for (const alternative of alternatives) {
    const requirement = inV1 ? requirementOf(isRecord(alternative) ? alternative.schemes : void 0, (value) => isRecord(value) ? value.list ?? [] : void 0) : requirementOf(alternative, (value) => value);
    if (!requirement)
      return void 0;
    securityRequirements.push(requirement);
  }
  return { securityRequirements };
}

// ../sdk/js/dist/a2uiPart.js
var isMessage = (value) => typeof value === "object" && value !== null && !Array.isArray(value) && typeof value.version === "string";
function wrappedList(data) {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return void 0;
  const keys = Object.keys(data);
  const value = data.value;
  return keys.length === 1 && keys[0] === "value" && Array.isArray(value) ? value : void 0;
}
function a2uiMessagesIn(data) {
  const list = Array.isArray(data) ? data : wrappedList(data);
  if (list)
    return list.filter(isMessage);
  return isMessage(data) ? [data] : [];
}

// ../sdk/js/dist/synthesis.js
var MATCH_KEY = "match";
var refSchema = {
  type: "object",
  additionalProperties: false,
  required: ["surface", "pointer"],
  description: "A cross-partition qualified ref: a pointer that resolves in another surface's data model.",
  properties: {
    surface: {
      type: "string",
      description: "The namespaced surfaceId (<source>:<surfaceId>) the pointer resolves in."
    },
    pointer: {
      type: "string",
      pattern: "^(|/.*)$",
      description: 'RFC 6901 JSON Pointer into that surface\'s data model, where a segment may carry a predicate: `items[sku="x"]` selects the element of `items` whose field `sku` equals the JSON literal "x", and `items[a="x",b=2]` conjoins several field tests until exactly one element matches. Elements are selected by key, never by position: a positional segment into an array does not resolve. A ref is valid while its keys resolve; none matching and several matching are both absent. The value is a JSON literal compared by JSON equality.'
    }
  }
};
var formulaSchema = {
  type: "object",
  additionalProperties: false,
  required: ["op", "args"],
  description: "A leaf of the derived model: one operator over N refs, N ≥ 0. A plain vendor value is a one-argument pass-through. A formula with no refs is a value no source contributes to — absent by construction. Operators are names the shell catalog declares as functions; the contract does not enumerate them. Recognized by shape: an object with exactly `op` and `args` is a formula.",
  properties: {
    op: { type: "string", description: "A function name declared by the shell catalog." },
    args: { type: "array", minItems: 0, items: { $ref: "#/$defs/ref" } }
  }
};
var relationSchema = {
  type: "object",
  additionalProperties: false,
  required: ["op", "args"],
  description: "One named relation of a match claim: a formula like any other leaf, its operator a relation the shell catalog declares, over exactly two refs in two different sources — the source of each ref's namespaced surface — so two accounts of one app can be joined, and a source never to itself. The contract does not enumerate relations; the consumer checks the operator against the shell catalog.",
  properties: {
    op: { type: "string", description: "A relation the shell catalog declares as a function." },
    args: { type: "array", minItems: 2, maxItems: 2, items: { $ref: "#/$defs/ref" } }
  }
};
var matchSchema = {
  type: "object",
  minProperties: 1,
  additionalProperties: { $ref: "#/$defs/relation" },
  description: "A match claim, under the reserved key `match` of an object of the derived model, the root included: the Synthesizer's word that the entries the object joins from different sources are one thing, with its evidence. Each key is the Synthesizer's own words for what matched, each value a relation. At least one relation; flat. No object is required to carry one. Disclosed on the object's values by the shell's derived-value component; the tree binds no path under `match`."
};
var nodeSchema = {
  description: "A node of the free-form derived model: a formula leaf, an object whose values are nodes — its key `match`, when present, is its match claim — or an array of nodes. A scalar anywhere is a violation — every leaf is a formula, never a literal value.",
  oneOf: [
    { $ref: "#/$defs/formula" },
    {
      type: "object",
      properties: { [MATCH_KEY]: { $ref: "#/$defs/match" } },
      additionalProperties: { $ref: "#/$defs/node" }
    },
    { type: "array", items: { $ref: "#/$defs/node" } }
  ]
};
var dataModelSchema = {
  type: "object",
  minProperties: 1,
  propertyNames: { not: { const: "sorts" } },
  properties: { [MATCH_KEY]: { $ref: "#/$defs/match" } },
  additionalProperties: { $ref: "#/$defs/node" },
  description: "The derived data model the tree binds to: a JSON shape of the Synthesizer's choosing whose every leaf is a formula. Evaluated client-side into plain values with contributor state at the same paths. The key `match` on any object, the root included, is that object's match claim. The root key `sorts` is reserved: the runtime writes each sort declaration, with the user's current choice, at `/sorts/N` of the synthesis surface's data model, and the tree binds SortControl there."
};
var sortSchema = {
  type: "object",
  additionalProperties: false,
  required: ["path", "options", "key", "direction"],
  description: "A sort declaration over one array of the derived model, or — through `*` — over the list inside every element of the arrays enclosing it, all of them ordered alike. The model names the array, the sortable keys and their labels, and the initial choice; the runtime sorts and keeps the user's choice of key or direction, one choice for every list the declaration reaches.",
  properties: {
    path: {
      type: "string",
      pattern: "^/.*$",
      description: "JSON Pointer to the sorted array in the derived model. Its steps are object keys and `*`: a `*` passes through every element of an array, at any depth, so `/rows/*/runs` names the list `runs` inside every element of `rows`. Every element the path passes through carries the list, `[]` when it has none. The last step names the array; an array is never stepped into by position, and no step selects an element by key."
    },
    options: {
      type: "array",
      minItems: 1,
      description: "The keys the user may sort by, each with its user-facing label.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "label"],
        properties: {
          key: {
            type: "string",
            pattern: "^/.*$",
            description: "JSON Pointer inside each element of the sorted array — of every list the path reaches — to a formula leaf."
          },
          label: { type: "string", minLength: 1 }
        }
      }
    },
    key: { type: "string", description: "The initial key; one of the options." },
    direction: { type: "string", enum: ["asc", "desc"] }
  }
};
var SYNTHESIS_DEFS = {
  ref: refSchema,
  formula: formulaSchema,
  relation: relationSchema,
  match: matchSchema,
  node: nodeSchema,
  dataModel: dataModelSchema,
  sort: sortSchema
};
var SYNTHESIS_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "SynthesisPayload",
  description: "Client-facing: the synthesis branch minus the tree (painted as A2UI) and the note (journaled). Evaluated client-side into the synthesis surface's data model.",
  $defs: SYNTHESIS_DEFS,
  type: "object",
  additionalProperties: false,
  required: ["dataModel", "sorts"],
  properties: {
    dataModel: { $ref: "#/$defs/dataModel" },
    sorts: { type: "array", items: { $ref: "#/$defs/sort" } },
    partial: {
      type: "boolean",
      const: true,
      description: "Present while the Synthesizer is still writing: the derived model and the sorts as far as they have passed their own checks — the turn's first synthesis streamed into its reserved slot, the tree's event first, then one event per piece with no A2UI parts. Absent on the document as accepted, which replaces what streamed."
    }
  }
};

// ../sdk/js/dist/validate.js
import { Ajv2020 } from "ajv/dist/2020.js";
var ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
var payloadSchema = ajv.compile(SYNTHESIS_SCHEMA);
function schemaErrors(validate, input) {
  if (validate(input))
    return [];
  return (validate.errors ?? []).map((error) => {
    const params = error.params;
    const subject = params.propertyName ?? params.additionalProperty;
    const detail = subject === void 0 ? "" : ` (${JSON.stringify(subject)})`;
    return `${error.instancePath || "/"}: ${error.message ?? "invalid"}${detail}`;
  });
}

// ../sdk/js/dist/catalog.js
import { Ajv2020 as Ajv20202 } from "ajv/dist/2020.js";

// ../sdk/js/dist/a2ui/spec.generated.js
var BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
var COMMON_TYPES_SCHEMA = { "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": "https://a2ui.org/specification/v1_0/common_types.json", "title": "A2UI Common Types", "description": "Common type definitions used across A2UI schemas.", "$defs": { "ComponentId": { "type": "string", "description": "The unique identifier for a component, used for both definitions and references within the same surface." }, "CallId": { "type": "string", "description": "The unique identifier for a function call." }, "AccessibilityAttributes": { "type": "object", "description": "Attributes to enhance accessibility when using assistive technologies like screen readers or model understanding.", "properties": { "label": { "$ref": "#/$defs/DynamicString", "description": "A short string, typically 1 to 3 words, used by assistive technologies to convey the purpose or intent of an element. For example, an input field might have an accessible label of 'User ID' or a button might be labeled 'Submit'." }, "description": { "$ref": "#/$defs/DynamicString", "description": "Additional information provided by assistive technologies about an element such as instructions, format requirements, or result of an action. For example, a mute button might have a label of 'Mute' and a description of 'Silences notifications about this conversation'." }, "live": { "type": "string", "description": "Controls screen reader announcements for dynamic updates (WAI-ARIA aria-live). 'polite' waits for user pause; 'assertive' interrupts immediately for alerts.", "enum": ["off", "polite", "assertive"], "default": "off" }, "hidden": { "$ref": "#/$defs/DynamicBoolean", "description": "Hides the element and its children from assistive technologies when true. Default is false." } }, "additionalProperties": false }, "Extensions": { "type": "object", "description": "Optional extension metadata. Keys MUST be Unicode identifiers (UAX #31). Keys starting with 'a2ui_' are reserved for official extensions.", "patternProperties": { "^[\\p{XID_Start}_][\\p{XID_Continue}]*$": {} }, "additionalProperties": false }, "ComponentCommon": { "type": "object", "properties": { "id": { "$ref": "#/$defs/ComponentId" }, "@catalogId": { "type": "string", "description": "The catalog ID for this component, overriding any surface-level default catalogId." }, "@accessibility": { "$ref": "#/$defs/AccessibilityAttributes" }, "@metadata": { "type": "object", "description": "Optional component-level metadata for vendor extensions.", "properties": { "extensions": { "$ref": "#/$defs/Extensions" } }, "additionalProperties": false } }, "required": ["id"] }, "Child": { "$ref": "#/$defs/ComponentId", "description": "A reference to a single child component ID." }, "ChildList": { "oneOf": [{ "type": "array", "description": "A static list of child component IDs.", "items": { "$ref": "#/$defs/ComponentId" } }, { "type": "object", "description": "A template for generating a dynamic list of children from a data model list. The `componentId` is the component to use as a template.", "properties": { "componentId": { "$ref": "#/$defs/ComponentId" }, "path": { "type": "string", "description": "The path to the list of component property objects in the data model." } }, "required": ["componentId", "path"], "additionalProperties": false }] }, "DataBinding": { "type": "object", "properties": { "@path": { "type": "string", "description": "A JSON Pointer path to a value in the data model." } }, "required": ["@path"], "additionalProperties": false }, "DynamicValue": { "description": "A value that can be a literal, a path, or a function call returning any type.", "oneOf": [{ "type": "string" }, { "type": "number" }, { "type": "boolean" }, { "type": "array" }, { "type": "object", "propertyNames": { "not": { "pattern": "^@([^@]|$)" } }, "not": { "anyOf": [{ "required": ["@path"] }, { "required": ["@call"] }] } }, { "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "DynamicString": { "description": "Represents a string", "oneOf": [{ "type": "string" }, { "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "DynamicNumber": { "description": "Represents a value that can be either a literal number, a path to a number in the data model, or a function call returning a number.", "oneOf": [{ "type": "number" }, { "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "DynamicBoolean": { "description": "A boolean value that can be a literal, a path, or a function call returning a boolean or a validation result object (coerced to its 'valid' boolean).", "oneOf": [{ "type": "boolean" }, { "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "DynamicStringList": { "description": "Represents a value that can be either a literal array of strings, a path to a string array in the data model, or a function call returning a string array.", "oneOf": [{ "type": "array", "items": { "type": "string" } }, { "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "FunctionCommon": { "type": "object", "description": "Baseline envelope properties common to all function calls. Function-specific argument schemas ('args') are defined individually by each function in the active catalog.", "properties": { "@call": { "type": "string", "description": "The name of the function to call." }, "catalogId": { "type": "string", "description": "The catalog ID for this function, overriding any surface-level default catalogId." } }, "required": ["@call"] }, "IndexSystemFunction": { "type": "object", "description": "Returns the 0-based index of the current item when rendering a dynamic list from a template. This function MUST ONLY be available when evaluating template items within a list context.", "properties": { "@call": { "const": "@index" }, "args": { "type": "object", "properties": { "offset": { "$ref": "#/$defs/DynamicNumber", "description": "Optional. An offset to add to the 0-based index (e.g., 1 for 1-based indexing). Defaults to 0.", "default": 0 } }, "unevaluatedProperties": false } }, "required": ["@call"], "unevaluatedProperties": false, "returnType": "number" }, "FunctionCall": { "type": "object", "description": "Invokes a named function, combining common function properties with the catalog function definition.", "allOf": [{ "$ref": "#/$defs/FunctionCommon" }, { "oneOf": [{ "$ref": "catalog.json#/$defs/anyFunction" }, { "$ref": "#/$defs/IndexSystemFunction" }] }], "unevaluatedProperties": false }, "CheckRule": { "type": "object", "description": "A single validation check rule applied to an input component. The condition function or path evaluates to a structured validation result object or a boolean (which is coerced to a validation result object).", "properties": { "condition": { "description": "Path or function call evaluating to a structured validation result object or a boolean.", "oneOf": [{ "$ref": "#/$defs/DataBinding" }, { "$ref": "#/$defs/FunctionCall" }] }, "message": { "type": "string", "description": "Optional fallback error message." } }, "required": ["condition"], "additionalProperties": false }, "Checkable": { "type": "object", "description": "Properties for components that support renderer-side checks.", "properties": { "@checks": { "type": "array", "description": "A list of validation check rules to perform on the component.", "items": { "$ref": "#/$defs/CheckRule" } } } }, "Action": { "description": "Defines an interaction handler that can either trigger an agent-side event or execute a local renderer-side function.", "oneOf": [{ "type": "object", "description": "Triggers an agent-side event.", "properties": { "event": { "type": "object", "description": "The event to dispatch to the agent.", "properties": { "name": { "type": "string", "description": "The name of the action to be dispatched to the agent." }, "userMessage": { "$ref": "#/$defs/DynamicString", "description": "An optional human-readable message describing the action performed by the user, resolved by the renderer and included in the outbound action message." }, "context": { "type": "object", "description": "A JSON object containing the key-value pairs for the action context. Values can be literals or paths. Use literal values unless the value must be dynamically bound to the data model. Do NOT use paths for static IDs.", "additionalProperties": { "$ref": "#/$defs/DynamicValue" } } }, "required": ["name"], "additionalProperties": false } }, "required": ["event"], "additionalProperties": false }, { "type": "object", "description": "Executes a renderer or agent-side function.", "properties": { "functionCall": { "$ref": "#/$defs/FunctionCall" } }, "required": ["functionCall"], "additionalProperties": false }] }, "Surface": { "title": "Surface Container Component", "description": "The reserved canonical container component representing an A2UI surface. The Surface component is immutable and always has 'child': 'root'.", "type": "object", "allowedParents": [], "properties": { "component": { "const": "Surface" }, "child": { "const": "root" } }, "additionalProperties": false }, "FunctionResponse": { "type": "object", "description": "The return response matching a callAgentFunction or callRendererFunction invocation.", "properties": { "functionCallId": { "$ref": "#/$defs/CallId", "description": "The unique ID matching the initiating function call." }, "value": { "description": "The return value of the function." }, "error": { "type": "object", "description": "An error object indicating failure of the function execution.", "properties": { "code": { "type": "string" }, "message": { "type": "string" } }, "required": ["code", "message"], "additionalProperties": false } }, "required": ["functionCallId"], "oneOf": [{ "required": ["value"] }, { "required": ["error"] }], "additionalProperties": false } } };
var AGENT_CAPABILITIES_SCHEMA = { "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": "https://a2ui.org/specification/v1_0/agent_capabilities.json", "title": "A2UI Agent Capabilities Schema", "description": "A schema for the agent capabilities object, which is used by an A2UI Agent to advertise its supported UI features to renderers. This can be embedded in an Agent Card for A2A or used in other transport protocols like MCP.", "type": "object", "properties": { "1.0": { "type": "object", "description": "The agent capabilities structure for version 1.0 of the A2UI protocol.", "properties": { "supportedCatalogIds": { "type": "array", "description": "An array of strings, where each is an ID identifying a Catalog for which the agent can generate content. This is not a resolvable URI. Multiple catalogs can be mixed in a single surface.", "items": { "type": "string" } }, "acceptsInlineCatalogs": { "type": "boolean", "description": "A boolean indicating if the agent can accept an 'inlineCatalogs' array in the renderer's a2uiRendererCapabilities. If omitted, this defaults to false.", "default": false } } } }, "required": ["1.0"] };
var CATALOG_DEFINITION_SCHEMA = { "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": "https://a2ui.org/specification/v1_0/catalog_definition.json", "title": "A2UI Catalog Definition Schema", "description": "A collection of component and function definitions.", "type": "object", "properties": { "$schema": { "type": "string" }, "$id": { "type": "string" }, "protocolVersion": { "type": "string", "pattern": "^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(?:\\.(0|[1-9][0-9]*))?(?:-((?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][0-9a-zA-Z-]*)(?:\\.(?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$", "default": "0.9", "description": "The A2UI specification version of this catalog definition (e.g. '1.0'). Defaults to '0.9' if omitted." }, "$defs": { "type": "object", "description": "Standardized schema definitions referenced from outside the catalog file, and custom leaf definitions.", "properties": { "anyComponent": { "title": "A2UI Any Component Schema", "description": "Unified validation schema for all components.", "$ref": "https://json-schema.org/draft/2020-12/schema" }, "anyFunction": { "title": "A2UI Any Function Schema", "description": "Unified validation schema for all functions.", "$ref": "https://json-schema.org/draft/2020-12/schema" } }, "required": ["anyComponent", "anyFunction"], "additionalProperties": { "$ref": "#/$defs/LeafDefinition" } }, "title": { "type": "string", "description": "The title of the catalog." }, "description": { "type": "string", "description": "A human-readable description of the catalog." }, "catalogId": { "type": "string", "description": "Unique identifier for this catalog." }, "metadata": { "type": "object", "description": "Optional catalog-level metadata.", "properties": { "extensions": { "$ref": "common_types.json#/$defs/Extensions" } }, "additionalProperties": false }, "instructions": { "type": "string", "description": "Markdown-formatted design guidelines or instructions specific to this catalog." }, "components": { "type": "object", "description": "Definitions for UI components supported by this catalog.", "propertyNames": { "not": { "const": "Surface" } }, "additionalProperties": { "$ref": "#/$defs/ComponentDefinition" } }, "functions": { "type": "object", "description": "Definitions for functions supported by this catalog.", "additionalProperties": { "$ref": "#/$defs/FunctionDefinition" } } }, "required": ["catalogId"], "additionalProperties": false, "$defs": { "FunctionCallValidationSchema": { "type": "object", "description": "JSON Schema structure that validates a wire-level FunctionCall object.", "properties": { "type": { "const": "object" }, "description": { "type": "string" }, "properties": { "type": "object", "properties": { "@call": { "type": "object", "properties": { "const": { "type": "string" } }, "required": ["const"] }, "args": { "type": "object", "description": "A JSON Schema describing the expected arguments (args) for this function.", "$ref": "https://json-schema.org/draft/2020-12/schema" } }, "required": ["@call"], "additionalProperties": false }, "required": { "type": "array", "items": { "type": "string" }, "contains": { "const": "@call" } } }, "required": ["type", "properties", "required"] }, "FunctionDefinition": { "type": "object", "description": "Describes a function's validation schema and interface metadata.", "allOf": [{ "$ref": "#/$defs/FunctionCallValidationSchema" }, { "type": "object", "properties": { "returnType": { "type": "string", "enum": ["string", "number", "boolean", "array", "object", "validationResult", "any", "void"], "description": "The type of value this function returns." }, "allowedCallers": { "type": "string", "enum": ["rendererOnly", "agentOnly", "rendererOrAgent"], "default": "rendererOnly", "description": "Specifies which roles are authorized to invoke this function." }, "requiresUserActivation": { "type": "boolean", "default": false, "description": "Specifies whether this function requires a user activation context to execute." } }, "required": ["returnType"] }, { "if": { "properties": { "requiresUserActivation": { "const": true } }, "required": ["requiresUserActivation"] }, "then": { "properties": { "allowedCallers": { "enum": ["rendererOnly"] } } } }], "unevaluatedProperties": false }, "LeafDefinition": { "type": "object", "description": "Describes a reusable leaf data type (e.g. design token, value union, or payload structure). Must not define a component schema.", "allOf": [{ "$ref": "https://json-schema.org/draft/2020-12/schema" }, { "not": { "anyOf": [{ "properties": { "properties": { "type": "object", "properties": { "component": { "type": "object", "required": ["const"] } }, "required": ["component"] } }, "required": ["properties"] }, { "properties": { "allOf": { "type": "array", "contains": { "properties": { "properties": { "type": "object", "properties": { "component": { "type": "object", "required": ["const"] } }, "required": ["component"] } }, "required": ["properties"] } } }, "required": ["allOf"] }] } }] }, "ComponentDefinition": { "type": "object", "description": "Describes a component's validation schema and composition constraints.", "allOf": [{ "$ref": "https://json-schema.org/draft/2020-12/schema" }, { "type": "object", "properties": { "allowedParents": { "type": "array", "items": { "type": "string" }, "description": `The list of parent component type names that can contain this component type. If omitted, all parent component types are allowed. To restrict a component so it can appear only as the top-level component (id='root') of a surface, set "allowedParents": ["Surface"]. To allow a component as either the top-level component of a surface or a child of a specific container, specify both (e.g., "allowedParents": ["Surface", "CanvasContainer"]).`, "uniqueItems": true }, "allowedChildren": { "type": "array", "items": { "type": "string" }, "description": "The list of child component type names allowed inside this container or slot. If omitted, all child component types are allowed.", "uniqueItems": true }, "metadata": { "type": "object", "description": "Optional static metadata.", "properties": { "extensions": { "$ref": "common_types.json#/$defs/Extensions" } }, "additionalProperties": false } }, "not": { "anyOf": [{ "required": ["anyOf"] }, { "required": ["oneOf"] }] } }] }, "ValidationResult": { "type": "object", "description": "Dynamic validation result object returned by a validation condition function or data binding.", "properties": { "valid": { "type": "boolean", "description": "Whether the check passed." }, "code": { "type": "string", "description": "Machine-readable error code (e.g. EXPIRED_CARD, OUT_OF_RANGE)." }, "message": { "type": "string", "description": "Human-readable error or warning message." }, "severity": { "type": "string", "enum": ["error", "warning", "info"], "default": "error", "description": "Severity level of the validation result." } }, "required": ["valid"] } } };
var BASIC_CATALOG_SCHEMA = { "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json", "protocolVersion": "1.0", "title": "A2UI Basic Catalog", "description": "Unified catalog of basic A2UI components and functions.", "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json", "instructions": 'For layout, use the Row and Column components to organize other components.\n\n## Catalog Guidelines\n\n1. String Concatenation & Formatting: A2UI does not support binary operators like \'+\' or formatting symbols. To concatenate strings or dynamically inject data bindings into text, you must use the catalog function `formatString(value)` where the value string contains placeholders formatted as `${expression}`:\n   formatString("Hello ${/user/name}")\n\n2. Strict Hierarchy: You must strictly adhere to the requested component nesting and hierarchy. If the prompt specifies that a component is \'inside\' or \'contained in\' another component, you MUST place it as a child of that specific component, not as a sibling or in a different container.\n\n3. Validation Checks: When components support validation checks, specify any custom error messages directly as the \'message\' inside the check. Do NOT create separate text-display components to display validation errors.\n\n## Examples\n\nExample 1: Dynamic text form\n```json\n[\n  {\n    "version": "1.0",\n    "createSurface": {\n      "surfaceId": "main",\n      "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",\n      "components": [\n        {\n          "id": "root",\n          "component": "Column",\n          "children": ["repField", "valueField"]\n        },\n        {\n          "id": "repField",\n          "component": "TextField",\n          "label": "Representative",\n          "value": {"@path": "/form/rep"},\n          "placeholder": "Enter name"\n        },\n        {\n          "id": "valueField",\n          "component": "TextField",\n          "label": "Deal Value",\n          "value": {"@path": "/form/value"},\n          "placeholder": "0.00",\n          "variant": "number",\n          "@checks": [\n            {\n              "condition": {\n                "@call": "required",\n                "args": {"value": {"@path": "/form/value"}}\n              },\n              "message": "Deal value is required."\n            }\n          ]\n        }\n      ],\n      "dataModel": {\n        "form": {\n          "rep": "John Doe",\n          "value": 1500.00\n        }\n      }\n    }\n  }\n]\n```\n\nExample 2: Dynamic list with templates\n```json\n[\n  {\n    "version": "1.0",\n    "createSurface": {\n      "surfaceId": "main",\n      "catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",\n      "components": [\n        {\n          "id": "root",\n          "component": "Card",\n          "child": "breedList"\n        },\n        {\n          "id": "breedList",\n          "component": "List",\n          "children": {\n            "path": "/breeds",\n            "componentId": "breedTemplate"\n          },\n          "direction": "horizontal"\n        },\n        {\n          "id": "breedTemplate",\n          "component": "Image",\n          "url": {"@path": "url"}\n        }\n      ],\n      "dataModel": {\n        "breeds": [\n          {\n            "url": "https://example.com/poodle.jpg"\n          },\n          {\n            "url": "https://example.com/lab.jpg"\n          }\n        ]\n      }\n    }\n  }\n]\n```', "components": { "Text": { "type": "object", "properties": { "component": { "const": "Text" }, "text": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The text content to display. While simple Markdown formatting is supported (i.e. without HTML, images, or links), utilizing dedicated UI components is generally preferred for a richer and more structured presentation." }, "variant": { "type": "string", "description": "A hint for the base text style.", "enum": ["caption", "body"], "default": "body" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "text"] }, "Image": { "type": "object", "properties": { "component": { "const": "Image" }, "url": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The URL of the image to display." }, "description": { "$ref": "common_types.json#/$defs/DynamicString", "description": "Accessibility text for the image." }, "fit": { "type": "string", "description": "Specifies how the image should be resized to fit its container. This corresponds to the CSS 'object-fit' property.", "enum": ["contain", "cover", "fill", "none", "scaleDown"], "default": "fill" }, "variant": { "type": "string", "description": "A hint for the image size and style.", "enum": ["icon", "avatar", "smallFeature", "mediumFeature", "largeFeature", "header"], "default": "mediumFeature" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "url"] }, "Icon": { "type": "object", "properties": { "component": { "const": "Icon" }, "name": { "description": "The name of the icon to display.", "oneOf": [{ "type": "string", "enum": ["accountCircle", "add", "arrowBack", "arrowForward", "attachFile", "calendarToday", "call", "camera", "check", "close", "delete", "download", "edit", "event", "error", "fastForward", "favorite", "favoriteOff", "folder", "help", "home", "info", "locationOn", "lock", "lockOpen", "mail", "menu", "moreVert", "moreHoriz", "notificationsOff", "notifications", "pause", "payment", "person", "phone", "photo", "play", "print", "refresh", "rewind", "search", "send", "settings", "share", "shoppingCart", "skipNext", "skipPrevious", "star", "starHalf", "starOff", "stop", "upload", "visibility", "visibilityOff", "volumeDown", "volumeMute", "volumeOff", "volumeUp", "warning"] }, { "type": "object", "properties": { "svgPath": { "$ref": "common_types.json#/$defs/DynamicString" } }, "required": ["svgPath"], "additionalProperties": false }, { "$ref": "common_types.json#/$defs/DataBinding" }] }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "name"] }, "Video": { "type": "object", "properties": { "component": { "const": "Video" }, "url": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The URL of the video to display." }, "posterUrl": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The URL of the poster image to display before the video plays." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "url"] }, "AudioPlayer": { "type": "object", "properties": { "component": { "const": "AudioPlayer" }, "url": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The URL of the audio to be played." }, "description": { "description": "A description of the audio, such as a title or summary.", "$ref": "common_types.json#/$defs/DynamicString" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "url"] }, "Row": { "type": "object", "description": "A layout component that arranges its children horizontally. To create a grid layout, nest Columns within this Row.", "properties": { "component": { "const": "Row" }, "children": { "description": "Defines the children. Use an array of strings for a fixed set of children, or a template object to generate children from a data list. Children cannot be defined inline, they must be referred to by ID.", "$ref": "common_types.json#/$defs/ChildList" }, "justify": { "type": "string", "description": "Defines the arrangement of children along the main axis (horizontally). Use 'spaceBetween' to push items to the edges, or 'start'/'end'/'center' to pack them together.", "enum": ["center", "end", "spaceAround", "spaceBetween", "spaceEvenly", "start", "stretch"], "default": "start" }, "align": { "type": "string", "description": "Defines the alignment of children along the cross axis (vertically). This is similar to the CSS 'align-items' property, but uses camelCase values (e.g., 'start').", "enum": ["start", "center", "end", "stretch"], "default": "stretch" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "children"] }, "Column": { "type": "object", "description": "A layout component that arranges its children vertically. To create a grid layout, nest Rows within this Column.", "properties": { "component": { "const": "Column" }, "children": { "description": "Defines the children. Use an array of strings for a fixed set of children, or a template object to generate children from a data list. Children cannot be defined inline, they must be referred to by ID.", "$ref": "common_types.json#/$defs/ChildList" }, "justify": { "type": "string", "description": "Defines the arrangement of children along the main axis (vertically). Use 'spaceBetween' to push items to the edges (e.g. header at top, footer at bottom), or 'start'/'end'/'center' to pack them together.", "enum": ["start", "center", "end", "spaceBetween", "spaceAround", "spaceEvenly", "stretch"], "default": "start" }, "align": { "type": "string", "description": "Defines the alignment of children along the cross axis (horizontally). This is similar to the CSS 'align-items' property.", "enum": ["center", "end", "start", "stretch"], "default": "stretch" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "children"] }, "List": { "type": "object", "properties": { "component": { "const": "List" }, "children": { "description": "Defines the children. Use an array of strings for a fixed set of children, or a template object to generate children from a data list.", "$ref": "common_types.json#/$defs/ChildList" }, "direction": { "type": "string", "description": "The direction in which the list items are laid out.", "enum": ["vertical", "horizontal"], "default": "vertical" }, "align": { "type": "string", "description": "Defines the alignment of children along the cross axis.", "enum": ["start", "center", "end", "stretch"], "default": "stretch" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "children"] }, "Card": { "type": "object", "properties": { "component": { "const": "Card" }, "child": { "$ref": "common_types.json#/$defs/Child", "description": "The ID of the single child component to be rendered inside the card. To display multiple elements, you MUST wrap them in a layout component (like Column or Row) and pass that container's ID here. Do NOT pass multiple IDs or a non-existent ID." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "child"] }, "Tabs": { "type": "object", "properties": { "component": { "const": "Tabs" }, "tabs": { "type": "array", "description": "An array of objects, where each object defines a tab with a title and a child component.", "minItems": 1, "items": { "type": "object", "properties": { "title": { "description": "The tab title.", "$ref": "common_types.json#/$defs/DynamicString" }, "child": { "$ref": "common_types.json#/$defs/Child", "description": "The ID of the child component." } }, "required": ["title", "child"], "additionalProperties": false } }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "tabs"] }, "Modal": { "type": "object", "properties": { "component": { "const": "Modal" }, "trigger": { "$ref": "common_types.json#/$defs/Child", "description": "The ID of the component that opens the modal when interacted with (e.g., a button)." }, "content": { "$ref": "common_types.json#/$defs/Child", "description": "The ID of the component to be displayed inside the modal." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "trigger", "content"] }, "Divider": { "type": "object", "properties": { "component": { "const": "Divider" }, "axis": { "type": "string", "description": "The orientation of the divider.", "enum": ["horizontal", "vertical"], "default": "horizontal" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component"] }, "Button": { "type": "object", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "Button" }, "child": { "$ref": "common_types.json#/$defs/Child", "description": "The ID of the child component. Use a 'Text' component for a labeled button. Only use an 'Icon' if the requirements explicitly ask for an icon-only button." }, "variant": { "type": "string", "description": "A hint for the button style. If omitted, a default button style is used. 'primary' indicates this is the main call-to-action button. 'borderless' means the button has no visual border or background, making its child content appear like a clickable link.", "enum": ["default", "primary", "borderless"], "default": "default" }, "action": { "$ref": "common_types.json#/$defs/Action" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "child", "action"] }] }, "TextField": { "type": "object", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "TextField" }, "label": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The text label for the input field." }, "value": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The value of the text field." }, "placeholder": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The placeholder text for the input field." }, "variant": { "type": "string", "description": "The type of input field to display.", "enum": ["longText", "number", "shortText", "obscured"], "default": "shortText" }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "label", "value"] }] }, "CheckBox": { "type": "object", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "CheckBox" }, "label": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The text to display next to the checkbox." }, "value": { "$ref": "common_types.json#/$defs/DynamicBoolean", "description": "The current state of the checkbox (true for checked, false for unchecked)." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "label", "value"] }] }, "ChoicePicker": { "type": "object", "description": "A component that allows selecting one or more options from a list.", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "ChoicePicker" }, "label": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The label for the group of options." }, "variant": { "type": "string", "description": "A hint for how the choice picker should be displayed and behave.", "enum": ["multipleSelection", "mutuallyExclusive"], "default": "mutuallyExclusive" }, "options": { "type": "array", "description": "The list of available options to choose from.", "items": { "type": "object", "properties": { "label": { "description": "The text to display for this option.", "$ref": "common_types.json#/$defs/DynamicString" }, "value": { "type": "string", "description": "The stable value associated with this option." } }, "required": ["label", "value"], "additionalProperties": false } }, "value": { "$ref": "common_types.json#/$defs/DynamicStringList", "description": "The list of currently selected values. This should be bound to a string array in the data model." }, "displayStyle": { "type": "string", "description": "The display style of the component.", "enum": ["checkbox", "chips"], "default": "checkbox" }, "filterable": { "type": "boolean", "description": "If true, displays a search input to filter the options.", "default": false }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "options", "value"] }] }, "Slider": { "type": "object", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "Slider" }, "label": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The label for the slider." }, "min": { "type": "number", "description": "The minimum value of the slider.", "default": 0 }, "max": { "type": "number", "description": "The maximum value of the slider." }, "value": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "The current value of the slider." }, "steps": { "type": "integer", "minimum": 1, "description": "The number of discrete divisions in the slider range. If specified, the slider will snap to discrete values." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "value", "max"] }] }, "DateTimeInput": { "type": "object", "allOf": [{ "$ref": "common_types.json#/$defs/Checkable" }, { "type": "object", "properties": { "component": { "const": "DateTimeInput" }, "value": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The selected date and/or time value in ISO 8601 format. If not yet set, initialize with an empty string." }, "enableDate": { "type": "boolean", "description": "If true, allows the user to select a date.", "default": false }, "enableTime": { "type": "boolean", "description": "If true, allows the user to select a time.", "default": false }, "min": { "allOf": [{ "$ref": "common_types.json#/$defs/DynamicString" }, { "if": { "type": "string" }, "then": { "oneOf": [{ "format": "date" }, { "format": "time" }, { "format": "date-time" }] } }], "description": "The minimum allowed date/time in ISO 8601 format." }, "max": { "allOf": [{ "$ref": "common_types.json#/$defs/DynamicString" }, { "if": { "type": "string" }, "then": { "oneOf": [{ "format": "date" }, { "format": "time" }, { "format": "date-time" }] } }], "description": "The maximum allowed date/time in ISO 8601 format." }, "label": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The text label for the input field." }, "weight": { "$ref": "#/$defs/Weight" } }, "required": ["component", "value"] }] } }, "functions": { "required": { "type": "object", "description": "Checks that the value is not null, undefined, or empty.", "returnType": "validationResult", "properties": { "@call": { "const": "required" }, "args": { "type": "object", "properties": { "value": { "description": "The value to check." } }, "required": ["value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "regex": { "type": "object", "description": "Checks that the value matches a regular expression string.", "returnType": "validationResult", "properties": { "@call": { "const": "regex" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicString" }, "pattern": { "type": "string", "description": "The regular expression to search for in the value. Uses the A2UI regex dialect: a portable subset of ECMAScript pattern syntax in Unicode mode with no flags. Matching is case-sensitive, '.' excludes line terminators, and '^' and '$' match only at the ends of the value. Backreferences, lookbehind, named groups and '\\p{...}' are not allowed. Patterns longer than 256 code points or that could backtrack catastrophically are rejected." } }, "required": ["value", "pattern"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "length": { "type": "object", "description": "Checks string length constraints.", "returnType": "validationResult", "properties": { "@call": { "const": "length" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicString" }, "min": { "type": "integer", "minimum": 0, "description": "The minimum allowed length." }, "max": { "type": "integer", "minimum": 0, "description": "The maximum allowed length." } }, "required": ["value"], "anyOf": [{ "required": ["min"] }, { "required": ["max"] }], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "numeric": { "type": "object", "description": "Checks numeric range constraints.", "returnType": "validationResult", "properties": { "@call": { "const": "numeric" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicNumber" }, "min": { "type": "number", "description": "The minimum allowed value." }, "max": { "type": "number", "description": "The maximum allowed value." } }, "required": ["value"], "anyOf": [{ "required": ["min"] }, { "required": ["max"] }], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "email": { "type": "object", "description": "Checks that the value is a valid email address.", "returnType": "validationResult", "properties": { "@call": { "const": "email" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicString" } }, "required": ["value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "formatString": { "type": "object", "description": "Performs string interpolation of data model values and other functions in the catalog functions list and returns the resulting string. The value string can contain interpolated expressions in the `${expression}` format. Supported expression types include: JSON Pointer paths to the data model (e.g., `${/absolute/path}` or `${relative/path}`), and renderer-side function calls (e.g., `${now()}`). Function arguments must be named (e.g., `${formatDate(value:${/currentDate}, format:'MM-dd')}`). To include a literal `${` sequence, escape it as `\\${`.", "returnType": "string", "properties": { "@call": { "const": "formatString" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicString" } }, "required": ["value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "formatNumber": { "type": "object", "description": "Formats a number with the specified grouping and decimal precision.", "returnType": "string", "properties": { "@call": { "const": "formatNumber" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "The number to format." }, "decimals": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "Optional. The number of decimal places to show. Defaults to 0 or 2 depending on locale." }, "grouping": { "$ref": "common_types.json#/$defs/DynamicBoolean", "description": "Optional. If true, uses locale-specific grouping separators (e.g. '1,000'). If false, returns raw digits (e.g. '1000'). Defaults to true." } }, "required": ["value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "formatCurrency": { "type": "object", "description": "Formats a number as a currency string.", "returnType": "string", "properties": { "@call": { "const": "formatCurrency" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "The monetary amount." }, "currency": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The ISO 4217 currency code (e.g., 'USD', 'EUR')." }, "decimals": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "Optional. The number of decimal places to show. Defaults to 0 or 2 depending on locale." }, "grouping": { "$ref": "common_types.json#/$defs/DynamicBoolean", "description": "Optional. If true, uses locale-specific grouping separators (e.g. '1,000'). If false, returns raw digits (e.g. '1000'). Defaults to true." } }, "required": ["currency", "value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "formatDate": { "type": "object", "description": "Formats a timestamp into a string using a pattern.", "returnType": "string", "properties": { "@call": { "const": "formatDate" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicValue", "description": "The date to format." }, "format": { "$ref": "common_types.json#/$defs/DynamicString", "description": "A Unicode TR35 date pattern string.\n\nToken Reference:\n- Year: 'yy' (26), 'yyyy' (2026)\n- Month: 'M' (1), 'MM' (01), 'MMM' (Jan), 'MMMM' (January)\n- Day: 'd' (1), 'dd' (01), 'E' (Tue), 'EEEE' (Tuesday)\n- Hour (12h): 'h' (1-12), 'hh' (01-12) - requires 'a' for AM/PM\n- Hour (24h): 'H' (0-23), 'HH' (00-23) - Military Time\n- Minute: 'mm' (00-59)\n- Second: 'ss' (00-59)\n- Period: 'a' (AM/PM)\n\nExamples:\n- 'MMM dd, yyyy' -> 'Jan 16, 2026'\n- 'HH:mm' -> '14:30' (Military)\n- 'h:mm a' -> '2:30 PM'\n- 'EEEE, d MMMM' -> 'Friday, 16 January'" } }, "required": ["format", "value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "pluralize": { "type": "object", "description": "Returns a localized string based on the Common Locale Data Repository (CLDR) plural category of the count (zero, one, two, few, many, other). Requires an 'other' fallback. For English, just use 'one' and 'other'.", "returnType": "string", "properties": { "@call": { "const": "pluralize" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicNumber", "description": "The numeric value used to determine the plural category." }, "zero": { "$ref": "common_types.json#/$defs/DynamicString", "description": "String for the 'zero' category (e.g., 0 items)." }, "one": { "$ref": "common_types.json#/$defs/DynamicString", "description": "String for the 'one' category (e.g., 1 item)." }, "two": { "$ref": "common_types.json#/$defs/DynamicString", "description": "String for the 'two' category (used in Arabic, Welsh, etc.)." }, "few": { "$ref": "common_types.json#/$defs/DynamicString", "description": "String for the 'few' category (e.g., small groups in Slavic languages)." }, "many": { "$ref": "common_types.json#/$defs/DynamicString", "description": "String for the 'many' category (e.g., large groups in various languages)." }, "other": { "$ref": "common_types.json#/$defs/DynamicString", "description": "The default/fallback string (used for general plural cases)." } }, "required": ["value", "other"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "openUrl": { "type": "object", "description": "Opens the specified URL in a browser or handler (requires user activation). This function has no return value.", "returnType": "void", "requiresUserActivation": true, "properties": { "@call": { "const": "openUrl" }, "args": { "type": "object", "properties": { "url": { "description": "The URL to open.", "oneOf": [{ "type": "string", "format": "uri" }, { "$ref": "common_types.json#/$defs/DataBinding" }, { "$ref": "common_types.json#/$defs/FunctionCall" }] } }, "required": ["url"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "and": { "type": "object", "description": "Performs a logical AND operation on a list of boolean values.", "returnType": "boolean", "properties": { "@call": { "const": "and" }, "args": { "type": "object", "properties": { "values": { "type": "array", "description": "The list of boolean values to evaluate.", "items": { "$ref": "common_types.json#/$defs/DynamicBoolean" }, "minItems": 2 } }, "required": ["values"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "or": { "type": "object", "description": "Performs a logical OR operation on a list of boolean values.", "returnType": "boolean", "properties": { "@call": { "const": "or" }, "args": { "type": "object", "properties": { "values": { "type": "array", "description": "The list of boolean values to evaluate.", "items": { "$ref": "common_types.json#/$defs/DynamicBoolean" }, "minItems": 2 } }, "required": ["values"], "unevaluatedProperties": false } }, "required": ["@call", "args"] }, "not": { "type": "object", "description": "Performs a logical NOT operation on a boolean value.", "returnType": "boolean", "properties": { "@call": { "const": "not" }, "args": { "type": "object", "properties": { "value": { "$ref": "common_types.json#/$defs/DynamicBoolean", "description": "The boolean value to negate." } }, "required": ["value"], "unevaluatedProperties": false } }, "required": ["@call", "args"] } }, "$defs": { "anyComponent": { "oneOf": [{ "$ref": "#/components/Text" }, { "$ref": "#/components/Image" }, { "$ref": "#/components/Icon" }, { "$ref": "#/components/Video" }, { "$ref": "#/components/AudioPlayer" }, { "$ref": "#/components/Row" }, { "$ref": "#/components/Column" }, { "$ref": "#/components/List" }, { "$ref": "#/components/Card" }, { "$ref": "#/components/Tabs" }, { "$ref": "#/components/Modal" }, { "$ref": "#/components/Divider" }, { "$ref": "#/components/Button" }, { "$ref": "#/components/TextField" }, { "$ref": "#/components/CheckBox" }, { "$ref": "#/components/ChoicePicker" }, { "$ref": "#/components/Slider" }, { "$ref": "#/components/DateTimeInput" }], "discriminator": { "propertyName": "component" } }, "anyFunction": { "oneOf": [{ "$ref": "#/functions/required" }, { "$ref": "#/functions/regex" }, { "$ref": "#/functions/length" }, { "$ref": "#/functions/numeric" }, { "$ref": "#/functions/email" }, { "$ref": "#/functions/formatString" }, { "$ref": "#/functions/formatNumber" }, { "$ref": "#/functions/formatCurrency" }, { "$ref": "#/functions/formatDate" }, { "$ref": "#/functions/pluralize" }, { "$ref": "#/functions/openUrl" }, { "$ref": "#/functions/and" }, { "$ref": "#/functions/or" }, { "$ref": "#/functions/not" }] }, "Weight": { "type": "number", "description": "The relative weight of this component within a Row or Column. This is similar to the CSS 'flex-grow' property. Note: this may ONLY be set when the component is a direct descendant of a Row or Column." } } };

// ../sdk/js/dist/a2ui/stamp.js
var A2UI_VERSION = "1.0";
var VERSION_PATTERN = /^v?(\d+)\.(\d+)(?:\.(\d+))?$/;
function readsBelowV1(version) {
  const parts = VERSION_PATTERN.exec(version);
  return parts !== null && Number(parts[1]) < 1;
}
function readsAboveV1(version) {
  const parts = VERSION_PATTERN.exec(version);
  if (parts === null)
    return false;
  const [major, minor, patch] = [parts[1], parts[2], parts[3] ?? "0"].map(Number);
  return major > 1 || major === 1 && (minor > 0 || patch > 0);
}
function readA2uiStamp(message) {
  if (typeof message !== "object" || message === null || Array.isArray(message))
    return void 0;
  const stamp = message.version;
  if (typeof stamp !== "string")
    return void 0;
  return {
    stamp,
    current: stamp === A2UI_VERSION,
    older: readsBelowV1(stamp),
    newer: readsAboveV1(stamp)
  };
}

// ../sdk/js/dist/hostExports.generated.js
var HOST_EXPORTS = {
  react: [
    "Activity",
    "Children",
    "Component",
    "Fragment",
    "Profiler",
    "PureComponent",
    "StrictMode",
    "Suspense",
    "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
    "__COMPILER_RUNTIME",
    "act",
    "cache",
    "cacheSignal",
    "captureOwnerStack",
    "cloneElement",
    "createContext",
    "createElement",
    "createRef",
    "default",
    "forwardRef",
    "isValidElement",
    "lazy",
    "memo",
    "startTransition",
    "unstable_useCacheRefresh",
    "use",
    "useActionState",
    "useCallback",
    "useContext",
    "useDebugValue",
    "useDeferredValue",
    "useEffect",
    "useEffectEvent",
    "useId",
    "useImperativeHandle",
    "useInsertionEffect",
    "useLayoutEffect",
    "useMemo",
    "useOptimistic",
    "useReducer",
    "useRef",
    "useState",
    "useSyncExternalStore",
    "useTransition",
    "version"
  ],
  "react/jsx-runtime": ["Fragment", "default", "jsx", "jsxs"],
  "react-dom": [
    "__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
    "createPortal",
    "default",
    "flushSync",
    "preconnect",
    "prefetchDNS",
    "preinit",
    "preinitModule",
    "preload",
    "preloadModule",
    "requestFormReset",
    "unstable_batchedUpdates",
    "useFormState",
    "useFormStatus",
    "version"
  ],
  "react-dom/client": ["createRoot", "default", "hydrateRoot", "version"],
  zod: [
    "BRAND",
    "DIRTY",
    "EMPTY_PATH",
    "INVALID",
    "NEVER",
    "OK",
    "ParseStatus",
    "Schema",
    "ZodAny",
    "ZodArray",
    "ZodBigInt",
    "ZodBoolean",
    "ZodBranded",
    "ZodCatch",
    "ZodDate",
    "ZodDefault",
    "ZodDiscriminatedUnion",
    "ZodEffects",
    "ZodEnum",
    "ZodError",
    "ZodFirstPartyTypeKind",
    "ZodFunction",
    "ZodIntersection",
    "ZodIssueCode",
    "ZodLazy",
    "ZodLiteral",
    "ZodMap",
    "ZodNaN",
    "ZodNativeEnum",
    "ZodNever",
    "ZodNull",
    "ZodNullable",
    "ZodNumber",
    "ZodObject",
    "ZodOptional",
    "ZodParsedType",
    "ZodPipeline",
    "ZodPromise",
    "ZodReadonly",
    "ZodRecord",
    "ZodSchema",
    "ZodSet",
    "ZodString",
    "ZodSymbol",
    "ZodTransformer",
    "ZodTuple",
    "ZodType",
    "ZodUndefined",
    "ZodUnion",
    "ZodUnknown",
    "ZodVoid",
    "addIssueToContext",
    "any",
    "array",
    "bigint",
    "boolean",
    "coerce",
    "custom",
    "date",
    "datetimeRegex",
    "default",
    "defaultErrorMap",
    "discriminatedUnion",
    "effect",
    "enum",
    "function",
    "getErrorMap",
    "getParsedType",
    "instanceof",
    "intersection",
    "isAborted",
    "isAsync",
    "isDirty",
    "isValid",
    "late",
    "lazy",
    "literal",
    "makeIssue",
    "map",
    "nan",
    "nativeEnum",
    "never",
    "null",
    "nullable",
    "number",
    "object",
    "objectUtil",
    "oboolean",
    "onumber",
    "optional",
    "ostring",
    "pipeline",
    "preprocess",
    "promise",
    "quotelessJson",
    "record",
    "set",
    "setErrorMap",
    "strictObject",
    "string",
    "symbol",
    "transformer",
    "tuple",
    "undefined",
    "union",
    "unknown",
    "util",
    "void",
    "z"
  ],
  "@a2ui/react": [
    "A2uiSurface",
    "MarkdownComponentContext",
    "MarkdownContext",
    "createBinderlessComponentImplementation",
    "createComponentImplementation",
    "useA2uiSurface",
    "useMarkdownRenderer",
    "useNodeView",
    "useSignalValue"
  ],
  "@a2ui/web_core/v1_0": [
    "A2uiAudioPlayer",
    "A2uiButton",
    "A2uiCard",
    "A2uiCatalogError",
    "A2uiCheckBox",
    "A2uiChoicePicker",
    "A2uiColumn",
    "A2uiController",
    "A2uiDataError",
    "A2uiDateTimeInput",
    "A2uiDivider",
    "A2uiError",
    "A2uiExpressionError",
    "A2uiIcon",
    "A2uiImage",
    "A2uiIntegrityError",
    "A2uiList",
    "A2uiLitElement",
    "A2uiModal",
    "A2uiRecursionError",
    "A2uiRow",
    "A2uiRpcError",
    "A2uiSlider",
    "A2uiStateError",
    "A2uiTabs",
    "A2uiText",
    "A2uiTextField",
    "A2uiValidationError",
    "A2uiVideo",
    "AccessibilityAttributesSchema",
    "ActionMessageSchema",
    "ActionSchema",
    "AgentFunction",
    "AgentFunctionResponseMessageSchema",
    "AgentToRendererMessageSchema",
    "AndApi",
    "AndImplementation",
    "AnyComponentSchema",
    "AudioPlayerApi",
    "BASIC_COMPONENTS",
    "BASIC_FUNCTIONS",
    "BASIC_FUNCTION_APIS",
    "BaseVersionAdapter",
    "BasicCatalogThemeSchema",
    "ButtonApi",
    "CallAgentFunctionMessageSchema",
    "CallIdSchema",
    "CallRendererFunctionMessageSchema",
    "CardApi",
    "Catalog",
    "CheckBoxApi",
    "CheckRuleSchema",
    "CheckableSchema",
    "ChildListSchema",
    "ChildSchema",
    "ChoicePickerApi",
    "ColumnApi",
    "CommonSchemas",
    "ComponentCommonSchema",
    "ComponentContext",
    "ComponentDefinitionSchema",
    "ComponentIdSchema",
    "ComponentModel",
    "ComponentsListSchema",
    "Context",
    "CreateSurfaceMessageSchema",
    "DEFAULT_CATALOG_COMPATIBILITY",
    "DataBindingSchema",
    "DataContext",
    "DataModel",
    "DateTimeInputApi",
    "DeleteSurfaceMessageSchema",
    "DividerApi",
    "DynamicBooleanSchema",
    "DynamicNumberSchema",
    "DynamicStringListSchema",
    "DynamicStringSchema",
    "DynamicValueSchema",
    "EmailApi",
    "EmailV1Point0Api",
    "EmailV1Point0Implementation",
    "ErrorMessageSchema",
    "EventEmitter",
    "ExpressionParser",
    "ExtensionsSchema",
    "FormatCurrencyApi",
    "FormatCurrencyImplementation",
    "FormatDateApi",
    "FormatDateImplementation",
    "FormatNumberApi",
    "FormatNumberImplementation",
    "FormatStringApi",
    "FormatStringImplementation",
    "FunctionCallSchema",
    "FunctionCallValidationSchemaSchema",
    "FunctionCommonSchema",
    "FunctionDefinitionSchema",
    "FunctionResponseSchema",
    "GenericBinder",
    "IconApi",
    "ImageApi",
    "IndexApi",
    "IndexImplementation",
    "IndexSystemFunctionSchema",
    "JsonComponentApi",
    "JsonFunctionApi",
    "LeafDefinitionSchema",
    "LengthApi",
    "LengthV1Point0Api",
    "LengthV1Point0Implementation",
    "ListApi",
    "MAX_ARRAY_INDEX",
    "MAX_DYNAMIC_CHILD_LIST_SIZE",
    "MAX_DYNAMIC_VALUE_DEPTH",
    "MAX_EXPRESSION_PARTS",
    "MAX_EXPRESSION_TEMPLATE_LENGTH",
    "MAX_GLOBAL_DEPTH",
    "MAX_REGEX_PATTERN_CODE_POINTS",
    "MAX_REGEX_VALUE_CODE_POINTS",
    "MessageProcessor",
    "ModalApi",
    "NodeResolver",
    "NotApi",
    "NotImplementation",
    "NumericApi",
    "NumericV1Point0Api",
    "NumericV1Point0Implementation",
    "OpenUrlApi",
    "OpenUrlImplementation",
    "OrApi",
    "OrImplementation",
    "PLACEHOLDER_TYPE",
    "PayloadValidator",
    "PluralizeApi",
    "PluralizeImplementation",
    "RELAXED_PATH_PATTERN",
    "RELAXED_VALIDATION",
    "RegexApi",
    "RegexSyntaxError",
    "RegexV1Point0Api",
    "RegexV1Point0Implementation",
    "RendererCapabilitiesSchema",
    "RendererFunctionResponseMessageSchema",
    "RendererToAgentMessageSchema",
    "RequiredApi",
    "RequiredV1Point0Api",
    "RequiredV1Point0Implementation",
    "ResolvedBinding",
    "RowApi",
    "RpcErrorCode",
    "RpcHandler",
    "STRICT_VALIDATION",
    "SUPPORTED_PROTOCOL_VERSIONS",
    "SYSTEM_FUNCTIONS",
    "Schemas",
    "SliderApi",
    "SpecVersion",
    "SurfaceComponentsModel",
    "SurfaceGroupModel",
    "SurfaceModel",
    "SurfaceSchema",
    "TabsApi",
    "TemplateChildListSchema",
    "TextApi",
    "TextFieldApi",
    "ThemeSchema",
    "UpdateComponentsMessageSchema",
    "UpdateDataModelMessageSchema",
    "V08_CHILD_REF_OPTIONS",
    "V09_CHILD_REF_OPTIONS",
    "V10RendererCapabilitiesSchema",
    "V10_CHILD_REF_OPTIONS",
    "V10_SPEC_FUNCTION_APIS",
    "V10_STANDARD_DEFS",
    "V10_VALIDATION_FUNCTION_APIS",
    "V10_VALIDATION_FUNCTION_IMPLEMENTATIONS",
    "ValidationResultSchema",
    "VersionAdapterFactory",
    "VideoApi",
    "WeightSchema",
    "WritableBinding",
    "_PRIVATE_DEFAULT_SIGNAL_IMPLEMENTATION",
    "analyzeChildRefSchema",
    "analyzeRegex",
    "assertUax31Identifier",
    "basicCatalog",
    "batchWrite",
    "bindHostAccessibility",
    "buildComponentRefMap",
    "checkRegexSafety",
    "childList",
    "childRefKindOf",
    "cloneMetadata",
    "componentId",
    "computeColorVariant",
    "computed",
    "createAccessibilityTargets",
    "createBasicCatalogFunctions",
    "createFormatCurrencyImplementation",
    "createFormatDateImplementation",
    "createFormatNumberImplementation",
    "createFunctionImplementation",
    "createPluralizeImplementation",
    "defaultVersionAdapterFactory",
    "dynamicBoolean",
    "dynamicNumber",
    "dynamicString",
    "dynamicStringList",
    "dynamicValue",
    "effect",
    "extractEnvelopeErrorContext",
    "extractRefFields",
    "formatZodIssue",
    "getComponentReferences",
    "getKnownSchemaKeys",
    "getMarkdownRenderer",
    "getSafeChildList",
    "getValue",
    "injectBasicCatalogStyles",
    "isAgentFunction",
    "isCatalogVersionCompatible",
    "isChildListSchema",
    "isChildOrChildListSchema",
    "isChildSchema",
    "isComponentNode",
    "isSignal",
    "isSingleAtKey",
    "isValidCssColor",
    "isValidUax31Identifier",
    "isWebComponentImplementation",
    "isWritable",
    "mapErrorToRendererMessage",
    "markChildRef",
    "markdown",
    "metadataEquals",
    "normalizeJsonPointer",
    "parseRegexSubset",
    "peekValue",
    "registerKnownActionsProvider",
    "registerUniversalElement",
    "renderA2uiNode",
    "resolveContextIndex",
    "sameBinding",
    "sanitizeMediaUrl",
    "scrapeComponentBehavior",
    "scrapeSchemaBehavior",
    "setMarkdownRenderer",
    "setSignalImplementation",
    "setValue",
    "signal",
    "spec",
    "specDef",
    "unescapeObjectKey",
    "validateFunctionArgs",
    "validateMetadata",
    "validateRecursionAndPaths",
    "validateReservedDirectives"
  ],
  "@a2ui/web_core/catalogs/basic/v1": [
    "A2uiAudioPlayer",
    "A2uiButton",
    "A2uiCard",
    "A2uiCheckBox",
    "A2uiChoicePicker",
    "A2uiColumn",
    "A2uiDateTimeInput",
    "A2uiDivider",
    "A2uiIcon",
    "A2uiImage",
    "A2uiList",
    "A2uiModal",
    "A2uiRow",
    "A2uiSlider",
    "A2uiTabs",
    "A2uiText",
    "A2uiTextField",
    "A2uiVideo",
    "AndApi",
    "AndImplementation",
    "AudioPlayerApi",
    "BASIC_COMPONENTS",
    "BASIC_FUNCTIONS",
    "BASIC_FUNCTION_APIS",
    "BasicCatalogThemeSchema",
    "ButtonApi",
    "CardApi",
    "CheckBoxApi",
    "ChoicePickerApi",
    "ColumnApi",
    "Context",
    "DateTimeInputApi",
    "DividerApi",
    "EmailApi",
    "FormatCurrencyApi",
    "FormatCurrencyImplementation",
    "FormatDateApi",
    "FormatDateImplementation",
    "FormatNumberApi",
    "FormatNumberImplementation",
    "FormatStringApi",
    "FormatStringImplementation",
    "IconApi",
    "ImageApi",
    "LengthApi",
    "ListApi",
    "ModalApi",
    "NotApi",
    "NotImplementation",
    "NumericApi",
    "OpenUrlApi",
    "OpenUrlImplementation",
    "OrApi",
    "OrImplementation",
    "PluralizeApi",
    "PluralizeImplementation",
    "RegexApi",
    "RequiredApi",
    "RowApi",
    "SliderApi",
    "TabsApi",
    "TextApi",
    "TextFieldApi",
    "ThemeSchema",
    "V10_SPEC_FUNCTION_APIS",
    "VideoApi",
    "WeightSchema",
    "basicCatalog",
    "computeColorVariant",
    "createBasicCatalogFunctions",
    "createFormatCurrencyImplementation",
    "createFormatDateImplementation",
    "createFormatNumberImplementation",
    "createPluralizeImplementation",
    "getMarkdownRenderer",
    "injectBasicCatalogStyles",
    "isValidCssColor",
    "markdown",
    "setMarkdownRenderer"
  ],
  "@a2ui/web_core/universal/host": [
    "A2UI_ELEMENT_CONNECTED_EVENT",
    "bindHostAccessibility",
    "createAccessibilityTargets",
    "dispatchA2uiElementConnected",
    "getMarkdownRenderer",
    "isWebComponentImplementation",
    "registerUniversalElement",
    "setMarkdownRenderer"
  ]
};

// ../sdk/js/dist/catalog.js
var A2UI_EXTENSION_BASE = "https://a2ui.org/a2a-extension/a2ui/";
var A2UI_EXTENSION_URI = `${A2UI_EXTENSION_BASE}v${A2UI_VERSION}`;
var A2UI_RENDERER_CAPABILITIES_KEY = "a2uiRendererCapabilities";
var HOST_INTERFACE_VERSION = `0.18.0-v${A2UI_VERSION}`;
var SUPPORTED_HOST_INTERFACES = [HOST_INTERFACE_VERSION];
function checkHostInterface(version, supported = SUPPORTED_HOST_INTERFACES) {
  if (supported.includes(version))
    return [];
  const list = supported.map((v) => JSON.stringify(v)).join(", ");
  return [
    `host interface ${JSON.stringify(version)} is not one the platform supplies (it supplies ${list})`
  ];
}
var HOST_INTERFACE_GLOBAL = "__a2uiverse_host__";
var HOST_SPECIFIERS = [
  "react",
  "react/jsx-runtime",
  "react-dom",
  "react-dom/client",
  "zod",
  "@a2ui/react",
  "@a2ui/web_core/v1_0",
  "@a2ui/web_core/catalogs/basic/v1",
  "@a2ui/web_core/universal/host"
];
var HOST_STYLESHEET_LOADER = "loadStylesheet";
var HOST_PACKAGES = [
  "react",
  "react-dom",
  "@a2ui/react",
  "@a2ui/web_core",
  "zod"
];
var packageOf = (specifier) => {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};
function classifySpecifier(specifier) {
  if (HOST_SPECIFIERS.includes(specifier))
    return "host";
  return HOST_PACKAGES.includes(packageOf(specifier)) ? "refuse" : "bundle";
}
var ajv2 = new Ajv20202({ allErrors: true, strict: true, allowUnionTypes: true });
var agentCapabilities = ajv2.compile(AGENT_CAPABILITIES_SCHEMA.properties[A2UI_VERSION]);
var isVersionKey = (key) => /^v?\d/.test(key);
var once = (ids) => [...new Set(ids)];
var listed = (items) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
function otherVersionsFinding(versions) {
  const newer = versions.filter((version) => !readsBelowV1(version));
  const declares2 = `the card declares A2UI ${listed(versions)}`;
  const speaks = `A2UIVerse speaks A2UI v${A2UI_VERSION}`;
  const tooNew = `${newer.length === 1 ? "is" : "are"} newer than this A2UIVerse supports`;
  if (newer.length === 0)
    return `${declares2}, which A2UIVerse no longer supports: ${speaks}`;
  if (newer.length === versions.length)
    return `${declares2}, which ${tooNew}: ${speaks}`;
  return `${declares2}, not v${A2UI_VERSION}: ${listed(newer)} ${tooNew}, and ${speaks}`;
}
function readSupportedCatalogIds(card) {
  const entries = (card.capabilities?.extensions ?? []).filter((entry) => typeof entry.uri === "string" && entry.uri.startsWith(A2UI_EXTENSION_BASE));
  const ours = entries.filter((entry) => entry.uri === A2UI_EXTENSION_URI);
  if (entries.length > 0 && ours.length === 0) {
    const versions = once(entries.map((entry) => entry.uri.slice(A2UI_EXTENSION_BASE.length)));
    const allOlder = versions.every(readsBelowV1);
    return {
      ok: false,
      errors: [otherVersionsFinding(versions)],
      otherVersions: { versions, allOlder }
    };
  }
  const ids = [];
  const errors2 = [];
  const where = `A2UI v${A2UI_VERSION} extension params`;
  for (const { params } of ours) {
    if (params === void 0)
      continue;
    const keyed = Object.keys(params).filter(isVersionKey);
    if (keyed.length > 0) {
      errors2.push(...keyed.map((key) => `${where}: keyed under ${JSON.stringify(key)}; v${A2UI_VERSION} params are read flat`));
      continue;
    }
    const found = schemaErrors(agentCapabilities, params);
    if (found.length > 0)
      errors2.push(...found.map((e) => `${where}${e}`));
    else
      ids.push(...params.supportedCatalogIds ?? []);
  }
  return errors2.length > 0 ? { ok: false, errors: errors2 } : { ok: true, value: once(ids) };
}
function rendererCapabilities(ids) {
  return { [A2UI_VERSION]: { supportedCatalogIds: [...ids] } };
}
var PUBLIC_CATALOG_IDS = [BASIC_CATALOG_ID];
function entitlementOf(handed, publicIds = PUBLIC_CATALOG_IDS) {
  return [.../* @__PURE__ */ new Set([...publicIds, ...handed])];
}

// ../sdk/js/dist/credential.js
var CREDENTIAL_TERMS = [
  "password",
  "passcode",
  "passphrase",
  "otp",
  "pin code",
  "pin input",
  "pin field",
  "pin number",
  "cvv",
  "cvc",
  "card number",
  "security code",
  "obscured"
];
function wordsOf(name) {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(/[^A-Za-z0-9]+/).filter(Boolean).join(" ").toLowerCase();
}
function credentialTermIn(name) {
  const words = ` ${wordsOf(name)} `;
  return CREDENTIAL_TERMS.find((term) => words.includes(` ${term} `));
}
var isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var LOCAL_DEF = "#/$defs/";
function catalogOptions(schema) {
  const defs = isObject(schema.$defs) ? schema.$defs : {};
  const options = /* @__PURE__ */ new Map();
  for (const [name, component] of Object.entries(schema.components ?? {})) {
    const found = /* @__PURE__ */ new Set();
    collectOptions(component, defs, found, /* @__PURE__ */ new Set());
    options.set(name, found);
  }
  return options;
}
function collectOptions(node, defs, found, visited) {
  if (Array.isArray(node)) {
    for (const item of node)
      collectOptions(item, defs, found, visited);
    return;
  }
  if (!isObject(node))
    return;
  if (Array.isArray(node.enum)) {
    for (const value of node.enum)
      if (typeof value === "string")
        found.add(value);
  }
  if (typeof node.const === "string")
    found.add(node.const);
  if (typeof node.$ref === "string" && node.$ref.startsWith(LOCAL_DEF)) {
    const name = node.$ref.slice(LOCAL_DEF.length);
    if (!visited.has(name)) {
      visited.add(name);
      collectOptions(defs[name], defs, found, visited);
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "enum" || key === "const" || key === "description" || key === "title")
      continue;
    collectOptions(value, defs, found, visited);
  }
}
var basic;
function basicCatalogOptions() {
  return basic ??= catalogOptions(BASIC_CATALOG_SCHEMA);
}
function credentialInputIn(components, options) {
  for (const component of components) {
    if (!isObject(component) || typeof component.component !== "string")
      continue;
    const type = component.component;
    const id = typeof component.id === "string" ? { id: component.id } : {};
    const typeTerm = credentialTermIn(type);
    if (typeTerm)
      return { component: type, ...id, term: typeTerm };
    const declared = options.get(type);
    for (const [prop, value] of Object.entries(component)) {
      if (prop === "id" || prop === "component")
        continue;
      const propTerm = credentialTermIn(prop);
      if (propTerm)
        return { component: type, ...id, prop, term: propTerm };
      if (typeof value !== "string" || !declared?.has(value))
        continue;
      const valueTerm = credentialTermIn(value);
      if (valueTerm)
        return { component: type, ...id, prop, value, term: valueTerm };
    }
  }
  return void 0;
}
function describeCredentialFinding(finding) {
  const component = `the ${finding.component} component`;
  if (finding.value !== void 0) {
    return `${component}'s ${finding.prop} ${JSON.stringify(finding.value)}`;
  }
  if (finding.prop !== void 0)
    return `${component}'s ${finding.prop} property`;
  return component;
}

// ../sdk/js/dist/artifact.js
import { Ajv2020 as Ajv20204 } from "ajv/dist/2020.js";

// ../sdk/js/dist/a2ui/catalogDocument.js
import { Ajv2020 as Ajv20203 } from "ajv/dist/2020.js";
import { Catalog } from "@a2ui/web_core/catalog";
var messageOf2 = (error) => error instanceof Error ? error.message : String(error);
var isObject2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var unionOf = (section, catalog) => {
  const names = Object.keys(isObject2(catalog[section]) ? catalog[section] : {});
  return names.length > 0 ? { oneOf: names.map((name) => ({ $ref: `#/${section}/${name}` })) } : false;
};
function compileErrors(catalog) {
  const catalogUri = new URL("catalog.json", String(COMMON_TYPES_SCHEMA.$id)).href;
  const defs = { ...catalog.$defs ?? {} };
  defs.anyFunction ??= unionOf("functions", catalog);
  defs.anyComponent ??= unionOf("components", catalog);
  const own = { ...catalog, $defs: defs, $id: catalogUri };
  delete own.$schema;
  const ajv5 = new Ajv20203({ allErrors: true, strict: false, validateFormats: false });
  ajv5.addSchema(COMMON_TYPES_SCHEMA);
  try {
    ajv5.addSchema(own);
  } catch (error) {
    return [`is not a JSON Schema: ${messageOf2(error)}`];
  }
  const errors2 = [];
  for (const name of Object.keys(catalog.components ?? {})) {
    try {
      ajv5.compile({ $ref: `${catalogUri}#/components/${encodeURIComponent(name)}` });
    } catch (error) {
      errors2.push(`components/${name}: ${messageOf2(error)}`);
    }
  }
  return errors2;
}
var definition;
function catalogDefinition() {
  if (!definition) {
    const ajv5 = new Ajv20203({ allErrors: true, strict: false, validateFormats: false });
    ajv5.addSchema(COMMON_TYPES_SCHEMA);
    definition = ajv5.compile(CATALOG_DEFINITION_SCHEMA);
  }
  return definition;
}
function catalogDocumentErrors(schema) {
  if (!isObject2(schema))
    return ["not a JSON object"];
  const catalog = schema;
  if (!isObject2(catalog.components))
    return ["components is not an object"];
  const errors2 = [];
  if (catalog.protocolVersion !== A2UI_VERSION) {
    errors2.push(catalog.protocolVersion === void 0 ? `declares no protocolVersion; a catalog for A2UI ${A2UI_VERSION} declares "${A2UI_VERSION}"` : `protocolVersion is ${JSON.stringify(catalog.protocolVersion)}, not "${A2UI_VERSION}"`);
  }
  const id = typeof catalog.catalogId === "string" ? catalog.catalogId : "catalog";
  try {
    Catalog.fromJson(catalog, A2UI_VERSION, id);
  } catch (error) {
    errors2.push(`does not load at A2UI ${A2UI_VERSION}: ${messageOf2(error)}`);
  }
  errors2.push(...compileErrors(catalog));
  errors2.push(...schemaErrors(catalogDefinition(), catalog).map((e) => `catalog_definition.json${e}`));
  return errors2;
}

// ../sdk/js/dist/artifact.js
var ARTIFACT_DESCRIPTOR_FILE = "artifact.json";
var RELATIVE_PATH_PATTERN = "^(?!/)(?!.*(^|/)\\.\\.(/|$))[^\\\\]+$";
var HASH_PATTERN = "^sha256-[A-Za-z0-9+/]{43}=$";
var ARTIFACT_DESCRIPTOR_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://a2uiverse.dev/contracts/catalog-artifact",
  title: "A2UIVerse catalog artifact descriptor",
  description: "artifact.json at the root of a catalog artifact (catalog.json, artifact). Written by Stellify, the pack tool; validated by the marketplace at publish, the registry at install and the client at load, with one compiled schema. Versioned with the sdk; a change to its shape is additive.",
  type: "object",
  additionalProperties: false,
  required: ["catalogId", "entry", "schema", "hostInterface", "files", "package", "packedBy"],
  properties: {
    catalogId: {
      type: "string",
      minLength: 1,
      description: "The catalog's id — CATALOG.id, equal to the catalogId inside the schema file. Not necessarily a resolvable URI (A2UI)."
    },
    entry: {
      $ref: "#/$defs/relativePath",
      description: "The one ESM, relative to the artifact's root; a key of files. It defines no custom element for an entry of its catalog."
    },
    schema: {
      $ref: "#/$defs/relativePath",
      description: "The catalog's catalog.json, relative to the artifact's root; a key of files."
    },
    hostInterface: {
      type: "string",
      pattern: "^[0-9]+\\.[0-9]+\\.[0-9]+(-v[0-9]+\\.[0-9]+)?$",
      description: "The host-module interface the entry was built against, by name: the A2UI runtime release the host lends and the A2UI version its entry points speak, as 0.18.0-v1.0."
    },
    files: {
      type: "object",
      minProperties: 2,
      propertyNames: { $ref: "#/$defs/relativePath" },
      additionalProperties: {
        type: "string",
        pattern: HASH_PATTERN,
        description: "The file's SHA-256 digest, base64, in the sha256-<base64> form."
      },
      description: "Every file of the artifact but this descriptor, by path relative to the artifact's root, with its hash. A stylesheet among them is held to the build's frames, a rule it aims at :root, html or body landing on the frame (catalog.json, artifact)."
    },
    package: {
      type: "object",
      additionalProperties: false,
      required: ["name", "version"],
      properties: {
        name: { type: "string", minLength: 1 },
        version: { type: "string", minLength: 1 }
      },
      description: "The catalog package the artifact was packed from, as its package.json names it."
    },
    packedBy: {
      type: "object",
      additionalProperties: false,
      required: ["tool", "version"],
      properties: {
        tool: { type: "string", minLength: 1 },
        version: { type: "string", minLength: 1 }
      },
      description: "The pack tool build that wrote the artifact."
    }
  },
  $defs: {
    relativePath: {
      type: "string",
      pattern: RELATIVE_PATH_PATTERN,
      description: "A path relative to the artifact's root: no leading slash, no .. segment, no backslash."
    }
  }
};
var ajv3 = new Ajv20204({ allErrors: true, strict: true, allowUnionTypes: true });
var descriptorSchema = ajv3.compile(ARTIFACT_DESCRIPTOR_SCHEMA);
function validateArtifactDescriptor(input) {
  const errors2 = schemaErrors(descriptorSchema, input);
  if (errors2.length > 0)
    return { ok: false, errors: errors2 };
  const descriptor = input;
  for (const field of ["entry", "schema"]) {
    if (!(descriptor[field] in descriptor.files)) {
      errors2.push(`/${field}: ${JSON.stringify(descriptor[field])} is not listed in files`);
    }
  }
  return errors2.length === 0 ? { ok: true, value: descriptor } : { ok: false, errors: errors2 };
}
function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(binary);
}
async function hashArtifactFile(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return `sha256-${toBase64(new Uint8Array(digest))}`;
}
async function artifactIdOf(descriptorBytes) {
  const hash = await hashArtifactFile(descriptorBytes);
  return hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function verifyArtifactFiles(descriptor, files) {
  const errors2 = [];
  for (const [path, expected] of Object.entries(descriptor.files)) {
    const bytes = files.get(path);
    if (bytes === void 0) {
      errors2.push(`${path}: listed in the descriptor but missing`);
      continue;
    }
    const actual = await hashArtifactFile(bytes);
    if (actual !== expected)
      errors2.push(`${path}: hash is ${actual}, the descriptor says ${expected}`);
  }
  for (const path of files.keys()) {
    if (!(path in descriptor.files))
      errors2.push(`${path}: present but not listed in the descriptor`);
  }
  return errors2;
}
function checkArtifactSchema(descriptor, schema) {
  if (typeof schema !== "object" || schema === null || Array.isArray(schema)) {
    return [`${descriptor.schema}: not a JSON object`];
  }
  const errors2 = [];
  const { catalogId, components } = schema;
  if (catalogId !== descriptor.catalogId) {
    errors2.push(`${descriptor.schema}: catalogId is ${JSON.stringify(catalogId)}, the descriptor says ${JSON.stringify(descriptor.catalogId)}`);
  }
  if (typeof components !== "object" || components === null || Array.isArray(components)) {
    errors2.push(`${descriptor.schema}: components is not an object`);
  }
  return errors2;
}
function checkCatalogDocument(schema) {
  return catalogDocumentErrors(schema);
}

// ../sdk/js/dist/gate.js
async function gateArtifact(files, index) {
  const label = `catalog artifact ${index + 1}`;
  const raw = files.get(ARTIFACT_DESCRIPTOR_FILE);
  if (!raw)
    return { findings: [`${label}: no ${ARTIFACT_DESCRIPTOR_FILE}`] };
  const json = parseJson(raw);
  if (!json.ok)
    return { findings: [`${label}: ${ARTIFACT_DESCRIPTOR_FILE}: ${json.error}`] };
  const read = validateArtifactDescriptor(json.value);
  if (!read.ok) {
    return { findings: read.errors.map((e) => `${label}: ${ARTIFACT_DESCRIPTOR_FILE}: ${e}`) };
  }
  const descriptor = read.value;
  const at = `${label} (${descriptor.catalogId})`;
  const findings = [];
  const listed2 = new Map(files);
  listed2.delete(ARTIFACT_DESCRIPTOR_FILE);
  findings.push(...(await verifyArtifactFiles(descriptor, listed2)).map((e) => `${at}: ${e}`));
  findings.push(...checkHostInterface(descriptor.hostInterface).map((e) => `${at}: ${e}`));
  const schemaBytes = listed2.get(descriptor.schema);
  if (schemaBytes) {
    const schema = parseJson(schemaBytes);
    if (!schema.ok) {
      findings.push(`${at}: ${descriptor.schema}: ${schema.error}`);
    } else {
      findings.push(...checkArtifactSchema(descriptor, schema.value).map((e) => `${at}: ${e}`));
      findings.push(...checkCatalogDocument(schema.value).map((e) => `${at}: ${descriptor.schema}: ${e}`));
    }
  }
  if (findings.length > 0)
    return { findings, catalogId: descriptor.catalogId };
  return {
    findings,
    catalogId: descriptor.catalogId,
    artifact: { id: await artifactIdOf(raw), descriptor, files }
  };
}
function parseJson(bytes) {
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch (err) {
    return { ok: false, error: `not JSON (${err.message})` };
  }
}

// ../sdk/js/dist/marketplace.js
import { Ajv2020 as Ajv20205 } from "ajv/dist/2020.js";
var MARKETPLACE_ROUTES = {
  /** Every entry; the Store page lists from it, Stellify filters it by its own publisher name. */
  index: "index.json",
  /** One entry; 404 when the app is not published. */
  entry: "apps/<appId>/entry.json",
  /** The app's preview document. */
  preview: "apps/<appId>/preview.json",
  /** An artifact's files under its id, immutable, exactly as the registry serves them. */
  artifact: "artifacts/<artifactId>/<path>",
  /** `?q=<words>`: the entries that match, each with its score, an app the words name first. */
  search: "search",
  /** `{publisher}` in; `{publisher, token}` once, or findings. No token. */
  claim: "claim",
  /** Bearer token; `{publisher}`, whose token it is; 401 for a token no publisher holds. */
  publisher: "publisher",
  /** Bearer token; the install body with a preview beside it. */
  publish: "publish",
  /** Bearer token; `{appId}`. */
  unpublish: "unpublish",
  /** `{appId}`; accepted always, a nudge the marketplace verifies itself. No token. */
  report: "report"
};
var artifactPath = (artifactId, path) => MARKETPLACE_ROUTES.artifact.replace("<artifactId>", artifactId).replace("<path>", path);
var ARTIFACT_ID_PATTERN = "^sha256-[A-Za-z0-9_-]{43}$";
var INDEX_ENTRY_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://a2uiverse.dev/contracts/marketplace-entry",
  title: "A2UIVerse marketplace index entry",
  description: "One entry per app id, as the marketplace serves it at apps/<appId>/entry.json and lists it in index.json. Written by the marketplace at publish; read by the orchestrator for the update check and install from the marketplace, by Stellify for the ahead-of-the-Store notices, and by the Store page. Versioned with the sdk; a change to its shape is additive.",
  type: "object",
  additionalProperties: false,
  required: [
    "appId",
    "publisher",
    "cardUrl",
    "card",
    "catalogs",
    "versions",
    "publishedAt",
    "retired"
  ],
  properties: {
    appId: { type: "string", minLength: 1 },
    publisher: { type: "string", minLength: 1, description: "The publisher's name." },
    cardUrl: {
      type: "string",
      minLength: 1,
      description: "Where the marketplace fetched the live card from; what the registry stores at install."
    },
    card: {
      type: "object",
      description: "The agent's card as served, in the shape of the A2A version it was written in. Nothing is required of it: a field is reached through the card's one reading."
    },
    catalogs: {
      type: "object",
      propertyNames: { minLength: 1 },
      additionalProperties: { type: "string", pattern: ARTIFACT_ID_PATTERN },
      description: "Catalog id to artifact id: the builds."
    },
    versions: {
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
      description: "Every version this app id has published, in publish order; the last is the published one."
    },
    publishedAt: { type: "string", minLength: 1 },
    retired: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
      description: "Catalog ids this app once published and its current card no longer names."
    },
    aheadOfStore: {
      type: "object",
      additionalProperties: false,
      required: ["catalogIds", "seenAt"],
      properties: {
        catalogIds: { type: "array", uniqueItems: true, items: { type: "string", minLength: 1 } },
        version: { type: "string", minLength: 1 },
        seenAt: { type: "string", minLength: 1 }
      },
      description: "What the live card declares and the Store lacks — catalog ids, a version — and when the marketplace saw it. Absent when they agree."
    }
  }
};
var ajv4 = new Ajv20205({ allErrors: true, strict: true, allowUnionTypes: true });
var entrySchema = ajv4.compile(INDEX_ENTRY_SCHEMA);
function validateIndexEntry(input) {
  const errors2 = schemaErrors(entrySchema, input);
  if (errors2.length > 0)
    return { ok: false, errors: errors2 };
  const entry = input;
  for (const id of entry.retired) {
    if (id in entry.catalogs) {
      errors2.push(`/retired: ${JSON.stringify(id)} is retired and among the catalogs`);
    }
  }
  return errors2.length === 0 ? { ok: true, value: entry } : { ok: false, errors: errors2 };
}
function publishedVersionOf(entry) {
  return entry.versions[entry.versions.length - 1];
}
var PREVIEW_CAPTURED_BY = ["marketplace", "publisher"];
var PREVIEW_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://a2uiverse.dev/contracts/marketplace-preview",
  title: "A2UIVerse marketplace preview",
  description: "An app's preview, served at apps/<appId>/preview.json: the smoke test's paint, stored with the published version — the A2UI messages the agent answered with, settled as the check judged them, for the Store page to render through the client's ordinary loader. Captured by the marketplace at publish, or by the publisher's preview for an app that needs sign-in and sent beside the artifacts, a handed one settled again on receipt; checked the same way either way. Versioned with the sdk; a change to its shape is additive.",
  type: "object",
  additionalProperties: false,
  required: ["appId", "version", "words", "messages", "capturedBy", "capturedAt"],
  properties: {
    appId: { type: "string", minLength: 1 },
    version: {
      type: "string",
      minLength: 1,
      description: "The card version the paint was captured at."
    },
    words: { type: "string", description: "The request text the agent was sent." },
    messages: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["version"],
        properties: { version: { type: "string" } },
        description: "One A2UI agent-to-renderer message, as the agent sent it, or a surface's component updates settled into one."
      },
      description: "The A2UI agent-to-renderer messages in order, settled: each surface's updateComponents collapsed into one in the place of the first, carrying each component's last copy drawn from the root; every other message — createSurface, updateDataModel, deleteSurface — as sent; surface ids as the agent wrote them."
    },
    capturedBy: { type: "string", enum: [...PREVIEW_CAPTURED_BY] },
    capturedAt: { type: "string", minLength: 1 }
  }
};
var previewSchema = ajv4.compile(PREVIEW_SCHEMA);
function validatePreview(input) {
  const errors2 = schemaErrors(previewSchema, input);
  return errors2.length === 0 ? { ok: true, value: input } : { ok: false, errors: errors2 };
}

// ../sdk/js/dist/smoke.js
import { Catalog as Catalog3 } from "@a2ui/web_core/catalog";
import { getComponentReferences as getComponentReferences2 } from "@a2ui/web_core/validation";

// ../sdk/js/dist/a2ui/validator.js
import { Catalog as Catalog2 } from "@a2ui/web_core/catalog";
import { A2uiIntegrityError, A2uiRecursionError } from "@a2ui/web_core/errors";
import { MessageProcessor, STRICT_VALIDATION } from "@a2ui/web_core/processing";
import { ComponentModel, SurfaceComponentsModel } from "@a2ui/web_core/state";
import { getComponentReferences } from "@a2ui/web_core/validation";
var STRICT = { ...STRICT_VALIDATION, targetVersion: A2UI_VERSION };
var ON_THE_RENDERER = { ...STRICT, allowMissingRoot: true };
var ON_ITS_OWN = {
  ...STRICT,
  allowDanglingReferences: true,
  allowOrphanComponents: true,
  allowMissingRoot: true
};
var SURFACE_OPERATIONS = [
  "createSurface",
  "updateComponents",
  "updateDataModel",
  "deleteSurface"
];
var isObject3 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var categoryOf = (error) => error instanceof A2uiRecursionError ? "RecursionError" : error instanceof A2uiIntegrityError ? "IntegrityError" : "ValidationError";
var messageOf3 = (error) => error instanceof Error ? error.message : String(error);
var isErrorDetail = (value) => isObject3(value) && typeof value.path === "string" && typeof value.message === "string";
function callPath(value, name, at = "") {
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) {
      const found = callPath(item, name, `${at}/${i}`);
      if (found !== void 0)
        return found;
    }
    return void 0;
  }
  if (!isObject3(value))
    return void 0;
  if (value["@call"] === name)
    return `${at}/@call`;
  for (const [key, child] of Object.entries(value)) {
    const found = callPath(child, name, `${at}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`);
    if (found !== void 0)
      return found;
  }
  return void 0;
}
function componentFindings(error, component, base, componentId) {
  const tag = componentId !== void 0 ? { componentId } : {};
  const message = messageOf3(error);
  const fn = /^(?:Validation failed for function|Unrecognized function) '([^']+)'/.exec(message);
  if (fn) {
    const at = callPath(component, fn[1]) ?? "";
    return [{ category: "ValidationError", path: `${base}${at}`, ...tag, message }];
  }
  if (message.startsWith("Unknown component type")) {
    return [{ category: "ValidationError", path: `${base}/component`, ...tag, message }];
  }
  const details = error.details;
  const failures = Array.isArray(details) ? details.filter(isErrorDetail) : [];
  if (failures.length === 0) {
    return [{ category: categoryOf(error), path: base, ...tag, message }];
  }
  const byPath = /* @__PURE__ */ new Map();
  for (const failure of failures) {
    const path = `${base}${failure.path === "/" ? "" : failure.path}`;
    const texts = byPath.get(path) ?? [];
    if (!texts.includes(failure.message))
      texts.push(failure.message);
    byPath.set(path, texts);
  }
  return [...byPath].map(([path, texts]) => ({
    category: "ValidationError",
    path,
    ...tag,
    message: texts.join("; ")
  }));
}
function operationOf(message) {
  const keys = SURFACE_OPERATIONS.filter((key) => key in message);
  if (keys.length !== 1)
    return void 0;
  const body = message[keys[0]];
  return isObject3(body) ? { key: keys[0], body } : void 0;
}
var idOf = (schema) => typeof schema.catalogId === "string" ? schema.catalogId : typeof schema.$id === "string" ? schema.$id : "catalog";
var catalogFor = (component, catalogs, fallback) => {
  const named2 = component["@catalogId"];
  return (typeof named2 === "string" ? catalogs.find((c) => c.id === named2) : void 0) ?? fallback;
};
var propertiesOf = (component) => Object.fromEntries(Object.entries(component).filter(([key]) => key !== "id" && key !== "component" && !/^@([^@]|$)/.test(key)));
function childrenOf(component, catalog) {
  if (typeof component.component !== "string")
    return [];
  try {
    return [
      ...getComponentReferences({ ...propertiesOf(component), id: component.id, component: component.component }, catalog)
    ].map(([id]) => id);
  } catch {
    return [];
  }
}
function topologyOf(tree, catalogs, config) {
  const fallback = catalogs.find((c) => c.id === tree.catalogId);
  if (!fallback || tree.components.size === 0)
    return void 0;
  const reached = /* @__PURE__ */ new Set();
  const reach = (id) => {
    const component = tree.components.get(id);
    if (!component || reached.has(id))
      return;
    reached.add(id);
    for (const child of childrenOf(component, catalogFor(component, catalogs, fallback)))
      reach(child);
  };
  reach(config.rootId ?? "root");
  const model = new SurfaceComponentsModel(fallback);
  for (const [id, component] of tree.components) {
    const type = component.component;
    if (typeof type !== "string" || !type)
      continue;
    if (!reached.has(id) && tree.referenced.has(id) && reached.has("root"))
      continue;
    const catalog = catalogFor(component, catalogs, fallback);
    model.addComponent(new ComponentModel(id, type, propertiesOf(component), catalog));
  }
  try {
    model.validateTopology(config);
    return void 0;
  } catch (error) {
    return { category: categoryOf(error), message: messageOf3(error) };
  }
}
function load(schemas) {
  if (schemas.length === 0) {
    return { ok: false, finding: { category: "ValidationError", message: "no catalog to judge by" } };
  }
  const catalogs = [];
  for (const schema of schemas) {
    const id = idOf(schema);
    try {
      catalogs.push(Catalog2.fromJson(schema, A2UI_VERSION, id));
    } catch (error) {
      return {
        ok: false,
        finding: {
          category: "ValidationError",
          message: `catalog ${JSON.stringify(id)} does not load: ${messageOf3(error)}`
        }
      };
    }
  }
  return { ok: true, catalogs, first: idOf(schemas[0]) };
}
function createA2uiValidator(options) {
  let loaded;
  const validate = (payload) => {
    loaded ??= load(options.catalogs);
    if (!loaded.ok)
      return [loaded.finding];
    const { catalogs, first } = loaded;
    const processor = (config) => new MessageProcessor(catalogs, void 0, {
      version: A2UI_VERSION,
      validationConfig: config
    });
    const messages = Array.isArray(payload) ? payload : [payload];
    const createdHere = /* @__PURE__ */ new Set();
    for (const message of messages) {
      const create = isObject3(message) ? message.createSurface : void 0;
      if (isObject3(create) && typeof create.surfaceId === "string")
        createdHere.add(create.surfaceId);
    }
    const onTheRenderer = /* @__PURE__ */ new Set();
    for (const message of messages) {
      const op = isObject3(message) ? operationOf(message) : void 0;
      const id = op?.body.surfaceId;
      if (typeof id === "string" && !createdHere.has(id))
        onTheRenderer.add(id);
    }
    const findings = [];
    const creations = new Map([...onTheRenderer].map((surfaceId) => [surfaceId, { surfaceId, catalogId: first }]));
    const trees = new Map([...onTheRenderer].map((surfaceId) => [
      surfaceId,
      { catalogId: first, components: /* @__PURE__ */ new Map(), referenced: /* @__PURE__ */ new Set() }
    ]));
    const graphSaid = /* @__PURE__ */ new Set();
    const whole = processor(ON_ITS_OWN);
    for (const surfaceId of onTheRenderer) {
      whole.processMessages([
        { version: A2UI_VERSION, createSurface: { surfaceId, catalogId: first } }
      ]);
    }
    messages.forEach((message, index) => {
      const at = `/${index}`;
      if (!isObject3(message)) {
        findings.push({
          category: "ValidationError",
          path: at,
          message: "a message must be an object"
        });
        return;
      }
      const op = operationOf(message);
      const surfaceId = typeof op?.body.surfaceId === "string" ? op.body.surfaceId : void 0;
      const current = readA2uiStamp(message)?.current === true;
      if (op?.key === "createSurface" && surfaceId !== void 0) {
        const { components: _components, dataModel: _dataModel, ...creation2 } = op.body;
        creations.set(surfaceId, creation2);
        trees.set(surfaceId, {
          catalogId: creation2.catalogId,
          components: /* @__PURE__ */ new Map(),
          referenced: /* @__PURE__ */ new Set()
        });
      }
      const components = op?.body.components;
      if (current && surfaceId !== void 0 && (op?.key === "createSurface" || op?.key === "updateComponents") && Array.isArray(components)) {
        const tree = trees.get(surfaceId);
        const fallback = catalogs.find((c) => c.id === tree?.catalogId);
        for (const component of components) {
          if (!tree || !isObject3(component) || typeof component.id !== "string" || !component.id)
            continue;
          tree.components.set(component.id, component);
          if (fallback) {
            for (const child of childrenOf(component, catalogFor(component, catalogs, fallback)))
              tree.referenced.add(child);
          }
        }
      }
      const judged = /* @__PURE__ */ new Set();
      const said = /* @__PURE__ */ new Set();
      const creation = surfaceId !== void 0 ? creations.get(surfaceId) : void 0;
      if (current && (op?.key === "createSurface" || op?.key === "updateComponents") && Array.isArray(components) && creation) {
        components.forEach((component, i) => {
          if (!isObject3(component))
            return;
          const alone = processor(ON_ITS_OWN);
          try {
            alone.processMessages([{ version: A2UI_VERSION, createSurface: creation }]);
          } catch {
            return;
          }
          try {
            alone.processMessages([
              { version: A2UI_VERSION, updateComponents: { surfaceId, components: [component] } }
            ]);
          } catch (error) {
            const id = typeof component.id === "string" ? component.id : void 0;
            const found = componentFindings(error, component, `${at}/${op.key}/components/${i}`, id);
            findings.push(...found);
            said.add(messageOf3(error));
            for (const finding of found)
              said.add(finding.message);
            judged.add(i);
          }
        });
      }
      try {
        whole.processMessages([message]);
      } catch (error) {
        const where = error.path;
        const component = typeof where === "string" ? /^\/components\/(\d+)/.exec(where) : null;
        if (component && judged.has(Number(component[1])) || said.has(messageOf3(error)))
          return;
        const path = typeof where === "string" && op ? `${at}/${op.key}${where}` : at;
        const category = categoryOf(error);
        findings.push({ category, path, message: messageOf3(error) });
        if (category !== "ValidationError" && surfaceId !== void 0)
          graphSaid.add(surfaceId);
      }
      if (op?.key === "deleteSurface" && surfaceId !== void 0) {
        creations.delete(surfaceId);
        trees.delete(surfaceId);
      }
    });
    for (const [surfaceId, tree] of trees) {
      if (graphSaid.has(surfaceId))
        continue;
      const graph = topologyOf(tree, catalogs, onTheRenderer.has(surfaceId) ? ON_THE_RENDERER : STRICT);
      if (graph)
        findings.push(graph);
    }
    return findings;
  };
  return { validate };
}
function formatA2uiFinding(finding) {
  const where = [finding.path, finding.componentId && `(${finding.componentId})`].filter(Boolean).join(" ");
  return where ? `${where}: ${finding.message}` : finding.message;
}

// ../sdk/js/dist/entitlementRule.js
var isObject4 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var escape = (key) => key.replace(/~/g, "~0").replace(/\//g, "~1");
function declares(schema, name, defs, seen = /* @__PURE__ */ new Set()) {
  if (!isObject4(schema) || seen.has(schema))
    return false;
  seen.add(schema);
  if (isObject4(schema.properties) && name in schema.properties)
    return true;
  const ref = schema.$ref;
  if (typeof ref === "string" && ref.startsWith("#/$defs/")) {
    if (declares(defs[decodeURIComponent(ref.slice("#/$defs/".length))], name, defs, seen))
      return true;
  }
  for (const key of ["allOf", "anyOf", "oneOf"]) {
    const branches = schema[key];
    if (Array.isArray(branches) && branches.some((b) => declares(b, name, defs, seen)))
      return true;
  }
  return false;
}
function* callsUnder(value, at) {
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries())
      yield* callsUnder(item, `${at}/${i}`);
    return;
  }
  if (!isObject4(value))
    return;
  if (typeof value["@call"] === "string" && typeof value.catalogId === "string") {
    yield [value.catalogId, `${at}/catalogId`];
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === "catalogId" && typeof value["@call"] === "string")
      continue;
    yield* callsUnder(child, `${at}/${escape(key)}`);
  }
}
function catalogsNamed(messages, options = {}) {
  const named2 = [];
  const defaults = /* @__PURE__ */ new Map();
  messages.forEach((message, index) => {
    if (!isObject4(message))
      return;
    const at = `/${index}`;
    const call = message.callRendererFunction;
    if (isObject4(call)) {
      const surfaceId = typeof call.surfaceId === "string" ? { surfaceId: call.surfaceId } : {};
      const fn = call.callFunction;
      if (isObject4(fn) && typeof fn.catalogId === "string") {
        named2.push({
          place: "functionCall",
          catalogId: fn.catalogId,
          path: `${at}/callRendererFunction/callFunction/catalogId`,
          ...surfaceId
        });
      }
      return;
    }
    for (const key of ["createSurface", "updateComponents"]) {
      const body = message[key];
      if (!isObject4(body))
        continue;
      const surfaceId = typeof body.surfaceId === "string" ? body.surfaceId : void 0;
      const tag = surfaceId !== void 0 ? { surfaceId } : {};
      if (key === "createSurface" && surfaceId !== void 0) {
        defaults.set(surfaceId, typeof body.catalogId === "string" ? body.catalogId : void 0);
      }
      if (key === "createSurface" && typeof body.catalogId === "string") {
        named2.push({
          place: "createSurface",
          catalogId: body.catalogId,
          path: `${at}/createSurface/catalogId`,
          ...tag
        });
      }
      if (!Array.isArray(body.components))
        continue;
      const fallback = surfaceId === void 0 ? void 0 : defaults.has(surfaceId) ? defaults.get(surfaceId) : options.surfaceCatalog?.(surfaceId);
      const schema = fallback !== void 0 ? options.schemaFor?.(fallback) : void 0;
      body.components.forEach((component, i) => {
        if (!isObject4(component))
          return;
        const base = `${at}/${key}/components/${i}`;
        const own = component["@catalogId"];
        if (typeof own === "string") {
          named2.push({ place: "component", catalogId: own, path: `${base}/@catalogId`, ...tag });
        } else if (typeof component.catalogId === "string") {
          const type = component.component;
          const definition2 = typeof type === "string" && isObject4(schema?.components) ? schema.components[type] : void 0;
          const defs = isObject4(schema?.$defs) ? schema.$defs : {};
          if (!declares(definition2, "catalogId", defs)) {
            named2.push({
              place: "bareComponent",
              catalogId: component.catalogId,
              path: `${base}/catalogId`,
              ...tag
            });
          }
        }
        for (const [prop, value] of Object.entries(component)) {
          if (prop === "id" || prop === "component" || prop === "@catalogId")
            continue;
          for (const [catalogId, path] of callsUnder(value, `${base}/${escape(prop)}`)) {
            named2.push({ place: "functionCall", catalogId, path, ...tag });
          }
        }
      });
    }
  });
  return named2;
}
var PLACE_WORDS = {
  createSurface: "its createSurface",
  component: "a component's @catalogId",
  bareComponent: "a component's catalogId",
  functionCall: "a function call's catalogId"
};
function describeCatalogOutside(outside) {
  return `${PLACE_WORDS[outside.place]} names catalog ${JSON.stringify(outside.catalogId)}, outside its entitlement (${outside.path})`;
}

// ../sdk/js/dist/smoke.js
var SMOKE_GREETING = "Hello! Show me what you can do.";
function smokeWords(card) {
  const example = card.skills?.[0]?.examples?.[0];
  return typeof example === "string" && example.trim() !== "" ? example : SMOKE_GREETING;
}
var isObject5 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var OPERATIONS = ["createSurface", "updateComponents", "updateDataModel", "deleteSurface"];
var ROOT_ID = "root";
function settled(own, childrenOf2) {
  const byId = /* @__PURE__ */ new Map();
  const loose = [];
  const kept = [];
  let first;
  for (const [at2, message2] of own) {
    const update = message2.updateComponents;
    if (!isObject5(update) || !Array.isArray(update.components)) {
      kept.push([at2, message2]);
      continue;
    }
    if (!first) {
      first = { index: kept.length, update };
      kept.push([at2, message2]);
    }
    for (const component of update.components) {
      if (isObject5(component) && typeof component.id === "string")
        byId.set(component.id, component);
      else
        loose.push(component);
    }
  }
  if (!first)
    return kept;
  const drawn = /* @__PURE__ */ new Set();
  const visit = (id) => {
    const component = byId.get(id);
    if (!component || drawn.has(id))
      return;
    drawn.add(id);
    for (const ref of childrenOf2(component))
      visit(ref);
  };
  visit(ROOT_ID);
  const tree = byId.has(ROOT_ID) ? [...byId.values()].filter((c) => drawn.has(c.id)) : [...byId.values()];
  const components = [...tree, ...loose];
  const [at, message] = kept[first.index];
  kept[first.index] = [at, { ...message, updateComponents: { ...first.update, components } }];
  return kept;
}
function stampFinding({ stamp, older, newer }) {
  const quoted = JSON.stringify(stamp);
  const reads = `A2UIVerse reads only what is stamped "${A2UI_VERSION}"`;
  if (older) {
    return `the answer is stamped A2UI ${quoted}, an older version A2UIVerse no longer supports: ${reads}`;
  }
  if (newer) {
    return `the answer is stamped A2UI ${quoted}, a newer version than this A2UIVerse supports: ${reads}`;
  }
  return `the answer is stamped ${quoted}, which is no A2UI version: ${reads}`;
}
function checkPaint(messages, check) {
  const stamps = /* @__PURE__ */ new Map();
  for (const message of messages) {
    const stamp = readA2uiStamp(message);
    if (stamp && !stamp.current && !stamps.has(stamp.stamp))
      stamps.set(stamp.stamp, stamp);
  }
  if (stamps.size > 0)
    return { findings: [...stamps.values()].map(stampFinding), paint: [] };
  const findings = [];
  const surfaces = /* @__PURE__ */ new Map();
  for (const [at, message] of messages.entries()) {
    const create = message.createSurface;
    if (isObject5(create) && typeof create.surfaceId === "string") {
      const catalogId = typeof create.catalogId === "string" ? create.catalogId : void 0;
      surfaces.set(create.surfaceId, { catalogId, own: [] });
    }
    const operation = OPERATIONS.map((key) => message[key]).find(isObject5);
    const surfaceId = isObject5(operation) ? operation.surfaceId : void 0;
    if (typeof surfaceId === "string")
      surfaces.get(surfaceId)?.own.push([at, message]);
  }
  if (surfaces.size === 0) {
    return { findings: ["the answer paints nothing: no createSurface"], paint: [] };
  }
  const entitled = new Set(check.entitlement);
  const schemas = /* @__PURE__ */ new Map();
  for (const id of check.entitlement) {
    const schema = check.schemaFor(id);
    if (schema)
      schemas.set(id, { ...schema, catalogId: id });
  }
  const loaded = /* @__PURE__ */ new Map();
  const catalogOf = (id) => {
    const schema = schemas.get(id);
    if (!schema)
      return void 0;
    let catalog = loaded.get(id);
    if (!catalog) {
      try {
        catalog = Catalog3.fromJson(schema, A2UI_VERSION, id);
      } catch (error) {
        catalog = error instanceof Error ? error : new Error(String(error));
      }
      loaded.set(id, catalog);
    }
    return catalog;
  };
  const options = /* @__PURE__ */ new Map();
  const optionsOf = (id) => {
    let declared = options.get(id);
    if (!declared) {
      declared = id === BASIC_CATALOG_ID ? basicCatalogOptions() : catalogOptions(schemas.get(id));
      options.set(id, declared);
    }
    return declared;
  };
  const named2 = catalogsNamed(messages, { schemaFor: (id) => schemas.get(id) });
  const placed = [];
  let validator;
  for (const [surfaceId, { catalogId, own }] of surfaces) {
    const at = `surface ${JSON.stringify(surfaceId)}`;
    const ids = new Set(own.map(([index]) => index));
    const mine = named2.filter((n) => n.surfaceId === surfaceId && ids.has(Number(n.path.split("/")[1])));
    const outside = mine.filter((n) => !entitled.has(n.catalogId));
    findings.push(...outside.map((n) => `${at}: ${describeCatalogOutside(n)}`));
    const unheld = [...new Set(mine.map((n) => n.catalogId))].filter((id) => entitled.has(id) && !schemas.has(id));
    findings.push(...unheld.map((id) => `${at}: no schema for catalog ${JSON.stringify(id)}`));
    const broken = [...new Set(mine.map((n) => n.catalogId))].flatMap((id) => {
      const catalog = catalogOf(id);
      return catalog instanceof Error ? [`${at}: the catalog does not load: ${catalog.message}`] : [];
    });
    findings.push(...broken);
    if (outside.length > 0 || unheld.length > 0 || broken.length > 0) {
      placed.push(...own);
      continue;
    }
    const fallback = catalogId !== void 0 ? catalogOf(catalogId) : void 0;
    const catalogFor2 = (component) => {
      const name = component["@catalogId"];
      const catalog = typeof name === "string" ? catalogOf(name) : fallback;
      return catalog instanceof Error ? void 0 : catalog;
    };
    const surface = settled(own, (component) => {
      const catalog = catalogFor2(component);
      return catalog ? [...getComponentReferences2(component, catalog)].map(([id]) => id) : [];
    });
    placed.push(...surface);
    validator ??= createA2uiValidator({ catalogs: [...schemas.values()] });
    findings.push(...validator.validate(surface.map(([, message]) => message)).map((f) => `${at}: ${formatA2uiFinding(f)}`));
    for (const [, message] of own) {
      const update = message.updateComponents ?? message.createSurface;
      if (!isObject5(update) || !Array.isArray(update.components))
        continue;
      for (const component of update.components) {
        if (!isObject5(component))
          continue;
        const name = component["@catalogId"];
        const id = typeof name === "string" ? name : catalogId;
        const declared = id !== void 0 && schemas.has(id) ? optionsOf(id) : /* @__PURE__ */ new Map();
        const found = credentialInputIn([component], declared);
        if (found)
          findings.push(`${at}: a credential input: ${describeCredentialFinding(found)}`);
      }
    }
  }
  const paint = placed.sort(([a], [b]) => a - b).map(([, message]) => message);
  return { findings, paint };
}

// src/pack.ts
import { existsSync as existsSync5, readFileSync as readFileSync4 } from "node:fs";
import { join as join4, resolve as resolve2 } from "node:path";

// src/bundle.ts
import { build as build2 } from "esbuild";
import { relative as relative2, sep as sep2 } from "node:path";

// src/layout.ts
import { existsSync as existsSync2, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join as join2, relative, sep } from "node:path";
var posix = (path) => path.split(sep).join("/");
var NODE_MODULES = `${sep}node_modules${sep}`;
function owningPackage(file) {
  let dir = dirname(file);
  while (true) {
    const parent = dirname(dir);
    const underScope = basename(parent).startsWith("@") && basename(dirname(parent)) === "node_modules";
    if (basename(parent) === "node_modules" || underScope) {
      const manifest = join2(dir, "package.json");
      if (existsSync2(manifest)) {
        const name = JSON.parse(readFileSync(manifest, "utf8")).name;
        if (typeof name === "string" && name !== "") return { dir, name };
      }
    }
    if (parent === dir) return void 0;
    dir = parent;
  }
}
var Layout = class {
  root;
  constructor(packageDir) {
    this.root = realpathSync(packageDir);
  }
  /** The artifact path of a file on disk, or undefined when it belongs to neither the package nor a dependency. */
  artifactPathOf(file) {
    const real = realpathSync(file);
    if (real.startsWith(this.root + sep) && !real.slice(this.root.length).includes(NODE_MODULES)) {
      return posix(relative(this.root, real));
    }
    const owner = owningPackage(real);
    if (owner === void 0) return void 0;
    return `node_modules/${owner.name}/${posix(relative(owner.dir, real))}`;
  }
};

// src/stylesheets.ts
import { existsSync as existsSync3, readFileSync as readFileSync2, statSync } from "node:fs";
import { dirname as dirname2, posix as posix2, resolve } from "node:path";
var URL_REF = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)/g;
var IMPORT_RULE = /@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)|"([^"]*)"|'([^']*)')[^;]*;?/g;
var COMMENT = /\/\*[\s\S]*?\*\//g;
var isExternal = (ref) => ref === "" || ref.startsWith("#") || ref.startsWith("data:") || ref.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith("//");
function stylesheetImports(css) {
  return [...css.replace(COMMENT, "").matchAll(IMPORT_RULE)].map(
    (match) => match.slice(1, 6).find((address) => address !== void 0) ?? ""
  );
}
function stylesheetRefs(css) {
  const refs = [];
  const text = css.replace(COMMENT, "").replace(IMPORT_RULE, "");
  for (const match of text.matchAll(URL_REF)) refs.push(match[1] ?? match[2] ?? match[3] ?? "");
  return refs;
}
function copyStylesheet(layout, file, artifactPath2, copied) {
  if (copied.files.has(artifactPath2)) return;
  const bytes = readFileSync2(file);
  copied.files.set(artifactPath2, new Uint8Array(bytes));
  const css = bytes.toString("utf8");
  for (const address of stylesheetImports(css)) {
    copied.findings.push({
      file: artifactPath2,
      reason: `${JSON.stringify(address)} is an @import, which the client does not follow; import the stylesheet from your code instead`
    });
  }
  for (const ref of stylesheetRefs(css)) {
    if (isExternal(ref)) continue;
    const bare = ref.replace(/[?#].*$/, "");
    if (bare === "") continue;
    const asset = resolve(dirname2(file), bare);
    if (!existsSync3(asset) || !statSync(asset).isFile()) {
      copied.findings.push({
        file: artifactPath2,
        reason: `${JSON.stringify(ref)} does not exist (${posix2.normalize(posix2.join(posix2.dirname(artifactPath2), bare))})`
      });
      continue;
    }
    const assetPath = layout.artifactPathOf(asset);
    const expected = posix2.normalize(posix2.join(posix2.dirname(artifactPath2), bare));
    if (assetPath === void 0 || assetPath !== expected) {
      copied.findings.push({
        file: artifactPath2,
        reason: `${JSON.stringify(ref)} is outside the package and its dependencies; a stylesheet may only reach files beside it`
      });
      continue;
    }
    if (!copied.files.has(assetPath)) {
      copied.files.set(assetPath, new Uint8Array(readFileSync2(asset)));
    }
  }
}

// src/bundle.ts
var HOST_NAMESPACE = "a2uiverse-host";
var STYLESHEET_NAMESPACE = "a2uiverse-stylesheet";
var LOADS_NAMESPACE = "a2uiverse-stylesheet-loads";
var LOADS = "a2uiverse:stylesheet-loads";
var STYLESHEET = /\.css(\?.*)?$/i;
var EAGER = "a2uiverse:stylesheet-eager:";
var lent = () => `the host lends ${HOST_SPECIFIERS.map((s) => JSON.stringify(s)).join(", ")}`;
function hostPlugin(mode) {
  return {
    name: "a2uiverse-host",
    setup(api) {
      api.onResolve({ filter: /^[^./]/ }, (args) => {
        if (args.namespace === HOST_NAMESPACE) return void 0;
        switch (classifySpecifier(args.path)) {
          case "host":
            return { path: args.path, namespace: HOST_NAMESPACE };
          case "refuse":
            return {
              errors: [{ text: `${JSON.stringify(args.path)} is not lent by the host; ${lent()}` }]
            };
          default:
            return void 0;
        }
      });
      api.onLoad({ filter: /.*/, namespace: HOST_NAMESPACE }, (args) => ({
        contents: mode === "pack" ? `module.exports = globalThis.${HOST_INTERFACE_GLOBAL}.modules[${JSON.stringify(args.path)}];` : lentOnly(HOST_EXPORTS[args.path] ?? []),
        loader: "js"
      }));
    }
  };
}
var lentOnly = (names) => names.length === 0 ? "export {};" : `const lent = undefined;
export {${names.map((name) => `lent as ${JSON.stringify(name)}`).join(", ")}};`;
var UNLENT_IMPORT = /No matching export in "a2uiverse-host:([^"]+)" for import "([^"]+)"/;
var UNLENT_READ = /Import "([^"]+)" will always be undefined because there is no matching export in "a2uiverse-host:([^"]+)"/;
function unlentOf(message) {
  const imported = UNLENT_IMPORT.exec(message.text);
  if (imported) return { specifier: imported[1], name: imported[2] };
  const read = UNLENT_READ.exec(message.text);
  if (read) return { name: read[1], specifier: read[2] };
  return void 0;
}
function stylesheetPlugin(layout, copied) {
  return {
    name: "a2uiverse-stylesheet",
    setup(api) {
      api.onResolve({ filter: /^a2uiverse:stylesheet-eager:/ }, (args) => ({
        path: args.path.slice(EAGER.length),
        namespace: STYLESHEET_NAMESPACE
      }));
      api.onResolve({ filter: STYLESHEET }, async (args) => {
        if (args.namespace === STYLESHEET_NAMESPACE || args.pluginData === STYLESHEET_NAMESPACE || args.path.startsWith(EAGER)) {
          return void 0;
        }
        const resolved = await api.resolve(args.path, {
          resolveDir: args.resolveDir,
          importer: args.importer,
          kind: args.kind,
          pluginData: STYLESHEET_NAMESPACE
        });
        if (resolved.errors.length > 0) return { errors: resolved.errors };
        const artifactPath2 = layout.artifactPathOf(resolved.path);
        if (artifactPath2 === void 0) {
          return {
            errors: [
              {
                text: `${JSON.stringify(args.path)} resolves outside the package and its dependencies`
              }
            ]
          };
        }
        copyStylesheet(layout, resolved.path, artifactPath2, copied);
        return { path: artifactPath2, namespace: STYLESHEET_NAMESPACE };
      });
      api.onLoad({ filter: /.*/, namespace: STYLESHEET_NAMESPACE }, (args) => ({
        contents: [
          `import {loads} from ${JSON.stringify(LOADS)};`,
          `const load = globalThis.${HOST_INTERFACE_GLOBAL}.${HOST_STYLESHEET_LOADER}(new URL(${JSON.stringify(args.path)}, import.meta.url).href);`,
          "if (loads.done) await load;",
          "else loads.early.push(load);"
        ].join("\n"),
        loader: "js"
      }));
      api.onResolve({ filter: /^a2uiverse:stylesheet-loads$/ }, () => ({
        path: LOADS,
        namespace: LOADS_NAMESPACE
      }));
      api.onLoad({ filter: /.*/, namespace: LOADS_NAMESPACE }, () => ({
        contents: "export const loads = {early: [], done: false};",
        loader: "js"
      }));
    }
  };
}
var posix3 = (path) => path.split(sep2).join("/");
function findingOf(packageDir, entryRel, message) {
  const file = message.location?.file;
  return {
    file: file === void 0 ? entryRel : posix3(relative2(packageDir, file)) || file,
    reason: message.text
  };
}
function lazySheets(inputs) {
  const prefix = `${STYLESHEET_NAMESPACE}:`;
  const lazy = /* @__PURE__ */ new Set();
  for (const input of Object.values(inputs)) {
    for (const { path, kind } of input.imports) {
      if (kind === "dynamic-import" && path.startsWith(prefix)) lazy.add(path.slice(prefix.length));
    }
  }
  return [...lazy].sort();
}
async function bundleEntry(packageDir, entryRel) {
  const first = await bundleOnce(packageDir, entryRel, [], "pack");
  const packed = first.code === void 0 || first.lazy.length === 0 ? first : await bundleOnce(packageDir, entryRel, first.lazy, "pack");
  if (packed.code === void 0) return packed;
  const unlent = (await bundleOnce(packageDir, entryRel, [], "check")).unlent;
  return unlent.length === 0 ? packed : { ...packed, findings: [...packed.findings, ...unlent] };
}
async function bundleOnce(packageDir, entryRel, eager, mode) {
  const layout = new Layout(packageDir);
  const copied = { files: /* @__PURE__ */ new Map(), findings: [] };
  try {
    const result = await build2({
      absWorkingDir: packageDir,
      // The entry, the sheets it imports only later, then the wait for every stylesheet load
      // they started (the module header). Its named exports pass through; a default export is no
      // part of the catalog export contract.
      stdin: {
        contents: [
          `export * from ${JSON.stringify(`./${posix3(entryRel)}`)};`,
          ...eager.map((path) => `import ${JSON.stringify(`${EAGER}${path}`)};`),
          `import {loads} from ${JSON.stringify(LOADS)};`,
          "await Promise.all(loads.early);",
          "loads.done = true;"
        ].join("\n"),
        resolveDir: packageDir,
        sourcefile: "stellify-entry.js",
        loader: "js"
      },
      outfile: "index.js",
      bundle: true,
      format: "esm",
      platform: "browser",
      target: "es2022",
      splitting: false,
      minify: false,
      sourcemap: false,
      treeShaking: true,
      charset: "utf8",
      legalComments: "none",
      write: false,
      metafile: true,
      logLevel: "silent",
      plugins: [hostPlugin(mode), stylesheetPlugin(layout, copied)]
    });
    const output = result.metafile.outputs["index.js"];
    return {
      code: result.outputFiles[0].text,
      exports: output?.exports ?? [],
      copied: copied.files,
      findings: [...copied.findings, ...result.errors.map((m) => findingOf(packageDir, entryRel, m))],
      lazy: lazySheets(result.metafile.inputs),
      unlent: unlentFindings(packageDir, entryRel, [...result.errors, ...result.warnings])
    };
  } catch (error) {
    const failure = error;
    const messages = failure.errors;
    const findings = messages === void 0 ? [{ file: entryRel, reason: error.message }] : messages.map((m) => findingOf(packageDir, entryRel, m));
    return {
      exports: [],
      copied: copied.files,
      findings: [...copied.findings, ...findings],
      lazy: [],
      unlent: unlentFindings(packageDir, entryRel, [
        ...messages ?? [],
        ...failure.warnings ?? []
      ])
    };
  }
}
function unlentFindings(packageDir, entryRel, messages) {
  return messages.flatMap((message) => {
    const unlent = unlentOf(message);
    if (!unlent) return [];
    const { file } = findingOf(packageDir, entryRel, message);
    const reason = `${JSON.stringify(unlent.name)} is not exported by ${JSON.stringify(unlent.specifier)} as the host lends it, at host interface ${HOST_INTERFACE_VERSION}`;
    return [{ file, reason }];
  });
}

// src/manifest.ts
import { existsSync as existsSync4, readFileSync as readFileSync3 } from "node:fs";
import { join as join3 } from "node:path";
var strip = (path) => path.replace(/^\.\//, "");
function entryOf(exports, main) {
  const dot = typeof exports === "string" ? exports : typeof exports === "object" && exports !== null && "." in exports ? exports["."] : exports;
  const pick = (value) => {
    if (typeof value === "string") return value;
    if (typeof value !== "object" || value === null) return void 0;
    const record = value;
    return pick(record.import) ?? pick(record.default);
  };
  const entry = pick(dot) ?? (typeof main === "string" ? main : void 0);
  return entry === void 0 ? void 0 : strip(entry);
}
function readManifest(packageDir) {
  const path = join3(packageDir, "package.json");
  if (!existsSync4(path))
    return { findings: [{ file: "package.json", reason: "no package.json here" }] };
  let json;
  try {
    json = JSON.parse(readFileSync3(path, "utf8"));
  } catch (error) {
    return { findings: [{ file: "package.json", reason: `not JSON: ${error.message}` }] };
  }
  const findings = [];
  if (typeof json.name !== "string" || json.name === "")
    findings.push({ file: "package.json", reason: "no name" });
  if (typeof json.version !== "string" || json.version === "")
    findings.push({ file: "package.json", reason: "no version" });
  if (findings.length > 0) return { findings };
  return {
    manifest: {
      name: json.name,
      version: json.version,
      entry: entryOf(json.exports, json.main)
    },
    findings
  };
}

// src/pack.ts
var TOOL_NAME = "@a2uiverse/stellify";
var TOOL_VERSION = JSON.parse(readFileSync4(new URL("../package.json", import.meta.url), "utf8")).version;
var DEFAULT_SCHEMA = `catalogs/v${A2UI_VERSION}/catalog.json`;
var DEFAULT_OUT_DIR = "dist/artifact";
var ENTRY_PATH = "index.js";
var SCHEMA_PATH = "catalog.json";
var sorted = (files) => new Map([...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
async function stellify(packageDir, options = {}) {
  packageDir = resolve2(packageDir);
  const findings = [];
  const loaded = await loadConfig(packageDir);
  findings.push(...loaded.findings);
  const config = { ...loaded.config, ...options };
  const outDir = resolve2(packageDir, config.outDir ?? DEFAULT_OUT_DIR);
  const result = (files2, descriptor2) => ({
    packageDir,
    outDir,
    descriptor: descriptor2,
    files: files2,
    findings
  });
  const hostInterface = options.hostInterface ?? HOST_INTERFACE_VERSION;
  if (hostInterface !== HOST_INTERFACE_VERSION) {
    findings.push({
      file: "package.json",
      reason: `host interface ${JSON.stringify(hostInterface)} is not one the platform supplies; it supplies ${JSON.stringify(HOST_INTERFACE_VERSION)}`
    });
  }
  const read = readManifest(packageDir);
  findings.push(...read.findings);
  const manifest = read.manifest;
  const schemaRel = config.schema ?? DEFAULT_SCHEMA;
  let schema;
  let schemaBytes;
  let catalogId;
  if (!existsSync5(join4(packageDir, schemaRel))) {
    findings.push({ file: schemaRel, reason: "the catalog schema is missing" });
  } else {
    schemaBytes = new Uint8Array(readFileSync4(join4(packageDir, schemaRel)));
    try {
      schema = JSON.parse(Buffer.from(schemaBytes).toString("utf8"));
    } catch (error) {
      findings.push({ file: schemaRel, reason: `not JSON: ${error.message}` });
    }
  }
  if (schema !== void 0) {
    const id = schema.catalogId;
    if (typeof id !== "string" || id === "") {
      findings.push({ file: schemaRel, reason: "catalogId is missing or empty" });
    } else {
      catalogId = id;
      if (config.catalogId !== void 0 && config.catalogId !== id) {
        findings.push({
          file: "stellify.config.ts",
          reason: `catalogId is ${JSON.stringify(config.catalogId)}, the schema says ${JSON.stringify(id)}`
        });
      }
    }
    for (const error of checkCatalogDocument(schema))
      findings.push({ file: schemaRel, reason: error });
  }
  const entryRel = config.entry ?? manifest?.entry;
  let code;
  let copied = /* @__PURE__ */ new Map();
  if (entryRel === void 0) {
    if (manifest !== void 0)
      findings.push({ file: "package.json", reason: 'neither exports["."] nor main names an entry' });
  } else if (!existsSync5(join4(packageDir, entryRel))) {
    findings.push({ file: entryRel, reason: `${entryRel} is missing — build the package first` });
  } else {
    const bundle = await bundleEntry(packageDir, entryRel);
    findings.push(...bundle.findings);
    if (bundle.code !== void 0 && !bundle.exports.includes("CATALOG")) {
      findings.push({
        file: entryRel,
        reason: "the entry exports no CATALOG — export your Catalog from @a2ui/web_core"
      });
    }
    code = bundle.code;
    copied = bundle.copied;
  }
  if (findings.length > 0 || code === void 0 || schemaBytes === void 0 || manifest === void 0) {
    return result(sorted(copied), null);
  }
  const files = sorted(
    new Map([...copied, [ENTRY_PATH, new TextEncoder().encode(code)], [SCHEMA_PATH, schemaBytes]])
  );
  const hashes = {};
  for (const [path, bytes] of files) hashes[path] = await hashArtifactFile(bytes);
  const descriptor = {
    catalogId,
    entry: ENTRY_PATH,
    schema: SCHEMA_PATH,
    hostInterface,
    files: hashes,
    package: { name: manifest.name, version: manifest.version },
    packedBy: { tool: TOOL_NAME, version: TOOL_VERSION }
  };
  const valid = validateArtifactDescriptor(descriptor);
  if (!valid.ok) {
    for (const error of valid.errors) findings.push({ file: "artifact.json", reason: error });
    return result(files, null);
  }
  for (const error of checkArtifactSchema(valid.value, schema))
    findings.push({ file: SCHEMA_PATH, reason: error });
  for (const error of await verifyArtifactFiles(valid.value, files))
    findings.push({ file: "artifact.json", reason: error });
  return result(files, findings.length === 0 ? descriptor : null);
}

// src/write.ts
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname as dirname3, join as join5 } from "node:path";
var DESCRIPTOR_FILE = "artifact.json";
function artifactFiles(result) {
  if (result.findings.length > 0 || result.descriptor === null) {
    throw new Error(`the result has ${result.findings.length} findings; no artifact`);
  }
  const descriptor = new TextEncoder().encode(`${JSON.stringify(result.descriptor, null, 2)}
`);
  return new Map([...result.files, [DESCRIPTOR_FILE, descriptor]]);
}
async function writeArtifact(result, outDir = result.outDir) {
  if (result.findings.length > 0 || result.descriptor === null) {
    throw new Error(`the result has ${result.findings.length} findings; nothing written`);
  }
  const files = artifactFiles(result);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const [path, bytes] of files) {
    const target = join5(outDir, path);
    mkdirSync(dirname3(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  return outDir;
}

// ../card/dist/readCard.js
import { AgentCard, SecurityScheme } from "@a2a-js/sdk";
import { isLegacyAgentCard, parseLegacyAgentCard } from "@a2a-js/sdk/compat/v0_3/client";
function readCard(served) {
  if (typeof served !== "object" || served === null || Array.isArray(served)) {
    throw new Error("not an agent card");
  }
  if (typeof served.name !== "string") {
    throw new Error("not an agent card: no name");
  }
  return isLegacyAgentCard(served) ? readLegacy(served) : AgentCard.fromJSON(served);
}
function readLegacy(served) {
  const schemes = served.securitySchemes;
  const deviceCode = deviceCodeSchemes(schemes);
  if (deviceCode.size === 0)
    return atCardVersion(parseLegacyAgentCard(served));
  const declared = schemes;
  const others = Object.fromEntries(Object.entries(declared).filter(([name]) => !deviceCode.has(name)));
  const card = atCardVersion(parseLegacyAgentCard({ ...served, securitySchemes: others }));
  return {
    ...card,
    securitySchemes: Object.fromEntries(Object.keys(declared).flatMap((name) => {
      const scheme = deviceCode.get(name) ?? card.securitySchemes[name];
      return scheme ? [[name, scheme]] : [];
    }))
  };
}
var V0_3_FLOWS = ["authorizationCode", "clientCredentials", "implicit", "password"];
function deviceCodeSchemes(schemes) {
  const read = /* @__PURE__ */ new Map();
  if (!isRecord2(schemes))
    return read;
  for (const [name, scheme] of Object.entries(schemes)) {
    if (!isRecord2(scheme) || scheme.type !== "oauth2" || !isRecord2(scheme.flows))
      continue;
    const flows = scheme.flows;
    if (V0_3_FLOWS.some((flow) => Boolean(flows[flow])) || !isRecord2(flows.deviceCode))
      continue;
    read.set(name, SecurityScheme.fromJSON({
      oauth2SecurityScheme: {
        description: scheme.description,
        flows: { deviceCode: flows.deviceCode },
        oauth2MetadataUrl: scheme.oauth2MetadataUrl
      }
    }));
  }
  return read;
}
var isRecord2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function atCardVersion(card) {
  const version = card.supportedInterfaces[0]?.protocolVersion;
  if (version === void 0)
    return card;
  return {
    ...card,
    supportedInterfaces: card.supportedInterfaces.map((listed2) => ({
      ...listed2,
      protocolVersion: version
    }))
  };
}
function cardReadError(served) {
  try {
    readCard(served);
    return void 0;
  } catch (err) {
    return err.message;
  }
}

// ../card/dist/signatures.js
import { AgentCard as AgentCard2, canonicalizeAgentCard } from "@a2a-js/sdk";
import { isLegacyAgentCard as isLegacyAgentCard2 } from "@a2a-js/sdk/compat/v0_3/client";
import { base64url, createLocalJWKSet, decodeProtectedHeader, errors, flattenedVerify } from "jose";
var SIGNATURE_ALGORITHMS = [
  "RS256",
  "RS384",
  "RS512",
  "PS256",
  "PS384",
  "PS512",
  "ES256",
  "ES384",
  "ES512",
  "EdDSA"
];
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1"]);
function isLocalMachine(host) {
  const bare = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  return LOCAL_HOSTS.has(bare);
}
var UnconfirmedCardError = class extends Error {
  name = "UnconfirmedCardError";
};
async function checkSignatures(served, options) {
  if (isLegacyAgentCard2(served))
    return void 0;
  const { signatures } = AgentCard2.fromJSON(served);
  if (signatures.length === 0)
    return void 0;
  const payload = base64url.encode(canonicalizeAgentCard(served));
  const keySets = new KeySets(options);
  const reasons = [];
  let unanswered;
  for (const signature of signatures) {
    const judged = await judge(signature, payload, keySets, options.cardUrl);
    if ("passed" in judged)
      return judged.passed;
    if ("unanswered" in judged)
      unanswered ??= judged.unanswered;
    reasons.push(judged.reason);
  }
  if (unanswered !== void 0)
    throw new Error(unanswered);
  throw new UnconfirmedCardError(reasons.length === 1 ? `the card's signature did not pass: ${reasons[0]}` : `none of the card's ${reasons.length} signatures passed: ${reasons.map((reason, i) => `${i + 1}: ${reason}`).join("; ")}`);
}
function passedNote({ kid, jku, alg }) {
  return `the card's signature passed: key ${JSON.stringify(kid)} (${alg}) in the key set at ${jku}`;
}
async function judge(signature, payload, keySets, cardUrl) {
  let header;
  try {
    header = decodeProtectedHeader({ protected: signature.protected });
  } catch {
    return { reason: "its protected header could not be read" };
  }
  for (const parameter of ["alg", "typ", "kid", "jku"]) {
    const value = header[parameter];
    if (typeof value !== "string" || value === "") {
      return { reason: `its protected header names no ${parameter}` };
    }
  }
  const { alg, kid, jku } = header;
  if (!SIGNATURE_ALGORITHMS.includes(alg)) {
    return {
      reason: `it is signed with ${alg}, which A2UIVerse does not take: it takes ${SIGNATURE_ALGORITHMS.slice(0, -1).join(", ")} and ${SIGNATURE_ALGORITHMS.at(-1)}`
    };
  }
  const where = keySetPlace(jku, cardUrl);
  if (where !== void 0)
    return { reason: where };
  const keySet = await keySets.fetch(jku);
  if ("reason" in keySet)
    return keySet;
  let keys;
  try {
    keys = [await createLocalJWKSet(keySet.jwks)({ alg, kid })];
  } catch (err) {
    if (err instanceof errors.JWKSNoMatchingKey) {
      return {
        reason: `the key set at ${jku} holds no key under kid ${JSON.stringify(kid)} for ${alg}`
      };
    }
    if (!(err instanceof errors.JWKSMultipleMatchingKeys)) {
      return {
        reason: `the key set at ${jku} holds no usable key under kid ${JSON.stringify(kid)}: ${err.message}`
      };
    }
    keys = [];
    for await (const key of err)
      keys.push(key);
    if (keys.length === 0) {
      return { reason: `the key set at ${jku} holds no usable key under kid ${JSON.stringify(kid)}` };
    }
  }
  const jws = {
    payload,
    protected: signature.protected,
    signature: signature.signature,
    ...signature.header !== void 0 ? { header: signature.header } : {}
  };
  let last;
  for (const key of keys) {
    try {
      await flattenedVerify(jws, key, { algorithms: [...SIGNATURE_ALGORITHMS] });
      return { passed: { kid, jku, alg } };
    } catch (err) {
      last = err;
    }
  }
  if (last instanceof errors.JWSSignatureVerificationFailed) {
    return {
      reason: `it does not match the card, checked against key ${JSON.stringify(kid)} at ${jku}`
    };
  }
  return {
    reason: `it could not be checked against key ${JSON.stringify(kid)} at ${jku}: ${last.message}`
  };
}
function keySetPlace(jku, cardUrl) {
  let keySet;
  try {
    keySet = new URL(jku);
  } catch {
    return `its jku ${jku} is not a URL`;
  }
  const origin = new URL(cardUrl).origin;
  if (keySet.origin !== origin) {
    return `its key set ${jku} is not on the card URL's origin, ${origin}`;
  }
  if (keySet.protocol !== "https:" && !(keySet.protocol === "http:" && isLocalMachine(keySet.hostname))) {
    return `its key set ${jku} is not fetched over https`;
  }
  return void 0;
}
var KeySets = class {
  #options;
  #fetched = /* @__PURE__ */ new Map();
  constructor(options) {
    this.#options = options;
  }
  fetch(jku) {
    let pending = this.#fetched.get(jku);
    if (!pending) {
      pending = this.#fetch(jku);
      this.#fetched.set(jku, pending);
    }
    return pending;
  }
  async #fetch(jku) {
    const { signal, timeoutMs, fetchImpl = fetch } = this.#options;
    const unanswered = () => {
      const words = `the key set at ${jku} did not answer within ${timeoutMs / 1e3} s`;
      return { reason: words, unanswered: words };
    };
    let response;
    try {
      response = await fetchImpl(jku, {
        signal,
        redirect: "manual",
        headers: { accept: "application/json" }
      });
    } catch (err) {
      if (signal.aborted)
        return unanswered();
      const words = `the key set at ${jku} did not answer: ${err.message}`;
      return { reason: words, unanswered: words };
    }
    if (response.type === "opaqueredirect" || response.status >= 300 && response.status < 400) {
      return { reason: `the key set at ${jku} answered with a redirect, which is not followed` };
    }
    if (!response.ok)
      return { reason: `the key set at ${jku} answered HTTP ${response.status}` };
    let body;
    try {
      body = await response.json();
    } catch {
      if (signal.aborted)
        return unanswered();
      return { reason: `the key set at ${jku} is not JSON` };
    }
    if (!isKeySet(body))
      return { reason: `the key set at ${jku} is no JSON Web Key Set` };
    return { jwks: body };
  }
};
function isKeySet(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const { keys } = value;
  return Array.isArray(keys) && keys.every((key) => typeof key === "object" && key !== null && !Array.isArray(key));
}

// ../card/dist/liveCard.js
var CARD_FETCH_A2A_VERSION = "1.0";
async function fetchLiveCard(cardUrl, { timeoutMs, fetchImpl = fetch }) {
  const signal = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetchImpl(cardUrl, {
      signal,
      headers: { accept: "application/json", "A2A-Version": CARD_FETCH_A2A_VERSION }
    });
  } catch (err) {
    if (signal.aborted)
      throw new Error(`did not answer within ${timeoutMs / 1e3} s`);
    throw new Error(err.message);
  }
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`);
  let card;
  try {
    card = await response.json();
  } catch (err) {
    if (signal.aborted)
      throw new Error(`did not answer within ${timeoutMs / 1e3} s`);
    throw new Error(`not JSON (${err.message})`);
  }
  if (typeof card !== "object" || card === null || Array.isArray(card)) {
    throw new Error("not an agent card");
  }
  const signature = await checkSignatures(card, { cardUrl, signal, timeoutMs, fetchImpl });
  return signature ? { served: card, signature } : { served: card };
}

// ../card/dist/interfaces.js
var SPOKEN_BINDINGS = ["JSONRPC", "HTTP+JSON", "GRPC"];
var ABSENT_A2A_VERSION = "0.3";
var SPOKEN_VERSIONS_WORDS = "A2A 0.3 and 1.x";
function a2aVersionOf(agentInterface) {
  const version = agentInterface.protocolVersion?.trim() ?? "";
  return version === "" ? ABSENT_A2A_VERSION : version;
}
function isSpokenVersion(version) {
  const [majorText, minorText = "0"] = version.split(".");
  if (!/^\d+$/.test(majorText ?? "") || !/^\d+$/.test(minorText))
    return false;
  const major = Number(majorText);
  const minor = Number(minorText);
  return major === 1 || major === 0 && minor >= 3;
}
function isSpokenBinding(binding) {
  return SPOKEN_BINDINGS.some((spoken) => spoken.toUpperCase() === binding.toUpperCase());
}
function spokenInterfaces(card) {
  return (card.supportedInterfaces ?? []).filter((agentInterface) => Boolean(agentInterface.url) && isSpokenBinding(agentInterface.protocolBinding ?? "") && isSpokenVersion(a2aVersionOf(agentInterface)));
}
function cardToDial(card, taken) {
  return { ...card, supportedInterfaces: [taken] };
}
function noInterfaceFinding(card) {
  const listed2 = card.supportedInterfaces ?? [];
  if (listed2.length === 0)
    return "the card lists no interface";
  const lists = listed2.map((agentInterface) => {
    const version = agentInterface.protocolVersion?.trim() ?? "";
    const binding = agentInterface.protocolBinding || "no binding";
    const at = version === "" ? `${binding} with no A2A version` : `${binding} at A2A ${version}`;
    return agentInterface.url ? at : `${at} with no URL`;
  });
  return `the card lists no interface A2UIVerse speaks: it lists ${lists.join(" and ")}; A2UIVerse speaks ${listWords(SPOKEN_BINDINGS)} at ${SPOKEN_VERSIONS_WORDS}`;
}
function listWords(items) {
  return items.length < 2 ? items[0] ?? "" : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// ../card/dist/requirements.js
function signInAlternatives(card) {
  return (card.securityRequirements ?? []).map((requirement) => Object.fromEntries(Object.entries(requirement.schemes ?? {}).map(([name, scopes]) => [
    name,
    [...scopes?.list ?? []]
  ])));
}
function asksSignIn(card) {
  const alternatives = signInAlternatives(card);
  return alternatives.length > 0 && alternatives.every((alternative) => Object.keys(alternative).length > 0);
}
function signInFlow(scheme) {
  const declared = scheme?.scheme;
  if (declared?.$case === "openIdConnectSecurityScheme")
    return "redirect";
  if (declared?.$case !== "oauth2SecurityScheme")
    return void 0;
  const flow = declared.value.flows?.flow?.$case;
  return flow === "authorizationCode" ? "redirect" : flow === "deviceCode" ? "deviceCode" : void 0;
}
function redirectFirst(alternatives, flowOf) {
  const last = alternatives.findLastIndex((alternative) => flowOf(alternative) === "redirect");
  if (last < 0)
    return [...alternatives];
  const isDeviceCode = (alternative) => flowOf(alternative) === "deviceCode";
  return [
    ...alternatives.slice(0, last + 1).filter((alternative) => !isDeviceCode(alternative)),
    ...alternatives.slice(0, last).filter(isDeviceCode),
    ...alternatives.slice(last + 1)
  ];
}

// ../card/dist/accountCard.js
function servesExtendedCard(card) {
  return card.capabilities?.extendedAgentCard === true;
}
function signInBeyond(publicCard, accountCard) {
  const declared = new Set(Object.keys(publicCard.securitySchemes ?? {}));
  const schemes = Object.keys(accountCard.securitySchemes ?? {}).filter((scheme) => !declared.has(scheme));
  const asked = /* @__PURE__ */ new Map();
  for (const alternative of signInAlternatives(publicCard)) {
    for (const [scheme, scopes2] of Object.entries(alternative)) {
      const set = asked.get(scheme) ?? /* @__PURE__ */ new Set();
      for (const scope of scopes2)
        set.add(scope);
      asked.set(scheme, set);
    }
  }
  const scopes = [];
  const said = /* @__PURE__ */ new Set();
  for (const alternative of signInAlternatives(accountCard)) {
    for (const [scheme, list] of Object.entries(alternative)) {
      if (!declared.has(scheme))
        continue;
      for (const scope of list) {
        const key = JSON.stringify([scheme, scope]);
        if (asked.get(scheme)?.has(scope) || said.has(key))
          continue;
        said.add(key);
        scopes.push({ scheme, scope });
      }
    }
  }
  return { schemes, scopes };
}

// ../smoke-transport/dist/answers.js
import { A2A_ERROR_CODE, isJsonRpcError, VersionNotSupportedError } from "@a2a-js/sdk/errors";
import { GRPC_STATUS_CODE, isGrpcError } from "@a2a-js/sdk/errors/grpc";

// ../smoke-transport/dist/address.js
var DEFAULT_PORTS = { "http:": 80, "https:": 443 };
var GRPC_DEFAULT_PORT = 443;
function isGrpc(agentInterface) {
  return agentInterface.protocolBinding.toUpperCase() === "GRPC";
}
function addressOf(agentInterface) {
  const url = agentInterface.url.trim();
  if (!isGrpc(agentInterface))
    return fromUrl(url, { keepUrl: true });
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url))
    return fromUrl(url, { keepUrl: false });
  return fromBareHostPort(url);
}
function fromUrl(url, { keepUrl }) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return void 0;
  }
  const defaultPort = DEFAULT_PORTS[parsed.protocol];
  if (defaultPort === void 0 || parsed.hostname === "")
    return void 0;
  const port = parsed.port === "" ? defaultPort : Number(parsed.port);
  return {
    host: unbracketed(parsed.hostname),
    port,
    tls: parsed.protocol === "https:",
    dialUrl: keepUrl ? url : `${parsed.hostname}:${port}`
  };
}
function fromBareHostPort(hostPort) {
  let parsed;
  try {
    parsed = new URL(`placeholder://${hostPort}`);
  } catch {
    return void 0;
  }
  if (parsed.hostname === "" || parsed.host !== hostPort)
    return void 0;
  const host = unbracketed(parsed.hostname);
  const port = parsed.port === "" ? GRPC_DEFAULT_PORT : Number(parsed.port);
  return { host, port, tls: !isLocalMachine(host), dialUrl: `${parsed.hostname}:${port}` };
}
function unbracketed(hostname) {
  return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
}

// ../smoke-transport/dist/answers.js
var UnauthorizedError = class extends Error {
  constructor() {
    super("the agent refused the request for sign-in");
  }
};
function signInSignalOf(agentInterface) {
  return isGrpc(agentInterface) ? "UNAUTHENTICATED" : "401";
}
var NotServedError = class extends Error {
  constructor(answer) {
    super(`what answered there does not serve it: ${answer}`);
  }
};
function answeringFetch(base) {
  return async (input, init) => {
    const response = await base(input, init);
    if (response.status === 401) {
      await response.body?.cancel().catch(() => {
      });
      throw new UnauthorizedError();
    }
    if ((response.status === 404 || response.status === 405) && !await carriesA2aError(response.clone())) {
      await response.body?.cancel().catch(() => {
      });
      throw new NotServedError(`HTTP ${response.status}`);
    }
    return response;
  };
}
function readAnswerError(err) {
  if (err instanceof UnauthorizedError || err instanceof NotServedError)
    return err;
  if (err instanceof VersionNotSupportedError)
    return new NotServedError(err.message);
  if (isJsonRpcError(err) && err.envelopeCode === A2A_ERROR_CODE.METHOD_NOT_FOUND) {
    return new NotServedError(err.message);
  }
  if (isGrpcError(err)) {
    if (err.status === GRPC_STATUS_CODE.UNAUTHENTICATED)
      return new UnauthorizedError();
    if (err.status === GRPC_STATUS_CODE.UNIMPLEMENTED)
      return new NotServedError(err.message);
  }
  return err;
}
async function carriesA2aError(response) {
  let body;
  try {
    body = JSON.parse(await response.text());
  } catch {
    return false;
  }
  if (typeof body !== "object" || body === null)
    return false;
  const { error, code, message } = body;
  return typeof error === "object" && error !== null || typeof code === "number" && typeof message === "string";
}

// ../smoke-transport/dist/dial.js
import * as grpc from "@grpc/grpc-js";
import { ClientFactory, JsonRpcTransportFactory, RestTransportFactory, ServiceParameters, withA2AVersion } from "@a2a-js/sdk/client";
import { GrpcTransportFactory } from "@a2a-js/sdk/client/grpc";

// ../smoke-transport/dist/credentialOnBinding.js
function credentialOn(agentInterface, credential = {}) {
  if (!isGrpc(agentInterface))
    return { kind: "rides", serviceParameters: { ...credential } };
  const serviceParameters = {};
  for (const [header, value] of Object.entries(credential)) {
    const key = header.toLowerCase();
    if (!isPlainGrpcKey(key))
      return { kind: "cannot", header };
    serviceParameters[key] = value;
  }
  return { kind: "rides", serviceParameters };
}
function isPlainGrpcKey(key) {
  return /^[0-9a-z_.-]+$/.test(key) && !key.startsWith("grpc-") && !key.endsWith("-bin");
}

// ../smoke-transport/dist/extendedCard.js
import { AsyncLocalStorage } from "node:async_hooks";
import { AgentCard as AgentCard3 } from "@a2a-js/sdk";
import { A2A_ERROR_CODE as A2A_ERROR_CODE2, isJsonRpcError as isJsonRpcError2 } from "@a2a-js/sdk/errors";
import { GRPC_STATUS_CODE as GRPC_STATUS_CODE2, isGrpcError as isGrpcError2 } from "@a2a-js/sdk/errors/grpc";
var keeping = new AsyncLocalStorage();
function keepingFetch(base) {
  return async (input, init) => {
    const response = await base(input, init);
    const kept = keeping.getStore();
    if (kept) {
      kept.status = response.status;
      try {
        kept.body = JSON.parse(await response.clone().text());
      } catch {
        delete kept.body;
      }
    }
    return response;
  };
}
async function keepingAnswer(call) {
  const kept = {};
  try {
    return { kept, result: await keeping.run(kept, call) };
  } catch (error) {
    return { kept, error };
  }
}
function servedIn(kept, binding) {
  if (kept.status === void 0 || kept.status < 200 || kept.status >= 300)
    return void 0;
  const body = binding === "JSONRPC" ? resultOf(kept.body) : kept.body;
  return isObject6(body) ? body : void 0;
}
function resultOf(body) {
  return isObject6(body) && !("error" in body) ? body.result : void 0;
}
function servedFromMessage(message) {
  return AgentCard3.toJSON(message);
}
var NONE_REASONS = /* @__PURE__ */ new Set([
  "EXTENDED_AGENT_CARD_NOT_CONFIGURED",
  "UNSUPPORTED_OPERATION"
]);
var NONE_CODES = /* @__PURE__ */ new Set([
  A2A_ERROR_CODE2.EXTENDED_CARD_NOT_CONFIGURED,
  A2A_ERROR_CODE2.UNSUPPORTED_OPERATION
]);
var NONE_NAMES = /\b(ExtendedAgentCardNotConfiguredError|UnsupportedOperationError)\b/;
function noneAnswered(err, kept = {}) {
  if (!(err instanceof Error))
    return void 0;
  const reason = err.reason;
  if (typeof reason === "string" && NONE_REASONS.has(reason))
    return err.message;
  if (isJsonRpcError2(err) && NONE_CODES.has(err.envelopeCode))
    return err.message;
  const said = noneInBody(kept.body);
  if (said !== void 0)
    return said;
  if (isGrpcError2(err) && err.status === GRPC_STATUS_CODE2.FAILED_PRECONDITION) {
    const named2 = err.message.match(NONE_NAMES);
    if (named2)
      return err.message;
  }
  return void 0;
}
function noneInBody(body) {
  if (!isObject6(body))
    return void 0;
  const { error, code, message } = body;
  if (isObject6(error)) {
    const { details, code: errorCode, message: said } = error;
    const named2 = Array.isArray(details) && details.some((detail) => isObject6(detail) && typeof detail.reason === "string" && NONE_REASONS.has(detail.reason));
    if (named2 || typeof errorCode === "number" && NONE_CODES.has(errorCode)) {
      return typeof said === "string" ? said : "no extended card";
    }
    return void 0;
  }
  if (typeof code === "number" && NONE_CODES.has(code) && typeof message === "string") {
    return message;
  }
  return void 0;
}
function isObject6(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
async function takeExtendedCard(answer, { cardUrl, signal, timeoutMs, fetchImpl }) {
  switch (answer.kind) {
    case "unanswered":
      return { outcome: "unanswered" };
    case "refused":
      return { outcome: "refused" };
    case "none":
      return { outcome: "none", reason: answer.answer };
    case "failed":
      return { outcome: "failed", reason: answer.reason };
    case "read":
      return { outcome: "taken", card: answer.card };
    case "served": {
      let card;
      try {
        card = readCard(answer.served);
      } catch (err) {
        return { outcome: "unread", reason: err.message };
      }
      try {
        const signature = await checkSignatures(answer.served, {
          cardUrl,
          signal,
          timeoutMs,
          ...fetchImpl ? { fetchImpl } : {}
        });
        return { outcome: "taken", card, ...signature ? { signature } : {} };
      } catch (err) {
        const reason = err.message;
        return err instanceof UnconfirmedCardError ? { outcome: "unconfirmed", reason } : { outcome: "unanswered", reason };
      }
    }
  }
}

// ../smoke-transport/dist/opening.js
import { connect as connectTcp, isIP } from "node:net";
import { connect as connectTls } from "node:tls";
var openConnection = (address, { timeoutMs, alpn, signal }) => new Promise((resolve3, reject) => {
  if (signal?.aborted)
    return reject(signal.reason);
  const socket = address.tls ? connectTls({
    host: address.host,
    port: address.port,
    ALPNProtocols: [alpn],
    ...isIP(address.host) === 0 ? { servername: address.host } : {}
  }) : connectTcp({ host: address.host, port: address.port });
  const settle = (outcome) => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
    socket.removeAllListeners();
    socket.on("error", () => {
    });
    socket.destroy();
    outcome();
  };
  const onAbort = () => settle(() => reject(signal?.reason));
  const timer = setTimeout(() => settle(() => resolve3(false)), timeoutMs);
  signal?.addEventListener("abort", onAbort, { once: true });
  socket.once(address.tls ? "secureConnect" : "connect", () => settle(() => resolve3(true)));
  socket.once("error", () => settle(() => resolve3(false)));
});

// ../smoke-transport/dist/dial.js
var NoInterfaceReachedError = class extends Error {
  notReached;
  constructor(notReached) {
    super("no interface the card lists was reached");
    this.notReached = notReached;
  }
};
var NO_RESOLVER = {
  resolve: () => Promise.reject(new Error("the dial fetches no card"))
};
var Dialer = class {
  #options;
  #clients = /* @__PURE__ */ new Map();
  constructor(options) {
    this.#options = options;
  }
  /**
   * Walks the card's spoken interfaces and sends the request to the first one reached. Rejects
   * with `NoInterfaceReachedError` when none is, and with the signal's reason once it is aborted.
   */
  async dial({ card, first, ...send }) {
    const notReached = [];
    for (const agentInterface of walkOrder(card, first)) {
      const passed = (why2, header) => notReached.push({ interface: agentInterface, why: why2, ...header ? { header } : {} });
      const credential = credentialOn(agentInterface, send.credential);
      if (credential.kind === "cannot") {
        passed("credential", credential.header);
        continue;
      }
      const address = addressOf(agentInterface);
      if (!address || !await this.#open(agentInterface, address, send.signal)) {
        passed("connection");
        continue;
      }
      const events = this.send(card, agentInterface, send);
      let head;
      try {
        head = await events.next();
      } catch (error) {
        if (error instanceof NotServedError) {
          passed("unserved");
          continue;
        }
        head = { error };
      }
      return { taken: agentInterface, notReached, events: fromHead(head, events) };
    }
    throw new NoInterfaceReachedError(notReached);
  }
  /**
   * Asks for the extended card an agent serves the account (task-20.8 decisions 7, 9, 10): the
   * public card's spoken interfaces walked as a dispatch walks them, moving on only from one
   * never reached, the credential carried as a dispatch carries it on each binding. Never
   * rejects: an answer that is no card says why.
   */
  async fetchExtendedCard({ card, first, credential, signal }) {
    const notReached = [];
    try {
      for (const agentInterface of walkOrder(card, first)) {
        const passed = (why2, header) => notReached.push({ interface: agentInterface, why: why2, ...header ? { header } : {} });
        const carried = credentialOn(agentInterface, credential);
        if (carried.kind === "cannot") {
          passed("credential", carried.header);
          continue;
        }
        const address = addressOf(agentInterface);
        if (!address || !await this.#open(agentInterface, address, signal)) {
          passed("connection");
          continue;
        }
        const client = await this.#client(card, agentInterface);
        const asked = await keepingAnswer(() => client.transport.getExtendedAgentCard({ tenant: "" }, {
          ...signal ? { signal } : {},
          serviceParameters: ServiceParameters.createFrom(carried.serviceParameters, withA2AVersion(client.protocolVersion))
        }));
        if ("error" in asked) {
          const none = noneAnswered(asked.error, asked.kept) !== void 0;
          if (!none && readAnswerError(asked.error) instanceof NotServedError) {
            passed("unserved");
            continue;
          }
          if (signal?.aborted)
            return { notReached, answer: { kind: "unanswered" } };
          return {
            taken: agentInterface,
            notReached,
            answer: answerOf(asked.error, agentInterface, asked)
          };
        }
        return {
          taken: agentInterface,
          notReached,
          answer: cardOf(asked.result, agentInterface, asked.kept)
        };
      }
      return { notReached, answer: { kind: "unanswered" } };
    } catch (err) {
      if (signal?.aborted)
        return { notReached, answer: { kind: "unanswered" } };
      return { notReached, answer: { kind: "failed", reason: err.message } };
    }
  }
  /**
   * One request to an interface already taken, with no walk: a resend after a refresh, a repair
   * sent back in the same dispatch.
   */
  async *send(card, taken, { params, credential, serviceParameters, signal }) {
    const carried = credentialOn(taken, credential);
    if (carried.kind === "cannot") {
      throw new Error(`the credential's header "${carried.header}" is not a name gRPC can carry`);
    }
    try {
      const client = await this.#client(card, taken);
      yield* client.sendMessageStream(params, {
        ...signal ? { signal } : {},
        serviceParameters: { ...serviceParameters, ...carried.serviceParameters }
      });
    } catch (err) {
      throw readAnswerError(err);
    }
  }
  /** A2A's cancel for one task, sent to the interface its request went to. */
  async cancelTask(card, taken, id) {
    const client = await this.#client(card, taken);
    try {
      await client.cancelTask({ tenant: "", id, metadata: void 0 });
    } catch (err) {
      throw readAnswerError(err);
    }
  }
  async #open(agentInterface, address, signal) {
    const open = this.#options.openConnection ?? openConnection;
    return open(address, {
      timeoutMs: this.#options.connectTimeoutMs,
      alpn: isGrpc(agentInterface) ? "h2" : "http/1.1",
      ...signal ? { signal } : {}
    });
  }
  /** The A2A SDK's client for one interface, made once and kept. */
  #client(card, taken) {
    const key = JSON.stringify([
      taken.url,
      taken.protocolBinding,
      taken.protocolVersion,
      taken.tenant
    ]);
    let pending = this.#clients.get(key);
    if (!pending) {
      const address = addressOf(taken);
      if (!address)
        return Promise.reject(new Error(`no address in ${taken.url}`));
      const fetchImpl = answeringFetch(keepingFetch(this.#options.fetchImpl ?? fetch));
      const legacyCompat = { enabled: true };
      const factory = new ClientFactory({
        transports: [
          new JsonRpcTransportFactory({ fetchImpl, legacyCompat }),
          new RestTransportFactory({ fetchImpl, legacyCompat }),
          new GrpcTransportFactory({
            legacyCompat,
            grpcChannelCredentials: address.tls ? grpc.credentials.createSsl() : grpc.credentials.createInsecure()
          })
        ],
        cardResolver: NO_RESOLVER
      });
      pending = factory.createFromAgentCard(cardToDial(card, { ...taken, url: address.dialUrl })).catch((err) => {
        this.#clients.delete(key);
        throw err;
      });
      this.#clients.set(key, pending);
    }
    return pending;
  }
};
function atA2a0_3(agentInterface) {
  return a2aVersionOf(agentInterface).startsWith("0.");
}
function cardOf(result, taken, kept) {
  const legacy = atA2a0_3(taken);
  if (isGrpc(taken)) {
    return legacy ? { kind: "read", card: atCardVersion(result) } : { kind: "served", served: servedFromMessage(result) };
  }
  const served = servedIn(kept, taken.protocolBinding === "JSONRPC" ? "JSONRPC" : "HTTP+JSON");
  if (!served)
    return { kind: "failed", reason: "the answer held no card" };
  const named2 = typeof served.name === "string";
  if (legacy && named2 && cardReadError(served) !== void 0) {
    return { kind: "read", card: atCardVersion(result) };
  }
  return { kind: "served", served };
}
function answerOf(raw, taken, asked) {
  const none = noneAnswered(raw, asked.kept);
  if (none !== void 0)
    return { kind: "none", answer: none };
  const err = readAnswerError(raw);
  if (err instanceof UnauthorizedError)
    return { kind: "refused" };
  if (!isGrpc(taken)) {
    const served = servedIn(asked.kept, taken.protocolBinding === "JSONRPC" ? "JSONRPC" : "HTTP+JSON");
    if (served)
      return { kind: "served", served };
  }
  return { kind: "failed", reason: err instanceof Error ? err.message : String(err) };
}
function walkOrder(card, first) {
  const spoken = spokenInterfaces(card);
  const remembered = first && spoken.find((listed2) => sameInterface(listed2, first));
  return remembered ? [remembered, ...spoken.filter((listed2) => listed2 !== remembered)] : spoken;
}
function sameInterface(a, b) {
  return a.url === b.url && a.protocolBinding === b.protocolBinding && a.protocolVersion === b.protocolVersion && a.tenant === b.tenant;
}
async function* fromHead(head, rest) {
  if ("error" in head)
    throw head.error;
  if (head.done)
    return;
  yield head.value;
  yield* rest;
}

// ../smoke-transport/dist/notReachedWords.js
function passedOverNote(entry, taken) {
  const passed = entry.why === "credential" ? "was passed over" : "was not reached";
  return `${named(entry.interface)} (${entry.interface.url}) ${passed}: ${why(entry)}; the request went to ${named(taken)}`;
}
function noneReachedFinding(notReached) {
  const tried = notReached.map((entry) => `${named(entry.interface)} (${entry.interface.url}): ${why(entry)}`);
  return `no interface the card lists was reached: ${tried.join("; ")}`;
}
function named(agentInterface) {
  return `${agentInterface.protocolBinding} at A2A ${a2aVersionOf(agentInterface)}`;
}
function why(entry) {
  switch (entry.why) {
    case "connection":
      return "no connection could be opened";
    case "unserved":
      return "what answered there does not serve it";
    case "credential":
      return `the credential's header "${entry.header ?? ""}" is not a name gRPC can carry`;
  }
}

// ../smoke-transport/dist/smokeRunner.js
import { randomUUID } from "node:crypto";
import { Role, TaskState as TaskState2 } from "@a2a-js/sdk";
import { ServiceParameters as ServiceParameters2, withA2AExtensions } from "@a2a-js/sdk/client";

// ../smoke-transport/dist/taskStateWord.js
import { TaskState } from "@a2a-js/sdk";
var WORDS = {
  [TaskState.TASK_STATE_UNSPECIFIED]: "unknown",
  [TaskState.TASK_STATE_SUBMITTED]: "submitted",
  [TaskState.TASK_STATE_WORKING]: "working",
  [TaskState.TASK_STATE_COMPLETED]: "completed",
  [TaskState.TASK_STATE_FAILED]: "failed",
  [TaskState.TASK_STATE_CANCELED]: "canceled",
  [TaskState.TASK_STATE_INPUT_REQUIRED]: "input-required",
  [TaskState.TASK_STATE_REJECTED]: "rejected",
  [TaskState.TASK_STATE_AUTH_REQUIRED]: "auth-required",
  [TaskState.UNRECOGNIZED]: "unknown"
};
function taskStateWord(state) {
  return WORDS[state] ?? "unknown";
}

// ../smoke-transport/dist/smokeRunner.js
var SMOKE_CONNECT_TIMEOUT_MS = 1e4;
var FAILED_STATES = /* @__PURE__ */ new Set(["failed", "canceled", "rejected"]);
var ENDED_STATES = /* @__PURE__ */ new Set([
  TaskState2.TASK_STATE_COMPLETED,
  TaskState2.TASK_STATE_FAILED,
  TaskState2.TASK_STATE_CANCELED,
  TaskState2.TASK_STATE_REJECTED,
  TaskState2.TASK_STATE_INPUT_REQUIRED,
  TaskState2.TASK_STATE_AUTH_REQUIRED
]);
function a2aSmokeRunner(options = {}) {
  const base = options.fetchImpl ?? fetch;
  return async ({ card, entitlement, words, timeoutMs, headers }) => {
    if (spokenInterfaces(card).length === 0) {
      return { kind: "error", message: noInterfaceFinding(card) };
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    const left = new AbortController();
    const signal = AbortSignal.any([timeout, left.signal]);
    const dialer = new Dialer({
      connectTimeoutMs: options.connectTimeoutMs ?? SMOKE_CONNECT_TIMEOUT_MS,
      fetchImpl: (input, init) => base(input, { ...init, signal }),
      ...options.openConnection ? { openConnection: options.openConnection } : {}
    });
    const message = {
      messageId: randomUUID(),
      contextId: "",
      taskId: "",
      role: Role.ROLE_USER,
      parts: [
        { content: { $case: "text", value: words }, metadata: void 0, filename: "", mediaType: "" }
      ],
      metadata: { [A2UI_RENDERER_CAPABILITIES_KEY]: rendererCapabilities(entitlement) },
      extensions: [],
      referenceTaskIds: []
    };
    const messages = [];
    let last;
    let answered;
    let reached;
    try {
      const dialed = await dialer.dial({
        card,
        params: { tenant: "", message, configuration: void 0, metadata: void 0 },
        ...headers ? { credential: headers } : {},
        serviceParameters: ServiceParameters2.create(withA2AExtensions(A2UI_EXTENSION_URI)),
        signal
      });
      reached = { taken: dialed.taken, notReached: dialed.notReached };
      for await (const event of dialed.events) {
        const parts = partsOf(event);
        for (const part of parts)
          messages.push(...a2uiMessagesIn(dataOf(part)));
        const status = statusOf(event);
        if (status)
          last = status;
        if (event.payload?.$case === "message")
          answered = parts;
        if (status?.state === TaskState2.TASK_STATE_AUTH_REQUIRED)
          break;
      }
    } catch (err) {
      if (err instanceof NoInterfaceReachedError) {
        return { kind: "unreached", notReached: err.notReached };
      }
      if (err instanceof UnauthorizedError && reached)
        return { kind: "unauthorized", ...reached };
      if (timeout.aborted) {
        return { kind: "error", message: `the agent did not answer within ${timeoutMs / 1e3} s` };
      }
      return { kind: "error", message: err.message };
    } finally {
      left.abort();
    }
    if (last && ENDED_STATES.has(last.state)) {
      return {
        kind: "ended",
        messages,
        state: taskStateWord(last.state),
        ...wordsOf2(last.message?.parts),
        ...reached
      };
    }
    if (answered) {
      return {
        kind: "ended",
        messages,
        state: taskStateWord(TaskState2.TASK_STATE_COMPLETED),
        ...wordsOf2(answered),
        ...reached
      };
    }
    return {
      kind: "unfinished",
      messages,
      ...last ? { state: taskStateWord(last.state) } : {},
      ...reached
    };
  };
}
function partsOf(event) {
  const payload = event.payload;
  switch (payload?.$case) {
    case "message":
      return payload.value.parts;
    case "task":
    case "statusUpdate":
      return payload.value.status?.message?.parts ?? [];
    default:
      return [];
  }
}
function statusOf(event) {
  const payload = event.payload;
  return payload?.$case === "task" || payload?.$case === "statusUpdate" ? payload.value.status : void 0;
}
function dataOf(part) {
  return part.content?.$case === "data" ? part.content.value : void 0;
}
function wordsOf2(parts) {
  const data = (parts ?? []).map(dataOf).find((value) => readAuthRequired(value) !== void 0);
  const text = (parts ?? []).flatMap((part) => part.content?.$case === "text" ? [part.content.value.trim()] : []).filter(Boolean).join("\n");
  return {
    ...data === void 0 ? {} : { data },
    ...text === "" ? {} : { text }
  };
}

// src/credential.ts
var UNSUPPORTED_SCHEME = "the card’s sign-in scheme is not supported here: a credential rides as a header, for OAuth with the authorization-code flow or the device-code flow, OpenID Connect, http bearer, or apiKey in a header";
function credentialHeaders(card, secret) {
  const usable = signInAlternatives(card).flatMap((alternative) => {
    const keys = Object.keys(alternative);
    if (keys.length !== 1) return [];
    const scheme = card.securitySchemes[keys[0]];
    const headers = headersFor(scheme, secret);
    return headers ? [{ headers, flow: signInFlow(scheme) }] : [];
  });
  const [first] = redirectFirst(usable, ({ flow }) => flow);
  return first ? { ok: true, headers: first.headers } : { ok: false, finding: UNSUPPORTED_SCHEME };
}
function headersFor(scheme, secret) {
  const declared = scheme?.scheme;
  const bearer = { Authorization: `Bearer ${secret}` };
  switch (declared?.$case) {
    case "oauth2SecurityScheme":
      return signInFlow(scheme) ? bearer : void 0;
    case "openIdConnectSecurityScheme":
      return bearer;
    case "httpAuthSecurityScheme":
      return declared.value.scheme.toLowerCase() === "bearer" ? bearer : void 0;
    case "apiKeySecurityScheme":
      return declared.value.location === "header" && declared.value.name !== "" ? { [declared.value.name]: secret } : void 0;
    default:
      return void 0;
  }
}

// src/marketplace.ts
var trim = (base) => base.replace(/\/+$/, "");
async function get(base, path, fetchImpl) {
  try {
    return await fetchImpl(`${trim(base)}/${path}`);
  } catch (err) {
    throw new Error(`cannot reach the marketplace at ${base}: ${err.message}`);
  }
}
async function fetchIndex(base, fetchImpl = fetch) {
  const response = await get(base, MARKETPLACE_ROUTES.index, fetchImpl);
  if (!response.ok) {
    throw new Error(`the marketplace answered ${response.status} to ${MARKETPLACE_ROUTES.index}`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error(`${MARKETPLACE_ROUTES.index} is not a list`);
  return data.map((item, i) => {
    const read = validateIndexEntry(item);
    if (!read.ok) {
      throw new Error(
        `${MARKETPLACE_ROUTES.index}[${i}] is not an entry: ${read.errors.join("; ")}`
      );
    }
    return read.value;
  });
}
async function fetchArtifactFile(base, artifactId, path, fetchImpl = fetch) {
  const route = artifactPath(artifactId, path);
  const response = await get(base, route, fetchImpl);
  if (!response.ok) throw new Error(`the marketplace answered ${response.status} to ${route}`);
  return new Uint8Array(await response.arrayBuffer());
}
async function post(base, path, body, token, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(`${trim(base)}/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...token === void 0 ? {} : { authorization: `Bearer ${token}` }
      },
      body: JSON.stringify(body)
    });
  } catch (err) {
    throw new Error(`cannot reach the marketplace at ${base}: ${err.message}`);
  }
  let parsed = void 0;
  const text = await response.text();
  if (text !== "") {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  return { status: response.status, body: parsed };
}
var postClaim = (base, name, fetchImpl = fetch) => post(base, MARKETPLACE_ROUTES.claim, { publisher: name }, void 0, fetchImpl);
var postPublish = (base, token, body, fetchImpl = fetch) => post(base, MARKETPLACE_ROUTES.publish, body, token, fetchImpl);
var postUnpublish = (base, token, appId, fetchImpl = fetch) => post(base, MARKETPLACE_ROUTES.unpublish, { appId }, token, fetchImpl);
function findingsOf(answer, route) {
  const body = answer.body;
  if (typeof body === "object" && body !== null && Array.isArray(body.findings) && body.findings.every((f) => typeof f === "string")) {
    return body.findings;
  }
  return [`the marketplace answered ${answer.status} to ${route} with no findings`];
}

// src/notices.ts
function noticesOf(entries, publisher) {
  return entries.flatMap((entry) => {
    const flag = entry.aheadOfStore;
    if (entry.publisher !== publisher || !flag) return [];
    return [
      {
        appId: entry.appId,
        catalogIds: [...flag.catalogIds],
        ...flag.version === void 0 ? {} : { version: flag.version },
        seenAt: flag.seenAt
      }
    ];
  });
}
function describeLacks(flag) {
  const lacks = [];
  if (flag.catalogIds.length > 0) {
    lacks.push(
      `catalog${flag.catalogIds.length === 1 ? "" : "s"} ${flag.catalogIds.join(", ")} the Store has no artifact for`
    );
  }
  if (flag.version !== void 0) lacks.push(`version ${flag.version} the Store does not know`);
  return lacks.join(", and ");
}
function describeNotice(notice) {
  return `notice: ${notice.appId} is ahead of the Store: its card declares ${describeLacks(notice)}; publish it`;
}

// src/preview.ts
var DEFAULT_CARD_TIMEOUT_MS = 1e4;
var DEFAULT_SMOKE_TIMEOUT_MS = 6e4;
var CREDENTIAL_NEEDED = "the card requires sign-in: set STELLIFY_CREDENTIAL to a credential of your own for this agent";
var CREDENTIAL_NOT_SENT = "the card requires no sign-in: the credential is not sent, and the marketplace captures this app’s preview itself at publish";
var neverFinished = (state) => state === void 0 ? "the agent never finished: the stream ended before any answer" : `the agent never finished: the stream ended with its task still ${state}`;
var ACCOUNT_CARD_READ = "the agent serves your account a card of its own: the request walks its interfaces, as a dispatch to your account will";
function noAccountCardNote(taken, timeoutMs) {
  return `the agent served your account no card of its own (${whyNone(taken, timeoutMs)}): the preview went ahead on the public card`;
}
function whyNone({ outcome, reason }, timeoutMs) {
  switch (outcome) {
    case "none":
      return "it has none";
    case "refused":
      return "it refused your credential";
    case "unanswered":
      return reason ?? `it did not answer within ${timeoutMs / 1e3} s`;
    case "unread":
      return `it could not be read: ${reason ?? ""}`;
    case "unconfirmed":
      return `it could not be confirmed: ${reason ?? ""}`;
    default:
      return reason ?? "it answered no card";
  }
}
function unusedOnAccountCard(publicCard, accountCard) {
  const { schemes, scopes } = signInBeyond(publicCard, accountCard);
  const named2 = readSupportedCatalogIds(publicCard);
  const own = readSupportedCatalogIds(accountCard);
  const held = new Set(named2.ok ? named2.value : []);
  const catalogs = (own.ok ? own.value : []).filter((id) => !held.has(id));
  return [
    ...schemes.map(
      (scheme) => `your account's card names the sign-in scheme "${scheme}", which the public card does not declare: A2UIVerse never signs in from an account's card`
    ),
    ...scopes.map(
      ({ scheme, scope }) => `your account's card asks the scope "${scope}" of "${scheme}", which the public card does not ask: A2UIVerse asks only what the card as installed asks`
    ),
    ...catalogs.map(
      (id) => `your account's card names the catalog id "${id}", which the public card does not: A2UIVerse paints your app in the catalogs the public card names`
    )
  ];
}
function heldElsewhereNote(catalogId, packedFor) {
  const supplied = SUPPORTED_HOST_INTERFACES.map((name) => JSON.stringify(name)).join(", ");
  return `the marketplace holds catalog ${JSON.stringify(catalogId)} at a build packed for host interface ${JSON.stringify(packedFor)}, while the platform supplies ${supplied}: it is not resolved, and publish takes a new build of it`;
}
function preview(options) {
  return previewWith(options, {});
}
async function previewWith(options, deps) {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const smoke = deps.smoke ?? a2aSmokeRunner({ fetchImpl });
  const findings = [];
  const notes = [];
  let notices = [];
  const result = (document, signIn2) => ({
    document,
    ...signIn2 === void 0 ? {} : { signIn: signIn2 },
    findings,
    notices,
    notes
  });
  let served;
  const cardTimeoutMs = options.cardTimeoutMs ?? DEFAULT_CARD_TIMEOUT_MS;
  const began = Date.now();
  try {
    const live = await fetchLiveCard(options.cardUrl, { timeoutMs: cardTimeoutMs, fetchImpl });
    served = live.served;
    if (live.signature) notes.push(passedNote(live.signature));
  } catch (err) {
    const what = err instanceof UnconfirmedCardError ? "confirmed" : "fetched";
    findings.push(`the card at ${options.cardUrl} could not be ${what}: ${err.message}`);
    return result(null);
  }
  let card;
  try {
    card = readCard(served);
  } catch (err) {
    findings.push(`the card at ${options.cardUrl} could not be read: ${err.message}`);
    return result(null);
  }
  const read = readSupportedCatalogIds(card);
  if (!read.ok && read.otherVersions) {
    findings.push(...read.errors);
    return result(null);
  }
  if (!card.version) {
    findings.push("the card has no version: the card's `version` is the app's version");
  }
  if (spokenInterfaces(card).length === 0) findings.push(noInterfaceFinding(card));
  const declared = read.ok ? read.value : [];
  if (!read.ok) findings.push(...read.errors.map((e) => `the card's ${e}`));
  const signIn = asksSignIn(card);
  const given = options.credential !== void 0 && options.credential !== "";
  let headers;
  if (signIn) {
    if (!given) findings.push(CREDENTIAL_NEEDED);
    else {
      const chosen = credentialHeaders(card, options.credential);
      if (chosen.ok) headers = chosen.headers;
      else findings.push(chosen.finding);
    }
  } else if (given) {
    notes.push(CREDENTIAL_NOT_SENT);
  }
  const gated = [];
  for (const [index, files] of options.catalogs.entries()) {
    const gate = await gateArtifact(files, index);
    findings.push(...gate.findings);
    if (gate.artifact) gated.push(gate.artifact);
  }
  if (findings.length > 0) return result(null, signIn);
  const schemas = /* @__PURE__ */ new Map([
    [BASIC_CATALOG_ID, BASIC_CATALOG_SCHEMA]
  ]);
  for (const artifact of gated) {
    const schema = parseJson2(artifact.files.get(artifact.descriptor.schema));
    if (schema) schemas.set(artifact.descriptor.catalogId, schema);
  }
  if (options.marketplace !== void 0) {
    try {
      const entries = await fetchIndex(options.marketplace, fetchImpl);
      if (options.publisher !== void 0) notices = noticesOf(entries, options.publisher);
      for (const id of declared) {
        if (schemas.has(id)) continue;
        const held = entries.find((e) => e.publisher === options.publisher && id in e.catalogs);
        if (!held) continue;
        const artifactId = held.catalogs[id];
        const descriptor = validateArtifactDescriptor(
          parseJson2(
            await fetchArtifactFile(
              options.marketplace,
              artifactId,
              ARTIFACT_DESCRIPTOR_FILE,
              fetchImpl
            )
          )
        );
        if (!descriptor.ok) {
          notes.push(`the marketplace’s artifact ${artifactId} has no readable descriptor`);
          continue;
        }
        const packedFor = descriptor.value.hostInterface;
        if (!SUPPORTED_HOST_INTERFACES.includes(packedFor)) {
          notes.push(heldElsewhereNote(id, packedFor));
          continue;
        }
        const schema = parseJson2(
          await fetchArtifactFile(
            options.marketplace,
            artifactId,
            descriptor.value.schema,
            fetchImpl
          )
        );
        if (schema) schemas.set(id, schema);
      }
    } catch (err) {
      notes.push(`${err.message}; a catalog the marketplace holds is not resolved`);
    }
  }
  let dialed = card;
  if (headers && servesExtendedCard(card)) {
    const timeoutMs = Math.max(cardTimeoutMs - (Date.now() - began), 0);
    const signal = AbortSignal.timeout(timeoutMs);
    const ask = deps.extendedCard ?? ((asked) => new Dialer({ connectTimeoutMs: SMOKE_CONNECT_TIMEOUT_MS, fetchImpl }).fetchExtendedCard(
      asked
    ));
    const fetched = await ask({ card, credential: headers, signal });
    const taken = await takeExtendedCard(fetched.answer, {
      cardUrl: options.cardUrl,
      signal,
      timeoutMs,
      fetchImpl
    });
    if (taken.card) {
      notes.push(ACCOUNT_CARD_READ);
      if (taken.signature) {
        notes.push(passedNote(taken.signature).replace(/^the card's/, "your account's card's"));
      }
      notes.push(...unusedOnAccountCard(card, taken.card));
      if (spokenInterfaces(taken.card).length === 0) {
        findings.push(
          `your account's card ${noInterfaceFinding(taken.card).replace(/^the card /, "")}`
        );
        return result(null, signIn);
      }
      dialed = taken.card;
    } else {
      notes.push(noAccountCardNote(taken, timeoutMs));
    }
  }
  const entitlement = entitlementOf(declared);
  const words = smokeWords(card);
  const seen = await smoke({
    card: dialed,
    entitlement,
    words,
    timeoutMs: options.smokeTimeoutMs ?? DEFAULT_SMOKE_TIMEOUT_MS,
    ...headers ? { headers } : {}
  });
  if ("taken" in seen)
    notes.push(...seen.notReached.map((entry) => passedOverNote(entry, seen.taken)));
  const judged = judge2(seen, headers !== void 0);
  if ("findings" in judged) {
    findings.push(...judged.findings);
    return result(null, signIn);
  }
  const painted = checkPaint(judged.messages, { entitlement, schemaFor: (id) => schemas.get(id) });
  findings.push(...painted.findings);
  if (findings.length > 0) return result(null, signIn);
  return result(
    {
      appId: options.appId,
      version: card.version,
      words,
      messages: painted.paint,
      capturedBy: "publisher",
      capturedAt: (options.now?.() ?? /* @__PURE__ */ new Date()).toISOString()
    },
    signIn
  );
}
function judge2(seen, credentialSent) {
  switch (seen.kind) {
    case "unauthorized":
      return {
        findings: [
          credentialSent ? `the agent refused the credential: ${signInSignalOf(seen.taken)}` : `the agent answered ${signInSignalOf(seen.taken)}, but its card requires no sign-in`
        ]
      };
    case "unreached":
      return { findings: [noneReachedFinding(seen.notReached)] };
    case "error":
      return { findings: [`the smoke request failed: ${seen.message}`] };
    case "unfinished":
      return { findings: [neverFinished(seen.state)] };
    case "ended":
      if (seen.state === "auth-required") {
        return {
          findings: [
            credentialSent ? `the agent asked to sign in although a credential was sent: ${askedFor(seen.data)}` : "the agent asked to sign in, but its card requires no sign-in"
          ]
        };
      }
      if (FAILED_STATES.has(seen.state)) {
        return {
          findings: [
            `the agent ended the task as ${seen.state}${seen.text ? `: ${seen.text}` : ""}`
          ]
        };
      }
      return { messages: seen.messages };
  }
}
function askedFor(data) {
  const request = readAuthRequired(data);
  if (!request) return "naming no scheme";
  return request.securityRequirements.map(
    (alternative) => Object.entries(alternative.schemes).map(
      ([scheme, { list: scopes }]) => scopes.length > 0 ? `${scheme} (${scopes.join(", ")})` : scheme
    ).join(" and ")
  ).join(" or ");
}
function parseJson2(bytes) {
  if (!bytes) return void 0;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return void 0;
  }
}

// src/verbs.ts
var unreachable = (err) => ({ ok: false, findings: [err.message] });
async function claim({ marketplace, name }, deps = {}) {
  let answer;
  try {
    answer = await postClaim(marketplace, name, deps.fetchImpl);
  } catch (err) {
    return unreachable(err);
  }
  if (answer.status === 201) {
    const body = answer.body;
    if (typeof body?.publisher === "string" && typeof body.token === "string") {
      return { ok: true, marketplace, publisher: body.publisher, token: body.token };
    }
    return {
      ok: false,
      status: answer.status,
      findings: [
        `the marketplace answered 201 to ${MARKETPLACE_ROUTES.claim} without a name and a token`
      ]
    };
  }
  return { ok: false, status: answer.status, findings: findingsOf(answer, MARKETPLACE_ROUTES.claim) };
}
var base64Of = (files) => Object.fromEntries(
  [...files].map(([path, bytes]) => [path, Buffer.from(bytes).toString("base64")])
);
async function publish(options, deps = {}) {
  if (options.preview !== void 0) {
    const read = validatePreview(options.preview);
    if (!read.ok) {
      return {
        ok: false,
        findings: read.errors.map((e) => `the preview is not a preview document: ${e}`)
      };
    }
  }
  const body = {
    appId: options.appId,
    cardUrl: options.cardUrl,
    catalogs: options.catalogs.map((files) => ({ files: base64Of(files) })),
    ...options.preview === void 0 ? {} : { preview: options.preview }
  };
  let answer;
  try {
    answer = await postPublish(options.marketplace, options.token, body, deps.fetchImpl);
  } catch (err) {
    return unreachable(err);
  }
  const outcome = answer.body;
  if (answer.status === 200 && outcome?.ok === true && typeof outcome.appId === "string" && typeof outcome.version === "string" && typeof outcome.summary === "string") {
    const notes = Array.isArray(outcome.notes) ? outcome.notes.filter((n) => typeof n === "string") : [];
    return {
      ok: true,
      appId: outcome.appId,
      version: outcome.version,
      summary: outcome.summary,
      notes
    };
  }
  return {
    ok: false,
    status: answer.status,
    findings: findingsOf(answer, MARKETPLACE_ROUTES.publish)
  };
}
async function unpublish(options, deps = {}) {
  let answer;
  try {
    answer = await postUnpublish(options.marketplace, options.token, options.appId, deps.fetchImpl);
  } catch (err) {
    return unreachable(err);
  }
  const outcome = answer.body;
  if (answer.status === 200 && outcome?.ok === true && typeof outcome.appId === "string") {
    return { ok: true, appId: outcome.appId };
  }
  return {
    ok: false,
    status: answer.status,
    findings: findingsOf(answer, MARKETPLACE_ROUTES.unpublish)
  };
}
async function listPublished({ marketplace, publisher }, deps = {}) {
  try {
    const entries = await fetchIndex(marketplace, deps.fetchImpl);
    const apps = entries.filter((entry) => entry.publisher === publisher).map((entry) => ({
      appId: entry.appId,
      version: publishedVersionOf(entry),
      cardUrl: entry.cardUrl,
      catalogs: { ...entry.catalogs },
      retired: [...entry.retired],
      publishedAt: entry.publishedAt,
      ...entry.aheadOfStore ? {
        aheadOfStore: {
          catalogIds: [...entry.aheadOfStore.catalogIds],
          ...entry.aheadOfStore.version === void 0 ? {} : { version: entry.aheadOfStore.version },
          seenAt: entry.aheadOfStore.seenAt
        }
      } : {}
    }));
    return { ok: true, apps, notices: noticesOf(entries, publisher) };
  } catch (err) {
    return unreachable(err);
  }
}

export {
  defineConfig,
  stellify,
  artifactFiles,
  writeArtifact,
  describeLacks,
  describeNotice,
  preview,
  claim,
  publish,
  unpublish,
  listPublished
};
