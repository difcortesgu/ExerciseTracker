/**
 * Import this **first** in tests that render the routine editor through `expo-router/testing-library`.
 *
 * The router's testing library replaces Reanimated with Reanimated's own Jest mock, whose
 * `useAnimatedRef` returns a plain `{ current }` object. The real hook returns a **function** ref
 * with `.current`, and the editor's reorderable list (react-native-reorderable-list, ADR-005 §10)
 * calls it as a function, so the list cannot render on the mock. The router registers its mock in a
 * way an earlier `jest.mock` cannot override (inside a `try`, followed by an immediate `require`),
 * so this module runs the router's Jest mocks itself and then gives the mock a function ref with
 * the real contract. Reported to the architect: it belongs in the shared Jest setup (test/setup).
 */
import 'expo-router/build/testing-library/mocks';

import { useState } from 'react';

interface FunctionRef<T> {
  (instance: T | null): null;
  current: T | null;
}

function createFunctionRef<T>(): FunctionRef<T> {
  const functionRef: FunctionRef<T> = Object.assign(
    (instance: T | null) => {
      if (instance !== null) functionRef.current = instance;
      return null;
    },
    { current: null },
  );
  return functionRef;
}

/** Reanimated's `useAnimatedRef` contract in its JS implementation: a stable function ref. */
function useFunctionAnimatedRef<T>(): FunctionRef<T> {
  const [functionRef] = useState(createFunctionRef<T>);
  return functionRef;
}

const reanimatedMock: { useAnimatedRef: unknown } = jest.requireMock('react-native-reanimated');
reanimatedMock.useAnimatedRef = useFunctionAnimatedRef;
