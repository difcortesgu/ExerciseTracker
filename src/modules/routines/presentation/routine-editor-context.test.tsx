import { renderHook } from '@testing-library/react-native';

import { useEditorRowContext } from './routine-editor-context';

describe('useEditorRowContext', () => {
  it('throws a programmer error when a row is rendered outside the routine editor', async () => {
    const silenceReactErrorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(renderHook(() => useEditorRowContext())).rejects.toThrow(
      /inside the routine editor/,
    );

    silenceReactErrorLog.mockRestore();
  });
});
