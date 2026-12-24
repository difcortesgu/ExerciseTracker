import { notificationFailed } from './notification-scheduler';

describe('notificationFailed (S4-12)', () => {
  it('names the operation and describes the native cause', () => {
    expect(notificationFailed('schedule', new Error('no channel'))).toEqual({
      code: 'shared.notificationFailed',
      message: 'The lock-screen notifications could not be updated.',
      details: { operation: 'schedule', cause: 'no channel' },
    });
  });
});
