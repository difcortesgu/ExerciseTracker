/**
 * B2-5: the module dependency allowlist is data in boundary-policies.js. These tests keep that data
 * honest (every module declared, only known targets, acyclic) and prove that the real lint
 * configuration is built from it. The lint behaviour of declared and undeclared edges is proven in
 * boundaries-modules.test.ts.
 */
import fs from 'node:fs';
import path from 'node:path';

import {
  MODULE_DEPENDENCIES,
  assertModuleDependencies,
  createDependencyPolicies,
} from './boundary-policies';
import { createEslintConfig } from './create-eslint-config';

const REPOSITORY_ROOT = path.join(__dirname, '..', '..');

const moduleFolders = (): readonly string[] =>
  fs
    .readdirSync(path.join(REPOSITORY_ROOT, 'src', 'modules'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

describe('assertModuleDependencies', () => {
  it('accepts an acyclic allowlist of known modules', () => {
    expect(() => assertModuleDependencies({ a: ['b', 'c'], b: ['c'], c: [] })).not.toThrow();
  });

  it('rejects a dependency on a module that is not declared', () => {
    expect(() => assertModuleDependencies({ a: ['ghost'] })).toThrow(
      'Module "a" depends on undeclared module "ghost"',
    );
  });

  it('rejects a module depending on itself', () => {
    expect(() => assertModuleDependencies({ a: ['a'] })).toThrow(
      'Module "a" may not depend on itself',
    );
  });

  it('rejects a cycle and names it', () => {
    expect(() => assertModuleDependencies({ a: ['b'], b: ['c'], c: ['a'] })).toThrow(
      'Module dependency cycle: a → b → c → a',
    );
  });

  it('rejects a module listed twice as a target', () => {
    expect(() => assertModuleDependencies({ a: ['b', 'b'], b: [] })).toThrow(
      'Module "a" lists "b" more than once',
    );
  });
});

describe('createDependencyPolicies', () => {
  it('refuses an invalid allowlist instead of building policies from it', () => {
    expect(() => createDependencyPolicies({ a: ['b'], b: ['a'] })).toThrow(
      'Module dependency cycle',
    );
  });
});

describe('the project module dependency allowlist', () => {
  it('declares every module folder under src/modules, and nothing else', () => {
    expect(Object.keys(MODULE_DEPENDENCIES).sort()).toEqual(moduleFolders());
  });

  it('is valid (known targets, no self edges, acyclic)', () => {
    expect(() => assertModuleDependencies(MODULE_DEPENDENCIES)).not.toThrow();
  });

  it('lets workout consume the routines public API (ADR-005 §1)', () => {
    expect(MODULE_DEPENDENCIES.workout).toContain('routines');
  });

  it('lets history consume workout, exercises and settings, and never the reverse (ADR-007 §2)', () => {
    expect(MODULE_DEPENDENCIES.history).toEqual(['workout', 'exercises', 'settings']);
    expect(MODULE_DEPENDENCIES.workout).not.toContain('history');
    expect(MODULE_DEPENDENCIES.exercises).not.toContain('history');
    expect(MODULE_DEPENDENCIES.settings).not.toContain('history');
  });

  it('is what the real lint configuration enforces', () => {
    const config = createEslintConfig({ rootDir: REPOSITORY_ROOT });
    const enforced = config.flatMap((entry) => {
      const rule = entry.rules?.['boundaries/dependencies'];
      return rule === undefined ? [] : [rule];
    });

    expect(enforced).toEqual([
      ['error', { default: 'disallow', policies: createDependencyPolicies(MODULE_DEPENDENCIES) }],
    ]);
  });
});
