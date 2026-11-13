"use client";
import { useSyncExternalStore } from "react";

export type CartItem = {
  key: string;
  productId: string;
  name: string;
  brandName: string;
  sku: string;
  sizeLabel: string;
  widthCm: number;
  lengthCm: number;
  thumb: string;
  usage: "floor" | "wall";
  baseSqm: number;
  wastePercent: number;
  totalSqm: number;
  wasteSqm: number;
  tiles: number;
  boxes: number | null;
  tilesPerBox: number | null;
  sqmPerBox: number | null;
  price: number | null;
  notes: string;
  source: "catalog" | "calculator" | "visualizer" | "designer";
};

export type CartState = { items: CartItem[]; designIds: string[] };

const KEY = "cg_cart_v1";
const EMPTY: CartState = { items: [], designIds: [] };
let state: CartState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...EMPTY, ...JSON.parse(raw) };
  } catch {}
}

function emit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
  listeners.forEach((l) => l());
}

export const cart = {
  get: () => {
    load();
    return state;
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  add(item: Omit<CartItem, "key">) {
    load();
    const key = `${item.productId}:${item.usage}:${Date.now()}`;
    state = { ...state, items: [...state.items, { ...item, key }] };
    emit();
    track("cart_add", item.productId);
  },
  update(key: string, patch: Partial<CartItem>) {
    state = { ...state, items: state.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) };
    emit();
  },
  remove(key: string) {
    state = { ...state, items: state.items.filter((i) => i.key !== key) };
    emit();
  },
  addDesign(id: string) {
    load();
    if (!state.designIds.includes(id)) state = { ...state, designIds: [...state.designIds, id] };
    emit();
  },
  removeDesign(id: string) {
    state = { ...state, designIds: state.designIds.filter((d) => d !== id) };
    emit();
  },
  clear() {
    state = { ...EMPTY };
    emit();
  },
};

export function useCart() {
  return useSyncExternalStore(cart.subscribe, cart.get, () => EMPTY);
}

export function track(type: "view" | "try" | "cart_add", productId?: string) {
  try {
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, productId }),
      keepalive: true,
    });
  } catch {}
}
