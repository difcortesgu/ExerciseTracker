/**
 * Jest setup for the drag-and-drop stack (Sprint 2, ADR-005 §T8), loaded by the `app` project's
 * `setupFiles` in jest.config.js. Screens that render the reorderable list then run like any other
 * component test. Proven by `test/toolchain/drag-and-drop-modules.test.tsx`.
 *
 * - Gesture Handler's native module is replaced by the mocks its maintainers ship (`jestSetup`).
 * - Reanimated 4 and Worklets run their JS (web) implementation in Jest, selected by
 *   `react-native-reanimated/jest/resolver` (jest.config.js).
 * - Because Worklets is the web implementation in Jest, Gesture Handler must use its matching web
 *   binding too: the native one asks Worklets for the UI runtime, which only exists on a device and
 *   throws asynchronously after the test file finished. The web binding is a no-op.
 */
import 'react-native-gesture-handler/jestSetup';

jest.mock(
  'react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings',
  () =>
    jest.requireActual(
      'react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings.web',
    ),
);
