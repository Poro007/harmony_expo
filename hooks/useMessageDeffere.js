import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';

export default function useMessageDeffere(sendToServer) {
    const [isConnected, setIsConnected] = useState(true);
    const [messageQueue, setMessageQueue] = useState([]);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            setIsConnected(state.isConnected);
            if (state.isConnected) {
                flushMessageQueue();
            }
        });

        return () => unsubscribe();
    }, []);

    const queueMessage = (message) => {
        setMessageQueue((prevQueue) => [...prevQueue, message]);
    };

    const flushMessageQueue = async () => {
        while (messageQueue.length > 0) {
            const [message, ...remainingQueue] = messageQueue;
            try {
                await sendToServer(message);
                setMessageQueue(remainingQueue);
            } catch (error) {
                console.error('Failed to send queued message:', error);
                break;
            }
        }
    };

    const sendMessage = async (message) => {
        if (isConnected) {
            try {
                await sendToServer(message);
            } catch (error) {
                console.error('Message send failed, queuing:', error);
                queueMessage(message);
            }
        } else {
            queueMessage(message);
        }
    };

    return { sendMessage };
}