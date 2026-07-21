import { Injectable, Optional } from '@nestjs/common';
import { SegmentEngineService } from '../../marketing/engines/segment-engine.service';
import type { CmsPageBlock } from '../cms.constants';

export interface PersonalizationContext {
  /** Active marketing segment slugs for the visitor */
  segmentSlugs?: string[];
  /** Device hint for visibility */
  device?: 'desktop' | 'tablet' | 'mobile';
}

@Injectable()
export class PersonalizationEngineService {
  constructor(@Optional() private readonly segments?: SegmentEngineService) {}

  /** Filter blocks by segment targeting + device visibility */
  filterBlocks(blocks: CmsPageBlock[], ctx: PersonalizationContext = {}): CmsPageBlock[] {
    const visitorSegments = new Set(ctx.segmentSlugs ?? []);
    const device = ctx.device ?? 'desktop';

    return blocks
      .filter((b) => this.isVisible(b, visitorSegments, device))
      .map((b) => ({
        ...b,
        children: b.children?.length ? this.filterBlocks(b.children, ctx) : b.children,
      }));
  }

  private isVisible(
    block: CmsPageBlock,
    visitorSegments: Set<string>,
    device: 'desktop' | 'tablet' | 'mobile',
  ) {
    const vis = block.visibility;
    if (vis?.[device] === false) return false;

    const required = vis?.segmentSlugs?.filter(Boolean) ?? [];
    if (!required.length) return true;
    // Show if visitor matches ANY targeted segment
    return required.some((s) => visitorSegments.has(s));
  }

  async listSegmentOptions() {
    if (!this.segments) return [];
    const rows = await this.segments.listActive();
    return rows.map((s) => ({ id: s.id, name: s.name, slug: s.slug }));
  }
}
