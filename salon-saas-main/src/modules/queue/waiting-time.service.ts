import { AppError } from "../../common/errors/app-error.js";
import type { VisitDocument } from "../visits/visit.model.js";
import type { BarberAvailability } from "../barbers/barber-profile.model.js";

export interface WorkloadBarber {
  id: string;
  availability: BarberAvailability;
  activeVisit?: Pick<VisitDocument, "status" | "services" | "startedAt"> | null;
}

export interface WaitingQueueItem {
  id: string;
  queuePriority: number;
  queueSequence: number;
  requestedBarberProfileId?: string;
  services: Array<{ durationSnapshot: number }>;
}

export interface WaitingEstimate {
  minMinutes: number;
  maxMinutes: number;
  projectedCompletionAt: Date;
}

export interface WaitingTimeConfiguration {
  uncertaintyRatio: number;
  minimumUncertaintyMinutes: number;
}

const DEFAULT_CONFIGURATION: WaitingTimeConfiguration = {
  uncertaintyRatio: 0.2,
  minimumUncertaintyMinutes: 3,
};

export class WaitingTimeService {
  constructor(private readonly configuration = DEFAULT_CONFIGURATION) {}

  estimate(
    barbers: WorkloadBarber[],
    waiting: WaitingQueueItem[],
    candidate: Omit<WaitingQueueItem, "id">,
    now = new Date(),
  ): WaitingEstimate {
    const workloads = new Map<string, number>();
    for (const barber of barbers) {
      if (barber.availability === "OFFLINE") continue;
      const active = barber.activeVisit;
      let remaining = 0;
      if (active) {
        const total = active.services.reduce((sum, service) => sum + service.durationSnapshot, 0);
        const elapsed = active.status === "IN_PROGRESS" && active.startedAt
          ? Math.max(0, (now.getTime() - active.startedAt.getTime()) / 60_000)
          : 0;
        remaining = Math.max(0, total - elapsed);
      }
      workloads.set(barber.id, remaining);
    }

    if (workloads.size === 0) {
      throw new AppError(409, "NO_BARBER_AVAILABLE", "No active barber can accept queue entries");
    }

    const orderedQueue = [...waiting, { ...candidate, id: "__candidate__" }]
      .sort((left, right) =>
        left.queuePriority - right.queuePriority ||
        left.queueSequence - right.queueSequence ||
        left.id.localeCompare(right.id),
      );
    let candidateWait: number | undefined;

    for (const item of orderedQueue) {
      const target = item.requestedBarberProfileId
        ? workloads.has(item.requestedBarberProfileId) ? item.requestedBarberProfileId : undefined
        : leastLoaded(workloads);
      if (!target) {
        if (item.id === "__candidate__") {
          throw new AppError(409, "REQUESTED_BARBER_UNAVAILABLE", "The requested barber cannot accept new visits");
        }
        continue;
      }
      const currentLoad = workloads.get(target) ?? 0;
      if (item.id === "__candidate__") candidateWait = currentLoad;
      workloads.set(target, currentLoad + serviceMinutes(item.services));
    }

    const wait = candidateWait ?? 0;
    const uncertainty = Math.max(
      this.configuration.minimumUncertaintyMinutes,
      Math.ceil(wait * this.configuration.uncertaintyRatio),
    );
    const minMinutes = Math.max(0, Math.floor(wait - uncertainty));
    const maxMinutes = Math.ceil(wait + uncertainty);
    const duration = serviceMinutes(candidate.services);
    return {
      minMinutes,
      maxMinutes,
      projectedCompletionAt: new Date(now.getTime() + (maxMinutes + duration) * 60_000),
    };
  }
}

function leastLoaded(workloads: Map<string, number>): string | undefined {
  return [...workloads.entries()]
    .sort(([leftId, leftLoad], [rightId, rightLoad]) => leftLoad - rightLoad || leftId.localeCompare(rightId))[0]?.[0];
}

function serviceMinutes(services: Array<{ durationSnapshot: number }>): number {
  return services.reduce((sum, service) => sum + service.durationSnapshot, 0);
}
