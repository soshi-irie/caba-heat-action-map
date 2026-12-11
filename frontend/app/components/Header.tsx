"use client";

import { useLanguage } from "../language";

export default function Header() {
  const { language, setLanguage } = useLanguage();
  const es = language === "es";

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b-3 border-b-black bg-white px-4 py-4">
      <h1 className="text-xl font-semibold tracking-tight text-zinc-900 md:text-2xl">
        Buenos Aires Heat Vulnerability Observatory
      </h1>
      <button
        type="button"
        className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        onClick={() => setLanguage(es ? "en" : "es")}
        lang={es ? "en" : "es"}
      >
        {es ? "English" : "Español"}
      </button>
    </header>
  );
}
