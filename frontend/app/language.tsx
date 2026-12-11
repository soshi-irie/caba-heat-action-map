"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type Language = "es" | "en";

const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
} | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>("es");

  useEffect(() => {
    document.documentElement.lang = language === "es" ? "es-AR" : "en";
    document.title = language === "es"
      ? "Observatorio de Vulnerabilidad al Calor de Buenos Aires"
      : "Buenos Aires Heat Vulnerability Observatory";
    document.querySelector('meta[name="description"]')?.setAttribute(
      "content",
      language === "es"
        ? "Mapa de datos relacionados con la vulnerabilidad al calor en Buenos Aires."
        : "A map of data related to heat vulnerability in Buenos Aires.",
    );
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("LanguageProvider is missing");
  return context;
}
