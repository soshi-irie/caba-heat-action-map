"use client";

import dynamic from "next/dynamic";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import { useMapState } from "./hooks/useMapState";
import { LanguageProvider, useLanguage } from "./language";

const Map = dynamic(() => import("./components/Map"), {
  ssr: false,
  loading: MapLoading,
});

export default function Page() {
  return (
    <LanguageProvider>
      <MapPage />
    </LanguageProvider>
  );
}

function MapLoading() {
  const { language } = useLanguage();
  return (
    <p className="p-4">
      {language === "es" ? "Cargando el mapa..." : "Loading map..."}
    </p>
  );
}

function MapPage() {
  const state = useMapState();

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <Header />
      <main className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <Sidebar state={state} />
        <div className="min-h-64 min-w-0 flex-1">
          <Map
            selectedDatasets={state.availableDatasets}
            colorLayer={state.colorLayer}
            datasets={state.mapDatasets}
            radioLayer={state.radioLayer}
          />
        </div>
      </main>
    </div>
  );
}
