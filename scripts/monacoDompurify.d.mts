// Typen zu monacoDompurify.mjs, damit die Tests in TypeScript es benutzen können.

import type { Metafile, Plugin } from 'esbuild';

export const MONACO_DOMPURIFY_NAMESPACE: string;
export const monacoUsesCodiumDompurify: Plugin;
export function codiumDompurifyVersion(): string;
export function compareVersions(a: string, b: string): number;
export function embeddedDompurifyProblem(code: string, codiumVersion: string): string | null;
export function dompurifyVersions(code: string): string[];
export function dompurifyProblems(version: string, files: Array<{ name: string; code: string; inputs: string[]; mustContain?: boolean }>): string[];
export function assertOnlyCodiumDompurify(builds: Array<{ metafile: Metafile; mustContain?: boolean }>): void;
