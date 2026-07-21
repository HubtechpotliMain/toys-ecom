import { Injectable } from '@nestjs/common';
import { OpsRepository } from '../ops.repository';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES } from '../ops.constants';

@Injectable()
export class IncidentEngineService {
  constructor(private readonly repo: OpsRepository) {}

  list(opts?: Parameters<OpsRepository['listIncidents']>[0]) {
    return this.repo.listIncidents(opts);
  }

  open() {
    return this.repo.openIncidents();
  }

  async create(input: {
    title: string;
    severity?: string;
    service?: string;
    environment?: string;
    metadata?: Record<string, unknown>;
  }) {
    const severity = INCIDENT_SEVERITIES.includes(input.severity as never)
      ? input.severity!
      : 'medium';
    const [row] = await this.repo.createIncident({ ...input, severity });
    return row;
  }

  async acknowledge(id: string) {
    const [existing] = await this.repo.getIncident(id);
    const timeline = [
      ...((existing?.timeline as Array<Record<string, unknown>>) ?? []),
      { at: new Date().toISOString(), event: 'acknowledged' },
    ];
    const [row] = await this.repo.updateIncident(id, {
      status: 'acknowledged',
      acknowledgedAt: new Date(),
      timeline,
    });
    return row;
  }

  async resolve(id: string, input: { rootCause?: string; postMortem?: string } = {}) {
    const [existing] = await this.repo.getIncident(id);
    const timeline = [
      ...((existing?.timeline as Array<Record<string, unknown>>) ?? []),
      { at: new Date().toISOString(), event: 'resolved' },
    ];
    const [row] = await this.repo.updateIncident(id, {
      status: input.postMortem ? 'post_mortem' : 'resolved',
      resolvedAt: new Date(),
      rootCause: input.rootCause,
      postMortem: input.postMortem,
      timeline,
    });
    return row;
  }

  statuses() {
    return INCIDENT_STATUSES;
  }
}
