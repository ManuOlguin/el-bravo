import { expect, it } from "vitest";
import { hidesLiveBanner } from "./banner-routes";

const hides = (path: string) => hidesLiveBanner(path.split("?")[0], path.includes("?") ? `?${path.split("?")[1]}` : "");

it.each([
  "/routines/r1/live", "/routines/r2/live", "/workout/live", "/workout/w1?just=1",
  "/group/g1/season/s1/delivery", "/group/g1/season/s1/pdf", "/login", "/register", "/forgot-password", "/reset-password", "/groups/join?code=ABC", "/settings/delete-account",
])("en %s no va", (path) => expect(hides(path)).toBe(true));

it.each([
  "/home", "/routines", "/routines/r1", "/routines/import", "/routines/people", "/routines/new", "/routines/r1/edit",
  "/stats", "/groups", "/group/g1", "/group/g1/season/s1", "/profile", "/settings", "/u/x1",
  "/workout/new", "/workout/new?category=c1", "/workout/w1", "/workout/w1/edit",
])("en %s sí va, con o sin barra", (path) => expect(hides(path)).toBe(false));
