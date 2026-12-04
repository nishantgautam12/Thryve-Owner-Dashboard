import { randomUUID } from "node:crypto";

export type RealtimeEventName =
  | "queue:state"
  | "queue:updated"
  | "visit:created"
  | "visit:assigned"
  | "visit:reassigned"
  | "visit:skipped"
  | "service:started"
  | "service:updated"
  | "service:completed"
  | "barber:availability"
  | "waiting:estimate"
  | "monitor:state";

export interface DomainEvent {
  eventId: string;
  name: RealtimeEventName;
  salonId: string;
  occurredAt: string;
  payload: Record<string, unknown>;
  visibility: "PRIVATE" | "PUBLIC_MONITOR" | "VISIT_TRACKING";
  visitId?: string;
  barberProfileId?: string;
}

export interface EventPublisher {
  publish(event: DomainEvent): void;
}

export function createDomainEvent(
  input: Omit<DomainEvent, "eventId" | "occurredAt">,
): DomainEvent {
  return {
    ...input,
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
  };
}

export class EventBus implements EventPublisher {
  private sink: ((event: DomainEvent) => void) | undefined;

  attach(sink: (event: DomainEvent) => void): void {
    this.sink = sink;
  }

  publish(event: DomainEvent): void {
    this.sink?.(event);
  }
}

export const silentEventPublisher: EventPublisher = { publish: () => undefined };
