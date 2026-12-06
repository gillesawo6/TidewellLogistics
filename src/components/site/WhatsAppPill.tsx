import { waLink } from "@/lib/site";

/** Floating WhatsApp contact. Renders only when an admin has set a number (Admin → Content → WhatsApp). */
export function WhatsAppPill({ number, message, enabled }: { number: string; message: string; enabled: boolean }) {
  if (!enabled || !number.replace(/\D/g, "")) return null;
  return (
    <a
      href={waLink(number, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp (opens WhatsApp)"
      className="group fixed bottom-[max(16px,env(safe-area-inset-bottom))] right-4 z-40 inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white/80 py-2 pl-2 pr-4 text-[0.93rem] font-semibold text-ink shadow-[0_0_0_1px_rgb(14_23_38/0.08),0_12px_32px_-12px_rgb(14_23_38/0.4)] backdrop-blur-xl backdrop-saturate-150 transition-transform duration-200 ease-[var(--ease-out)] [animation:rise_700ms_var(--ease-out)_1.2s_both] hover:-translate-y-0.5 active:scale-[0.97] sm:right-6"
    >
      <span className="relative grid size-9 place-items-center rounded-full bg-[#25D366] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]">
        <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
          <path
            fill="#fff"
            d="M16.04 3C9.06 3 3.4 8.66 3.4 15.63c0 2.23.58 4.4 1.69 6.32L3.3 28.5l6.73-1.76a12.6 12.6 0 0 0 6.01 1.53h.01c6.97 0 12.64-5.66 12.64-12.63 0-3.38-1.32-6.55-3.71-8.94A12.55 12.55 0 0 0 16.04 3Zm0 23.13h-.01a10.5 10.5 0 0 1-5.35-1.47l-.38-.23-3.99 1.05 1.07-3.89-.25-.4a10.45 10.45 0 0 1-1.6-5.56c0-5.8 4.72-10.51 10.52-10.51 2.81 0 5.45 1.1 7.43 3.08a10.44 10.44 0 0 1 3.08 7.44c0 5.8-4.72 10.5-10.52 10.5Zm5.77-7.87c-.32-.16-1.87-.92-2.16-1.03-.29-.1-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.33-.49-2.54-1.57a9.5 9.5 0 0 1-1.76-2.19c-.18-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.18.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.71-.97-2.34-.26-.62-.52-.53-.71-.54h-.61c-.21 0-.55.08-.84.4-.29.32-1.1 1.08-1.1 2.62 0 1.55 1.13 3.04 1.29 3.25.16.21 2.22 3.39 5.38 4.75.75.32 1.34.52 1.8.66.75.24 1.44.21 1.98.13.6-.09 1.87-.77 2.13-1.5.26-.74.26-1.37.18-1.5-.08-.13-.29-.21-.61-.37Z"
          />
        </svg>
        <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-white bg-[#25D366]" />
      </span>
      <span className="hidden sm:inline">Chat with us</span>
    </a>
  );
}
