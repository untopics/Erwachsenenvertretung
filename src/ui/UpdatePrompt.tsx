import { useRegisterSW } from "virtual:pwa-register/react";

// New app versions are offered on the next open; the user confirms.
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div className="update">
      Neue Version verfügbar.{" "}
      <button className="link" onClick={() => void updateServiceWorker(true)}>
        Jetzt laden
      </button>
    </div>
  );
}
