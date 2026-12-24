// @ts-check
/**
 * Architecture as data: element types and the dependency policies between them
 * (docs/ENGINEERING_STANDARDS.md §1, ADR-001). Default is "disallow"; every allowed edge is listed.
 *
 * Inward-only rule:   presentation ──► application ──► domain   ◄── infrastructure
 * Composition root:   only src/core/di may import infrastructure from outside infrastructure.
 * Module boundaries:  other modules are reachable only through `src/modules/<name>/index.ts`,
 *                     and only along an edge declared in MODULE_DEPENDENCIES (B2-5).
 */

/**
 * Module dependency allowlist (ADR-001 §3, B2-5): `from: [to, …]` means the application,
 * infrastructure and presentation layers of `from` (and their tests) may import the public
 * `index.ts` of each `to`. Module domains never import other modules (ADR-001 §2). Every module
 * folder must be listed; the graph must be acyclic. A new edge is an architecture decision: add it
 * here with its reason and it shows up in review.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const MODULE_DEPENDENCIES = Object.freeze({
  backup: [],
  body: [],
  exercises: [],
  // Sprint 4 (ADR-007 §2): history stores, lists and edits the sessions workout produces.
  // - workout: the `SessionRecord` and set-log types, and the S3-10 set-log validation
  //   (`validateSetLogValues`, `loggedFieldsOf`) reused by `UpdateSetLog` (one rule, DoD 4);
  //   workout never imports history (that would close a cycle): it declares the ports
  //   `SessionRecorder` / `LastSessionLookup` and the composition root binds them to history's
  //   `RecordSession` / `FindLastSessionLogs` (Dependency Inversion);
  // - exercises: names and tracked metrics of the logged exercises (`GetExerciseReferences`);
  // - settings: unit preferences for showing and editing weights and distances in the session
  //   detail (same edge as workout → settings).
  history: ['workout', 'exercises', 'settings'],
  // Exercise references for readiness, step creation and names; the ExercisePicker (ADR-005 §5).
  // Unit preferences for target entry and display (ADR-005 §7).
  routines: ['exercises', 'settings'],
  // The offline images section and the data credits of the exercise library (Sprint 1).
  settings: ['exercises'],
  stats: [],
  updates: [],
  // Sprint 3, declared up front so the interfaces can be designed against it:
  // - routines: the workout plan use case and the step list types (ADR-005 §1-2);
  // - exercises: names (player, voice cues) and tracked metrics (which fields a set log asks for),
  //   read through `GetExerciseReferences` like routines does;
  // - settings: unit preferences for weight/distance entry and display while logging (ADR-005 §7);
  //   Sprint 4: the effective Lock-screen cues state (`GetLockScreenCues`, ADR-007 §5).
  workout: ['routines', 'exercises', 'settings'],
});

const SAME_MODULE = { module: '{{ from.element.captured.module }}' };

/** @param {string} type @param {Record<string, string>} [captured] */
const element = (type, captured) => ({ element: captured ? { type, captured } : { type } });

/** @param {string} type */
const sameModule = (type) => element(type, SAME_MODULE);

/** The public API of any module: the index.ts directly under src/modules/<name>/. */
const MODULE_PUBLIC_API = { element: { type: 'module', fileInternalPath: 'index.ts' } };

/** The public API of the listed modules only. @param {readonly string[]} modules */
const publicApiOf = (modules) => ({
  element: { type: 'module', fileInternalPath: 'index.ts', captured: { module: [...modules] } },
});

/** Module layers that may use other modules; a module's domain may not (ADR-001 §2). */
const CROSS_MODULE_LAYERS = ['module-application', 'module-infrastructure', 'module-presentation'];

const SHARED_DOMAIN = element('shared-domain');
const SHARED_APPLICATION = element('shared-application');
const SHARED_INFRASTRUCTURE = element('shared-infrastructure');
const SHARED_UI = element('shared-ui');
const CORE_DI = element('core-di');
const CORE_BOOTSTRAP = element('core-bootstrap');
const CORE_PRESENTATION = element('core-presentation');
const TEST_SUPPORT = element('test-support');

/**
 * Layer folders are listed before `module`, so a file inside a layer is classified by its layer
 * and only files directly under src/modules/<name>/ (the index.ts) are of type `module`.
 */
const elementDescriptors = [
  { type: 'shared-domain', pattern: 'src/shared/domain', partialMatch: false },
  { type: 'shared-application', pattern: 'src/shared/application', partialMatch: false },
  { type: 'shared-infrastructure', pattern: 'src/shared/infrastructure', partialMatch: false },
  { type: 'shared-ui', pattern: 'src/shared/ui', partialMatch: false },
  ...['domain', 'application', 'infrastructure', 'presentation'].map((layer) => ({
    type: `module-${layer}`,
    pattern: `src/modules/*/${layer}`,
    capture: ['module'],
    partialMatch: false,
  })),
  { type: 'module', pattern: 'src/modules/*', capture: ['module'], partialMatch: false },
  { type: 'core-di', pattern: 'src/core/di', partialMatch: false },
  { type: 'core-bootstrap', pattern: 'src/core/bootstrap', partialMatch: false },
  { type: 'core-presentation', pattern: 'src/core/presentation', partialMatch: false },
  { type: 'app', pattern: 'app', partialMatch: false },
  { type: 'test-support', pattern: 'test', partialMatch: false },
];

const fileDescriptors = [{ pattern: '**/*.test.{ts,tsx}', category: 'test' }];

/**
 * @param {object} from selector of the importing element
 * @param {object[]} to selectors of the elements it may import
 */
const allow = (from, to) => ({ from, allow: { to } });

const ALL_SOURCE_ELEMENTS = [
  SHARED_DOMAIN,
  SHARED_APPLICATION,
  SHARED_INFRASTRUCTURE,
  SHARED_UI,
  element('module-domain'),
  element('module-application'),
  element('module-infrastructure'),
  element('module-presentation'),
  element('module'),
  CORE_DI,
  CORE_BOOTSTRAP,
  CORE_PRESENTATION,
];

const layerPolicies = [
  // Shared kernel
  allow(SHARED_DOMAIN, [SHARED_DOMAIN]),
  allow(SHARED_APPLICATION, [SHARED_DOMAIN, SHARED_APPLICATION]),
  allow(SHARED_INFRASTRUCTURE, [SHARED_DOMAIN, SHARED_APPLICATION, SHARED_INFRASTRUCTURE]),
  allow(SHARED_UI, [SHARED_UI]),

  // Feature modules: own layers only (other modules: see moduleDependencyPolicies)
  allow(element('module-domain'), [SHARED_DOMAIN, sameModule('module-domain')]),
  allow(element('module-application'), [
    SHARED_DOMAIN,
    SHARED_APPLICATION,
    sameModule('module-domain'),
    sameModule('module-application'),
  ]),
  allow(element('module-infrastructure'), [
    SHARED_DOMAIN,
    SHARED_APPLICATION,
    SHARED_INFRASTRUCTURE,
    sameModule('module-domain'),
    sameModule('module-application'),
    sameModule('module-infrastructure'),
  ]),
  allow(element('module-presentation'), [
    SHARED_DOMAIN,
    SHARED_APPLICATION,
    SHARED_UI,
    CORE_PRESENTATION,
    sameModule('module-domain'),
    sameModule('module-application'),
    sameModule('module-presentation'),
  ]),
  // A module's index.ts re-exports its own domain, application and presentation, never infrastructure.
  allow(MODULE_PUBLIC_API, [
    sameModule('module-domain'),
    sameModule('module-application'),
    sameModule('module-presentation'),
  ]),

  // Core: composition root, bootstrap sequence, React binding
  allow(CORE_DI, [
    SHARED_DOMAIN,
    SHARED_APPLICATION,
    SHARED_INFRASTRUCTURE,
    element('module-domain'),
    element('module-application'),
    element('module-infrastructure'),
    MODULE_PUBLIC_API,
    CORE_DI,
    CORE_BOOTSTRAP,
  ]),
  allow(CORE_BOOTSTRAP, [SHARED_DOMAIN, SHARED_APPLICATION, MODULE_PUBLIC_API, CORE_BOOTSTRAP]),
  allow(CORE_PRESENTATION, [
    SHARED_DOMAIN,
    SHARED_APPLICATION,
    SHARED_UI,
    CORE_BOOTSTRAP,
    CORE_PRESENTATION,
  ]),
  // The React binding needs the container *types* only, never the production wiring.
  { from: CORE_PRESENTATION, allow: { to: [CORE_DI] }, dependency: { kind: 'type' } },

  // expo-router routes: thin wiring of screens and the production container
  allow(element('app'), [MODULE_PUBLIC_API, CORE_PRESENTATION, CORE_DI, SHARED_UI, element('app')]),

  // Test support (fakes, builders, contracts) may use any production code, never the reverse.
  allow(TEST_SUPPORT, [...ALL_SOURCE_ELEMENTS, TEST_SUPPORT]),
  // Test files keep their layer's rules and may additionally use test support and build containers.
  allow({ file: { categories: 'test' } }, [TEST_SUPPORT, CORE_DI, CORE_PRESENTATION]),
];

/**
 * Validates an allowlist: every target is a declared module, no module depends on itself or lists
 * a target twice, and the graph is acyclic (a declared cycle would only be caught later, file by
 * file, by `import/no-cycle`). Throws so a broken allowlist fails lint and its tests at once.
 *
 * @param {Readonly<Record<string, readonly string[]>>} moduleDependencies
 */
function assertModuleDependencies(moduleDependencies) {
  const declared = new Set(Object.keys(moduleDependencies));
  for (const [from, targets] of Object.entries(moduleDependencies)) {
    for (const [index, to] of targets.entries()) {
      if (to === from) throw new Error(`Module "${from}" may not depend on itself`);
      if (!declared.has(to))
        throw new Error(`Module "${from}" depends on undeclared module "${to}"`);
      if (targets.indexOf(to) !== index) {
        throw new Error(`Module "${from}" lists "${to}" more than once`);
      }
    }
  }
  const cycle = findCycle(moduleDependencies);
  if (cycle) throw new Error(`Module dependency cycle: ${cycle.join(' → ')}`);
}

/**
 * Depth-first search over the declared edges; returns the first cycle found as a closed path.
 *
 * @param {Readonly<Record<string, readonly string[]>>} moduleDependencies
 * @returns {string[] | undefined}
 */
function findCycle(moduleDependencies) {
  /** @type {Set<string>} */
  const finished = new Set();
  /** @param {string} module @param {readonly string[]} trail @returns {string[] | undefined} */
  const visit = (module, trail) => {
    if (trail.includes(module)) return [...trail.slice(trail.indexOf(module)), module];
    if (finished.has(module)) return undefined;
    for (const to of moduleDependencies[module] ?? []) {
      const cycle = visit(to, [...trail, module]);
      if (cycle) return cycle;
    }
    finished.add(module);
    return undefined;
  };
  for (const module of Object.keys(moduleDependencies)) {
    const cycle = visit(module, []);
    if (cycle) return cycle;
  }
  return undefined;
}

/**
 * One policy per module with declared dependencies: its non-domain layers may import exactly the
 * public API of the modules it lists.
 *
 * @param {Readonly<Record<string, readonly string[]>>} moduleDependencies
 */
const moduleDependencyPolicies = (moduleDependencies) =>
  Object.entries(moduleDependencies)
    .filter(([, targets]) => targets.length > 0)
    .map(([from, targets]) =>
      allow({ element: { type: CROSS_MODULE_LAYERS, captured: { module: from } } }, [
        publicApiOf(targets),
      ]),
    );

/**
 * All dependency policies of the architecture, with the given module allowlist (the project's own
 * MODULE_DEPENDENCIES in eslint.config.js; a fixture allowlist in the rule tests).
 *
 * @param {Readonly<Record<string, readonly string[]>>} moduleDependencies
 */
function createDependencyPolicies(moduleDependencies) {
  assertModuleDependencies(moduleDependencies);
  return [...layerPolicies, ...moduleDependencyPolicies(moduleDependencies)];
}

module.exports = {
  elementDescriptors,
  fileDescriptors,
  MODULE_DEPENDENCIES,
  assertModuleDependencies,
  createDependencyPolicies,
};
