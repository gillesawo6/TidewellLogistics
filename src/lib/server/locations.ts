import "server-only";
import { City, Country, State } from "country-state-city";

export type CountryOpt = { code: string; name: string; phone: string; flag: string; lat: number; lng: number };
export type CityOpt = { name: string; region: string; lat: number; lng: number };

/** Strip accents and punctuation so "Yaounde", "yaoundé" and "YAOUNDÉ" all match. */
export const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Common alternative spellings → dataset spelling.
const ALIASES: Record<string, Record<string, string>> = {
  CM: { yaounde: "Yaoundé", limbe: "Limbe", victoria: "Limbe", buea: "Buea" },
  CI: { abidjan: "Abidjan" },
  CD: { kinshasa: "Kinshasa", leopoldville: "Kinshasa" },
  IN: { bombay: "Mumbai", madras: "Chennai", calcutta: "Kolkata" },
};

let countries: CountryOpt[] | null = null;
export function listCountries(): CountryOpt[] {
  if (countries) return countries;
  countries = Country.getAllCountries()
    .map((c) => ({ code: c.isoCode, name: c.name, phone: c.phonecode.replace(/^\+/, ""), flag: c.flag, lat: Number(c.latitude), lng: Number(c.longitude) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return countries;
}
export const getCountry = (code: string) => listCountries().find((c) => c.code === code.toUpperCase()) ?? null;

const cityCache = new Map<string, (CityOpt & { key: string })[]>();
function citiesOf(code: string) {
  const cc = code.toUpperCase();
  let list = cityCache.get(cc);
  if (list) return list;
  const states = new Map((State.getStatesOfCountry(cc) ?? []).map((s) => [s.isoCode, s.name]));
  const seen = new Set<string>();
  list = (City.getCitiesOfCountry(cc) ?? [])
    .map((c) => ({ name: c.name, region: states.get(c.stateCode) ?? "", lat: Number(c.latitude), lng: Number(c.longitude), key: norm(c.name) }))
    .filter((c) => {
      const k = `${c.key}|${c.region}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  cityCache.set(cc, list);
  if (cityCache.size > 60) cityCache.delete(cityCache.keys().next().value!);
  return list;
}

export function searchCities(code: string, q: string, limit = 50): { total: number; results: CityOpt[] } {
  const all = citiesOf(code);
  const nq = norm(q);
  if (!nq) return { total: all.length, results: all.slice(0, limit).map(strip) };
  const alias = ALIASES[code.toUpperCase()]?.[nq];
  const scored = all
    .map((c) => {
      let score = -1;
      if (alias && c.name === alias) score = 0;
      else if (c.key === nq) score = 1;
      else if (c.key.startsWith(nq)) score = 2;
      else if (c.key.split(" ").some((w) => w.startsWith(nq))) score = 3;
      else if (c.key.includes(nq)) score = 4;
      else if (norm(c.region).startsWith(nq)) score = 5;
      return { c, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || a.c.name.length - b.c.name.length || a.c.name.localeCompare(b.c.name));
  return { total: scored.length, results: scored.slice(0, limit).map((x) => strip(x.c)) };
}

/** Validates a country/city pair against the dataset. Returns the canonical record or null. */
export function resolveCity(code: string, name: string): CityOpt | null {
  const n = norm(name);
  const hit = citiesOf(code).find((c) => c.key === n);
  return hit ? strip(hit) : null;
}

const strip = ({ name, region, lat, lng }: CityOpt) => ({ name, region, lat, lng });
