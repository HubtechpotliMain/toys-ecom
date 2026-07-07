export interface GovernanceContext {
  adminUserId: string;
  ipAddress?: string;
  userAgent?: string;
  override?: boolean;
}

export const WORKFLOW_TRANSITIONS: Record<string, string[]> = {
  draft: ['pending_approval'],
  changes_requested: ['pending_approval'],
  pending_approval: ['approved', 'changes_requested', 'draft'],
  approved: ['published', 'scheduled'],
  scheduled: ['published', 'approved'],
  published: ['archived', 'approved'],
  archived: ['draft'],
};
