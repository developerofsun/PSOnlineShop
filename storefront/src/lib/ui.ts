'use client';

import { create } from 'zustand';
import type { ProductListItem } from './types';

/** Transient UI state shared between distant components (not persisted). */
type UiState = {
  cartOpen: boolean;
  locationOpen: boolean;
  searchOpen: boolean;
  assistantOpen: boolean;
  /** Product shown in the quick-view modal over the page; null = closed. */
  quickView: ProductListItem | null;
  setCartOpen: (open: boolean) => void;
  setLocationOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setAssistantOpen: (open: boolean) => void;
  setQuickView: (product: ProductListItem | null) => void;
};

export const useUi = create<UiState>()((set) => ({
  cartOpen: false,
  locationOpen: false,
  searchOpen: false,
  assistantOpen: false,
  quickView: null,
  setCartOpen: (cartOpen) => set({ cartOpen }),
  setLocationOpen: (locationOpen) => set({ locationOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  setQuickView: (quickView) => set({ quickView }),
}));
