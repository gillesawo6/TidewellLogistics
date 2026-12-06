"use client";

import { useCallback, useEffect, useState } from "react";
import { Combobox, type Option } from "./Combobox";
import type { Place } from "@/lib/domain";

type Country = { code: string; name: string; phone: string; flag: string; lat: number; lng: number };
type City = { name: string; region: string; lat: number; lng: number };

let countriesPromise: Promise<Country[]> | null = null;
export function fetchCountries() {
  countriesPromise ??= fetch("/api/locations/countries")
    .then((r) => {
      if (!r.ok) throw new Error("countries");
      return r.json();
    })
    .catch((e) => {
      countriesPromise = null;
      throw e;
    });
  return countriesPromise;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Cascading country → city selection. Picking a country loads only its cities; changing the
 * country clears the city, so an invalid pair can't be submitted. Unknown towns can be typed in.
 */
export function LocationFields({
  legend, value, onChange, errors,
}: {
  legend: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  errors?: { country?: string; city?: string };
}) {
  const [country, setCountry] = useState<Option<Country> | null>(null);
  const [city, setCity] = useState<Option<City | null> | null>(null);

  // Rehydrate from an existing value (e.g. going back a step).
  useEffect(() => {
    if (!value || country) return;
    fetchCountries().then((all) => {
      const c = all.find((x) => x.code === value.countryCode);
      if (c) setCountry({ key: c.code, label: c.name, prefix: c.flag, detail: `+${c.phone}`, value: c });
      if (value.city) setCity({ key: value.city, label: value.city, value: value.manual ? null : { name: value.city, region: "", lat: value.lat ?? 0, lng: value.lng ?? 0 } });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadCountries = useCallback(async (q: string) => {
    const all = await fetchCountries();
    const nq = norm(q.trim());
    const list = nq
      ? all
          .filter((c) => norm(c.name).includes(nq) || c.code.toLowerCase() === nq || c.phone === nq.replace(/^\+/, ""))
          .sort((a, b) => Number(!norm(a.name).startsWith(nq)) - Number(!norm(b.name).startsWith(nq)))
      : all;
    return { options: list.map((c) => ({ key: c.code, label: c.name, prefix: c.flag, detail: `+${c.phone}`, value: c })) };
  }, []);

  const countryCode = country?.value.code;
  const loadCities = useCallback(
    async (q: string) => {
      if (!countryCode) return { options: [] };
      const r = await fetch(`/api/locations/cities?country=${countryCode}&q=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error("cities");
      const j = (await r.json()) as { total: number; results: City[] };
      return {
        total: j.total,
        options: j.results.map((c) => ({ key: `${c.name}|${c.region}`, label: c.name, detail: c.region || undefined, value: c as City | null })),
      };
    },
    [countryCode],
  );

  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="t-eyebrow mb-3 sm:col-span-2">{legend}</legend>
      <Combobox<Country>
        label="Country"
        required
        value={country}
        placeholder="Search countries"
        error={errors?.country}
        load={loadCountries}
        onChange={(o) => {
          setCountry(o);
          setCity(null);
          onChange(o ? { countryCode: o.value.code, countryName: o.value.name, city: "", lat: null, lng: null } : null);
        }}
      />
      <Combobox<City | null>
        label="City"
        required
        disabled={!country}
        value={city}
        placeholder={country ? `Search cities in ${country.label}` : "Choose a country first"}
        hint={country ? "Can't find it? Type the name and choose “Use as typed”." : undefined}
        error={errors?.city}
        load={loadCities}
        emptyText="No city by that name in our list."
        allowCustom={(q) => ({ key: `manual:${q}`, label: q, value: null })}
        onChange={(o) => {
          setCity(o);
          if (!country) return;
          onChange({
            countryCode: country.value.code,
            countryName: country.value.name,
            city: o?.label ?? "",
            lat: o?.value?.lat ?? null,
            lng: o?.value?.lng ?? null,
            manual: o ? o.value === null : undefined,
          });
        }}
      />
    </fieldset>
  );
}
