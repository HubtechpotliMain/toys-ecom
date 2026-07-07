import { describe, expect, it } from 'vitest';

function countUnread(notifications: Array<{ isRead: boolean }>) {
  return notifications.filter((n) => !n.isRead).length;
}

describe('notification unread count', () => {
  it('counts only unread items', () => {
    expect(
      countUnread([
        { isRead: false },
        { isRead: true },
        { isRead: false },
      ]),
    ).toBe(2);
  });
});
