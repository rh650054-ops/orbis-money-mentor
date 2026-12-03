import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./msw-server";

// jsdom has no scrollIntoView (every browser and WebView does). Without this, a screen that scrolls
// a field into view on a timer (MercadoCasca, 320 ms after focus) throws an unhandled error when a
// test outlives that timer — which made mercado-page.test.tsx fail only on slower CI runners.
// A no-op here changes no assertion; a test that checks the call still installs its own vi.fn().
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
