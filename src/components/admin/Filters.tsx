/** GET form for list filters: works without JavaScript and keeps the URL shareable. */
export function Filters({ q, status, options, placeholder }: { q?: string; status?: string; options: [string, string][]; placeholder: string }) {
  return (
    <form className="mb-5 flex flex-col gap-2 sm:flex-row" role="search">
      <label className="sr-only" htmlFor="f-q">Search</label>
      <input id="f-q" name="q" defaultValue={q} placeholder={placeholder} className="input sm:max-w-sm" />
      <label className="sr-only" htmlFor="f-status">Status</label>
      <select id="f-status" name="status" defaultValue={status ?? ""} className="input sm:max-w-[220px]">
        <option value="">All statuses</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className="btn btn-secondary">Filter</button>
    </form>
  );
}
