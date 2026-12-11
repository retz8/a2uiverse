/**
 * The catalog artifact (SPEC §9.1, task 11.2): the descriptor `artifact.json` at the root of a
 * packed catalog, and the checks over its files. Normative definition:
 * `../contracts/catalog-artifact.schema.json`, mirrored here as the schema the sdk compiles —
 * the sdk runs in the browser too — and asserted equal by `catalog.contract.test.ts`. The pack
 * tool writes a descriptor; the marketplace, the registry and the client validate it with this one
 * compiled schema and one error format. The schema is versioned with the sdk; a change to its
 * shape is additive.
 */
import {Ajv2020} from 'ajv/dist/2020.js';
import {catalogDocumentErrors} from './a2ui/catalogDocument.js';
import {schemaErrors, type Validation} from './validate.js';

/** The descriptor's file name at the artifact's root. */
export const ARTIFACT_DESCRIPTOR_FILE = 'artifact.json';

/** A path relative to the artifact's root: no leading slash, no `..` segment, no backslash. */
const RELATIVE_PATH_PATTERN = '^(?!/)(?!.*(^|/)\\.\\.(/|$))[^\\\\]+$';

/** `sha256-<base64>`: a SHA-256 digest is 32 bytes, 43 base64 characters and one `=`. */
const HASH_PATTERN = '^sha256-[A-Za-z0-9+/]{43}=$';

export const ARTIFACT_DESCRIPTOR_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://a2uiverse.dev/contracts/catalog-artifact',
  title: 'A2UIVerse catalog artifact descriptor',
  description:
    'artifact.json at the root of a catalog artifact (catalog.json, artifact). Written by Stellify, the pack tool; validated by the marketplace at publish, the registry at install and the client at load, with one compiled schema. Versioned with the sdk; a change to its shape is additive.',
  type: 'object',
  additionalProperties: false,
  required: ['catalogId', 'entry', 'schema', 'hostInterface', 'files', 'package', 'packedBy'],
  properties: {
    catalogId: {
      type: 'string',
      minLength: 1,
      description:
        "The catalog's id — CATALOG.id, equal to the catalogId inside the schema file. Not necessarily a resolvable URI (A2UI).",
    },
    entry: {
      $ref: '#/$defs/relativePath',
      description:
        "The one ESM, relative to the artifact's root; a key of files. It defines no custom element for an entry of its catalog.",
    },
    schema: {
      $ref: '#/$defs/relativePath',
      description: "The catalog's catalog.json, relative to the artifact's root; a key of files.",
    },
    hostInterface: {
      type: 'string',
      pattern: '^[0-9]+\\.[0-9]+\\.[0-9]+(-v[0-9]+\\.[0-9]+)?$',
      description:
        'The host-module interface the entry was built against, by name: the A2UI runtime release the host lends and the A2UI version its entry points speak, as 0.17.0-v1.0.',
    },
    files: {
      type: 'object',
      minProperties: 2,
      propertyNames: {$ref: '#/$defs/relativePath'},
      additionalProperties: {
        type: 'string',
        pattern: HASH_PATTERN,
        description: "The file's SHA-256 digest, base64, in the sha256-<base64> form.",
      },
      description:
        "Every file of the artifact but this descriptor, by path relative to the artifact's root, with its hash. A stylesheet among them is held to the build's frames, a rule it aims at :root, html or body landing on the frame (catalog.json, artifact).",
    },
    package: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'version'],
      properties: {
        name: {type: 'string', minLength: 1},
        version: {type: 'string', minLength: 1},
      },
      description:
        'The catalog package the artifact was packed from, as its package.json names it.',
    },
    packedBy: {
      type: 'object',
      additionalProperties: false,
      required: ['tool', 'version'],
      properties: {
        tool: {type: 'string', minLength: 1},
        version: {type: 'string', minLength: 1},
      },
      description: 'The pack tool build that wrote the artifact.',
    },
  },
  $defs: {
    relativePath: {
      type: 'string',
      pattern: RELATIVE_PATH_PATTERN,
      description:
        "A path relative to the artifact's root: no leading slash, no .. segment, no backslash.",
    },
  },
} as const;

export interface ArtifactDescriptor {
  catalogId: string;
  entry: string;
  schema: string;
  hostInterface: string;
  files: Record<string, string>;
  package: {name: string; version: string};
  packedBy: {tool: string; version: string};
}

const ajv = new Ajv2020({allErrors: true, strict: true, allowUnionTypes: true});
const descriptorSchema = ajv.compile(ARTIFACT_DESCRIPTOR_SCHEMA);

/**
 * A descriptor against the schema, then what the schema cannot say: the entry and the schema file
 * are listed among the files.
 */
export function validateArtifactDescriptor(input: unknown): Validation<ArtifactDescriptor> {
  const errors = schemaErrors(descriptorSchema, input);
  if (errors.length > 0) return {ok: false, errors};
  const descriptor = input as ArtifactDescriptor;
  for (const field of ['entry', 'schema'] as const) {
    if (!(descriptor[field] in descriptor.files)) {
      errors.push(`/${field}: ${JSON.stringify(descriptor[field])} is not listed in files`);
    }
  }
  return errors.length === 0 ? {ok: true, value: descriptor} : {ok: false, errors};
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** A file's hash in the descriptor's form, `sha256-<base64>`, by Web Crypto — Node and the browser alike. */
export async function hashArtifactFile(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return `sha256-${toBase64(new Uint8Array(digest))}`;
}

/**
 * An artifact's id (task-11.4 decision 10): its descriptor file's hash, which covers every other
 * file's, spelled URL-safe — `sha256-<base64url>`, unpadded — so it names the artifact in a path.
 */
export async function artifactIdOf(descriptorBytes: Uint8Array): Promise<string> {
  const hash = await hashArtifactFile(descriptorBytes);
  return hash.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The artifact's files against its descriptor: every listed file present with its hash, no file
 * present that is not listed. `files` is every file of the artifact but the descriptor, by path
 * relative to the root. Empty when they agree.
 */
export async function verifyArtifactFiles(
  descriptor: ArtifactDescriptor,
  files: ReadonlyMap<string, Uint8Array>,
): Promise<string[]> {
  const errors: string[] = [];
  for (const [path, expected] of Object.entries(descriptor.files)) {
    const bytes = files.get(path);
    if (bytes === undefined) {
      errors.push(`${path}: listed in the descriptor but missing`);
      continue;
    }
    const actual = await hashArtifactFile(bytes);
    if (actual !== expected)
      errors.push(`${path}: hash is ${actual}, the descriptor says ${expected}`);
  }
  for (const path of files.keys()) {
    if (!(path in descriptor.files))
      errors.push(`${path}: present but not listed in the descriptor`);
  }
  return errors;
}

/**
 * The artifact's catalog schema against its descriptor: an object whose `catalogId` is the
 * descriptor's and whose `components` is an object. Whether it is a catalog document at all is
 * {@link checkCatalogDocument}'s.
 */
export function checkArtifactSchema(descriptor: ArtifactDescriptor, schema: unknown): string[] {
  if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
    return [`${descriptor.schema}: not a JSON object`];
  }
  const errors: string[] = [];
  const {catalogId, components} = schema as Record<string, unknown>;
  if (catalogId !== descriptor.catalogId) {
    errors.push(
      `${descriptor.schema}: catalogId is ${JSON.stringify(catalogId)}, the descriptor says ${JSON.stringify(descriptor.catalogId)}`,
    );
  }
  if (typeof components !== 'object' || components === null || Array.isArray(components)) {
    errors.push(`${descriptor.schema}: components is not an object`);
  }
  return errors;
}

/**
 * Whether a catalog schema is a catalog document for A2UI v1.0 (task-21.10 decision 14): it
 * declares `protocolVersion: "1.0"`, loads through `@a2ui/web_core` at 1.0, each component compiles
 * against the pinned common types, and it validates against the pinned `catalog_definition.json`.
 * Run by Stellify at pack, the marketplace at publish and the registry at install (phase-11
 * decision 13), over the parsed schema file. Empty when it passes.
 */
export function checkCatalogDocument(schema: unknown): string[] {
  return catalogDocumentErrors(schema);
}
