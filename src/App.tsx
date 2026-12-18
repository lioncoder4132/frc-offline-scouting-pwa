import { useMemo, useReducer, useState } from "react";
import { getSchemaId } from "./config/gameConfig";
import {
  DEFAULT_SCHEMA_ID,
  getActiveSchema,
  getAllSchemas,
  loadActiveSchemaId,
  loadCustomSchemas,
  saveActiveSchemaId,
  saveCustomSchemas,
} from "./config/schemaRegistry";
import { ModeSwitchHeader, type AppMode } from "./components/ModeSwitchHeader";
import { SchemaManagerModal } from "./components/SchemaManagerModal";
import { MasterDashboard } from "./components/master/MasterDashboard";
import { ActiveMatchScreen } from "./components/scouter/ActiveMatchScreen";
import { PreMatchScreen } from "./components/scouter/PreMatchScreen";
import { QrSyncScreen } from "./components/scouter/QrSyncScreen";
import {
  createInitialScouterState,
  persistingScouterReducer,
} from "./state/scouterReducer";
import type { GameConfig } from "./types/match";

export function App() {
  const [mode, setMode] = useState<AppMode>("scouter");
  const [customSchemas, setCustomSchemas] = useState<GameConfig[]>(() => loadCustomSchemas());
  const [activeSchemaId, setActiveSchemaId] = useState<string>(() => loadActiveSchemaId());
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);

  const allSchemas = useMemo(() => getAllSchemas(customSchemas), [customSchemas]);
  const activeSchema = useMemo(
    () => getActiveSchema(allSchemas, activeSchemaId),
    [allSchemas, activeSchemaId],
  );

  const [scouterState, dispatchScouter] = useReducer(
    persistingScouterReducer,
    activeSchema,
    createInitialScouterState,
  );

  function handleSelectSchema(schemaId: string): boolean {
    if (scouterState.activeDraft !== null) {
      return false;
    }
    const target = getActiveSchema(allSchemas, schemaId);
    const resolvedId = getSchemaId(target);
    setActiveSchemaId(resolvedId);
    saveActiveSchemaId(resolvedId);
    dispatchScouter({ type: "SWITCH_SCHEMA", config: target });
    return true;
  }

  function handleSaveCustomSchema(schema: GameConfig, previousId?: string) {
    const newId = getSchemaId(schema);
    setCustomSchemas((prev) => {
      const filtered = prev.filter(
        (s) => getSchemaId(s) !== newId && (!previousId || getSchemaId(s) !== previousId),
      );
      const next = [...filtered, { ...schema, isBuiltIn: false }];
      saveCustomSchemas(next);
      return next;
    });
    if (previousId && previousId === activeSchemaId && scouterState.activeDraft === null) {
      setActiveSchemaId(newId);
      saveActiveSchemaId(newId);
      dispatchScouter({ type: "SWITCH_SCHEMA", config: schema });
    }
  }

  function handleDeleteCustomSchema(schemaId: string) {
    setCustomSchemas((prev) => {
      const next = prev.filter((s) => getSchemaId(s) !== schemaId);
      saveCustomSchemas(next);
      return next;
    });
    if (activeSchemaId === schemaId) {
      const fallback = getActiveSchema(getAllSchemas([]), DEFAULT_SCHEMA_ID);
      const fallbackId = getSchemaId(fallback);
      setActiveSchemaId(fallbackId);
      saveActiveSchemaId(fallbackId);
      if (scouterState.activeDraft === null) {
        dispatchScouter({ type: "SWITCH_SCHEMA", config: fallback });
      }
    }
  }

  return (
    <div className="app-shell">
      <ModeSwitchHeader
        mode={mode}
        onChangeMode={setMode}
        hasActiveMatch={scouterState.activeDraft !== null}
        activeSchema={activeSchema}
        onOpenSchemaManager={() => setSchemaModalOpen(true)}
      />

      {mode === "scouter" ? (
        <main className="scouter-main">
          {scouterState.screen === "prematch" && (
            <PreMatchScreen
              state={scouterState}
              dispatch={dispatchScouter}
              allSchemas={allSchemas}
              onSelectSchema={handleSelectSchema}
              onOpenSchemaManager={() => setSchemaModalOpen(true)}
            />
          )}
          {scouterState.screen === "active" && (
            <ActiveMatchScreen state={scouterState} dispatch={dispatchScouter} />
          )}
          {scouterState.screen === "qr" && (
            <QrSyncScreen state={scouterState} dispatch={dispatchScouter} />
          )}
        </main>
      ) : (
        <main className="master-main">
          <MasterDashboard
            activeSchema={activeSchema}
            allSchemas={allSchemas}
            onSwitchSchema={handleSelectSchema}
            onImportCustomSchema={(schema) => handleSaveCustomSchema(schema)}
          />
        </main>
      )}

      <SchemaManagerModal
        isOpen={schemaModalOpen}
        allSchemas={allSchemas}
        activeSchema={activeSchema}
        hasActiveDraft={scouterState.activeDraft !== null}
        onClose={() => setSchemaModalOpen(false)}
        onSelectSchema={handleSelectSchema}
        onSaveCustomSchema={handleSaveCustomSchema}
        onDeleteCustomSchema={handleDeleteCustomSchema}
      />
    </div>
  );
}

export default App;
