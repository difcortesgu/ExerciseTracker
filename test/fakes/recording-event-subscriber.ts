import type { SessionEvent } from '@modules/workout/application/session/session-events';
import type {
  DeliveryContext,
  WorkoutEventSubscriber,
} from '@modules/workout/application/cues/workout-event-bus';
import type { CueOutputError } from '@modules/workout/application/workout-errors';
import { err, ok, type Result } from '@shared/domain/result';

import { cueOutputFailure } from './cue-output-failure';

export interface Delivery {
  readonly subscriber: string;
  readonly event: SessionEvent;
  readonly context: DeliveryContext;
}

type Behaviour = 'record' | 'fail' | 'throw';

/**
 * A `WorkoutEventSubscriber` that records what it received (S3-11, S3-12). Several instances can
 * share one `deliveries` log to assert the delivery order across subscribers. `failing()` answers
 * an `err`, `throwing()` throws, so the error-isolating Decorator can be tested.
 */
export class RecordingEventSubscriber implements WorkoutEventSubscriber {
  private behaviour: Behaviour = 'record';

  constructor(
    readonly name = 'RecordingSubscriber',
    private readonly log: Delivery[] = [],
  ) {}

  get deliveries(): readonly Delivery[] {
    return this.log;
  }

  get eventTypes(): readonly SessionEvent['type'][] {
    return this.log
      .filter((delivery) => delivery.subscriber === this.name)
      .map((delivery) => delivery.event.type);
  }

  failing(): this {
    this.behaviour = 'fail';
    return this;
  }

  throwing(): this {
    this.behaviour = 'throw';
    return this;
  }

  handle(event: SessionEvent, context: DeliveryContext): Promise<Result<void, CueOutputError>> {
    this.log.push({ subscriber: this.name, event, context });
    if (this.behaviour === 'throw') throw new Error(`${this.name} exploded`);
    return Promise.resolve(
      this.behaviour === 'fail' ? err(cueOutputFailure('audio')) : ok(undefined),
    );
  }
}
