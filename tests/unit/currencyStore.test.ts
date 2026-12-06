import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useCurrencyStore } from "~/stores/currency";
import { useCookieConsent } from "~/composables/useCookieConsent";
import { CurrencyCode } from "~/constants/currencies";

describe("useCurrencyStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.localStorage.clear();
  });

  it("defaults to BRL", () => {
    const store = useCurrencyStore();
    expect(store.selectedCurrency).toBe(CurrencyCode.BRL);
  });

  it("defaults rates to the fallback rates", () => {
    const store = useCurrencyStore();
    expect(store.rates[CurrencyCode.BRL]).toBe(1);
    expect(store.rates[CurrencyCode.USD]).toBeGreaterThan(0);
  });

  it("changes the selected currency via setCurrency", () => {
    const store = useCurrencyStore();
    store.setCurrency(CurrencyCode.USD);
    expect(store.selectedCurrency).toBe(CurrencyCode.USD);
  });

  it("converts an amount using the current rate", () => {
    const store = useCurrencyStore();
    store.setRates({
      [CurrencyCode.BRL]: 1,
      [CurrencyCode.USD]: 0.2,
      [CurrencyCode.EUR]: 0.17,
      [CurrencyCode.GBP]: 0.14,
    });
    store.setCurrency(CurrencyCode.USD);
    expect(store.convert(100)).toBeCloseTo(20);
  });

  it("converts using a rate of 1 when currency is BRL", () => {
    const store = useCurrencyStore();
    expect(store.convert(50)).toBe(50);
  });

  it("updates isLoadingRates via setLoadingRates", () => {
    const store = useCurrencyStore();
    expect(store.isLoadingRates).toBe(false);
    store.setLoadingRates(true);
    expect(store.isLoadingRates).toBe(true);
  });

  it("only remembers the currency when functionality cookies are allowed", () => {
    const consent = useCookieConsent();

    consent.rejectNonEssential();
    useCurrencyStore().setCurrency(CurrencyCode.EUR);
    expect(window.localStorage.getItem("poupa-ai:selected-currency")).toBeNull();

    consent.acceptAll();
    useCurrencyStore().setCurrency(CurrencyCode.EUR);
    expect(window.localStorage.getItem("poupa-ai:selected-currency")).toBe(CurrencyCode.EUR);
  });

  it("erases the remembered currency when consent is withdrawn", () => {
    const consent = useCookieConsent();
    consent.acceptAll();
    useCurrencyStore().setCurrency(CurrencyCode.USD);

    consent.savePreferences({ analytics: true, functionality: false });
    expect(window.localStorage.getItem("poupa-ai:selected-currency")).toBeNull();
  });
});
