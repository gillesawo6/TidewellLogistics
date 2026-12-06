"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="wrap flex min-h-[70svh] flex-col justify-center py-24">
      <p className="t-eyebrow">Something went wrong</p>
      <h1 className="t-h2 mt-4 max-w-[20ch]">We couldn&rsquo;t load this page.</h1>
      <p className="t-lead mt-4 max-w-xl">It&rsquo;s on our side. Try again; if it keeps happening, contact us and tell us what you were doing.</p>
      <button className="btn btn-primary mt-8 w-fit" onClick={reset}>Try again</button>
    </section>
  );
}
