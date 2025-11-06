import { useEffect, useRef } from "react";
import { getEcho } from "./echo";

/**
 * Abonne au channel (string) et écoute une liste d'événements.
 * Log détaillé: subscribe/unsubscribe, success/error de souscription, événements reçus.
 *
 * @param {string|null} channelName  ex: "dm.42" ou "dm.pair.1.5"
 * @param {(payload:any, meta:{event:string, channel:string}) => void} onEvent
 * @param {string[]} events ex: ["MessageEnvoye", ".message.sent"]
 */
export function useChannel(channelName, onEvent, events = [".presence.updated", ".message.sent", ".typing.updated"]) {
    const savedHandler = useRef(onEvent);
    useEffect(() => { savedHandler.current = onEvent; }, [onEvent]);

    useEffect(() => {
        if (!channelName) {
            console.info("[WS] aucun channel (skip)");
            return;
        }

        const echo = getEcho();
        console.info("[WS] subscribe ->", channelName);
        const chan = echo.channel(channelName);

        const handler = (eventName) => (payload) => {
            console.info(`[WS] EVENT '${eventName}' @ ${channelName}:`, payload);
            try { savedHandler.current?.(payload, { event: eventName, channel: channelName }); } catch (e) {
                console.error("[WS] onEvent error:", e);
            }
        };

        // Écoute tous les noms d'événements fournis
        for (const ev of events) {
            console.info("[WS] listen", ev, "on", channelName);
            chan.listen(ev, handler(ev));
        }

        // Essaye d'accrocher les hooks pusher internes pour voir les succès/erreurs de souscription
        try {
            const pusherChan = echo.connector?.pusher?.channel(channelName);
            if (pusherChan?.bind) {
                const onSub = (info) => console.info(`[WS] [${channelName}] subscription_succeeded`, info || "");
                const onErr = (status) => console.error(`[WS] [${channelName}] subscription_error`, status);
                pusherChan.bind("pusher:subscription_succeeded", onSub);
                pusherChan.bind("pusher:subscription_error", onErr);

                return () => {
                    console.info("[WS] unsubscribe <-", channelName);
                    for (const ev of events) {
                        try { chan.stopListening(ev); } catch {}
                    }
                    try { echo.leaveChannel(channelName); } catch {}
                    pusherChan.unbind("pusher:subscription_succeeded", onSub);
                    pusherChan.unbind("pusher:subscription_error", onErr);
                };
            }
        } catch {}

        // Fallback cleanup
        return () => {
            console.info("[WS] unsubscribe <-", channelName);
            for (const ev of events) {
                try { chan.stopListening(ev); } catch {}
            }
            try { echo.leaveChannel(channelName); } catch {}
        };
    }, [channelName, events.join("|")]);
}
