export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-6 py-16 text-ink">
      <section aria-labelledby="welcome-title" className="w-full max-w-2xl rounded-2xl border border-divider bg-surface p-8 shadow-sm sm:p-12">
        <p className="mb-5 text-xs font-semibold uppercase tracking-widest text-primary">Retail workspace</p>
        <h1 id="welcome-title" className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">Retail POS &amp; Inventory</h1>
        <p className="mt-5 text-base leading-relaxed text-ink-muted">Manage sales, stock and shop operations in one place.</p>
        <div className="mt-8 border-t border-divider pt-6">
          <p className="text-sm font-medium text-ink">Your workspace is taking shape.</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">This is the first phase of the web application. Business management features will arrive in future updates.</p>
        </div>
      </section>
    </main>
  )
}


