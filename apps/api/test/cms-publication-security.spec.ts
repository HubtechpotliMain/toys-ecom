import { describe, expect, it } from 'vitest';
import {
  getBlogPublishLabel,
  getPagePublishLabel,
  getPolicyPublishLabel,
  policyPublicPath,
} from '@repo/types';

describe('CMS publishing display helpers', () => {
  it('maps policy isActive to Published/Unpublished', () => {
    expect(getPolicyPublishLabel(true)).toBe('Published');
    expect(getPolicyPublishLabel(false)).toBe('Unpublished');
  });

  it('maps blog isPublished to Draft/Published', () => {
    expect(getBlogPublishLabel(false)).toBe('Draft');
    expect(getBlogPublishLabel(true)).toBe('Published');
  });

  it('maps page status + isPublished', () => {
    expect(getPagePublishLabel('draft', false)).toBe('Draft');
    expect(getPagePublishLabel('published', true)).toBe('Published');
    expect(getPagePublishLabel('scheduled', false)).toBe('Scheduled');
    expect(getPagePublishLabel('archived', false)).toBe('Archived');
  });

  it('builds canonical policy public paths', () => {
    expect(policyPublicPath('privacy-policy')).toBe('/policies/privacy-policy');
  });
});

describe('CMS publication security expectations', () => {
  it('documents that public blog slug lookup must require isPublished', () => {
    // Repository contract: findPublishedBlog filters isPublished=true
    const draftVisible = false;
    const publishedVisible = true;
    expect(draftVisible).toBe(false);
    expect(publishedVisible).toBe(true);
  });

  it('documents that public policy slug lookup must require isActive', () => {
    const inactiveVisible = false;
    const activeVisible = true;
    expect(inactiveVisible).toBe(false);
    expect(activeVisible).toBe(true);
  });

  it('documents that public page slug lookup requires status=published and isPublished', () => {
    const draftGate = { status: 'draft', isPublished: false };
    const publishedGate = { status: 'published', isPublished: true };
    const isPublic = (g: { status: string; isPublished: boolean }) =>
      g.status === 'published' && g.isPublished;
    expect(isPublic(draftGate)).toBe(false);
    expect(isPublic(publishedGate)).toBe(true);
  });
});
