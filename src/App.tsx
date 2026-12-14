import { useReducer, useState } from "react";
import { ModeSwitchHeader, type AppMode } from "./components/ModeSwitchHeader";
import { MasterDashboard } from "./components/master/MasterDashboard";
import { ActiveMatchScreen } from "./components/scouter/ActiveMatchScreen";
import { PreMatchScreen } from "./components/scouter/PreMatchScreen";
import { QrSyncScreen } from "./components/scouter/QrSyncScreen";
import {
  createInitialScouterState,
  persistingScouterReducer,
} from "./state/scouterReducer";

export function App() {
  const [mode, setMode] = useState<AppMode>("scouter");
  const [scouterState, dispatchScouter] = useReducer(
    persistingScouterReducer,
    undefined,
    createInitialScouterState,
  );

  return (
    <div className="app-shell">
      <ModeSwitchHeader
        mode={mode}
        onChangeMode={setMode}
        hasActiveMatch={scouterState.activeDraft !== null}
      />

      {mode === "scouter" ? (
        <main className="scouter-main">
          {scouterState.screen === "prematch" && (
            <PreMatchScreen state={scouterState} dispatch={dispatchScouter} />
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
          <MasterDashboard />
        </main>
      )}
    </div>
  );
}

export default App;
