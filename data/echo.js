import Echo from "laravel-echo";
import Pusher from "pusher-js";

if (typeof window !== "undefined") {
    window.Pusher = Pusher;
}

let _echo = null;

export function getEcho() {
    if (_echo) return _echo;

    const cfg = {
        broadcaster: "reverb",
        key: "5hn8pzgk7g3dll93enmk",
        wsHost: "definitelynotharmony.dev",
        wsPort: 8080,
        wssPort: 8080,        // si ta page est en HTTPS, mets 443 et forceTLS: true
        forceTLS: false,      // si ta page est en HTTPS, mets true
        enabledTransports: ["ws", "wss"],
    };

    console.info("[WS] Echo init ->", cfg);

    const echo = new Echo(cfg);
    _echo = echo;

    if (typeof window !== "undefined") {
        window.__echo = echo;
    }

    const conn = echo?.connector?.pusher?.connection;
    conn?.bind("state_change", (st) =>
        console.info("[WS] state:", st.previous, "→", st.current)
    );
    conn?.bind("connected", () => {
        const id = echo?.connector?.pusher?.connection?.socket_id;
        console.info("[WS] connected (socket_id:", id, ")");
    });
    conn?.bind("disconnected", () => console.warn("[WS] disconnected"));
    conn?.bind("error", (err) => console.error("[WS] error:", err));
    conn?.bind("unavailable", () => console.error("[WS] unavailable"));
    conn?.bind("failed", () => console.error("[WS] failed"));

    return echo;
}
