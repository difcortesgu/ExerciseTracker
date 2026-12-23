/**
 * Lets every pending promise chain settle (one macrotask turn), e.g. the session's chained event
 * deliveries to fake cue outputs. No timers are faked or advanced.
 */
export const flushPromises = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });
