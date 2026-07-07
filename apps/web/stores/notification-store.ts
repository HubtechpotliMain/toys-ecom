import { create } from 'zustand';

interface NotificationUIState {
  isOpen: boolean;
  openNotifications: () => void;
  closeNotifications: () => void;
  toggleNotifications: () => void;
}

export const useNotificationUI = create<NotificationUIState>((set) => ({
  isOpen: false,
  openNotifications: () => set({ isOpen: true }),
  closeNotifications: () => set({ isOpen: false }),
  toggleNotifications: () => set((s) => ({ isOpen: !s.isOpen })),
}));
