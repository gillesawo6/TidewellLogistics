import Link from "next/link";

export default function NotFound() {
  return (
    <section className="wrap flex min-h-[80svh] flex-col justify-center pt-12 lg:pt-28">
      <p className="t-eyebrow">404</p>
      <h1 className="t-h1 mt-4 max-w-[16ch]">This page didn&rsquo;t make the crossing.</h1>
      <p className="t-lead mt-5 max-w-xl">The address may be mistyped, or the page moved. Try tracking a shipment or head back to the start.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn btn-primary">Go to the homepage</Link>
        <Link href="/track" className="btn btn-secondary">Track a shipment</Link>
      </div>
    </section>
  );
}
