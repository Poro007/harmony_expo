import {
    View,
    Text,
    TouchableOpacity,
    TextInput,
    StyleSheet,
    FlatList,
    Alert,
    useColorScheme,
    Modal,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {useEffect, useMemo, useRef, useState, useContext} from 'react';
import {
    createDm,
    createMessage,
    getDmsById,
    getMessageByDmId,
    getOtherUserByDmId,
    getUsers,
    sendTyping,
    updatePresence,
} from '../../data/apiManager';
import {useChannel} from '../../data/useDmChannel';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import {Colors} from '../../constants/theme';
import RNPickerSelect from 'react-native-picker-select';
import { ConnectionContext } from '../context/ConnectionContext';
import {decryptMessage, encryptMessage} from "../../data/useEncryption";

// Configuration des notifications
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
    }),
});

function useSecurePublicKey() {
    const [myPublicKey, setMyPublicKey] = useState(null);

    useEffect(() => {
        let mounted = true;

        (async () => {
            try {
                const pk = await SecureStore.getItemAsync('myPublicKey');
                if (mounted) {
                    setMyPublicKey(pk);
                }
            } catch (e) {
                Alert.alert('Error fetching public key', String(e?.message ?? e));
            }
        })();

        return () => {
            mounted = false;
        };
    }, []);

    return myPublicKey;
}


function useSecureUserId() {
    const [userId, setUserId] = useState(null);

    useEffect(() => {
        let mounted = true;

        (async () => {
            try {
                const id = await SecureStore.getItemAsync('userId');
                if (mounted) {
                    setUserId(id);
                }
            } catch (e) {
                Alert.alert('Error fetching userId', String(e?.message ?? e));
            }
        })();

        return () => {
            mounted = false;
        };
    }, []);

    return userId;
}

function useDmBootstrap(
    currentUserId,
    dmAdded,
    selectedUserId,
    setSelectedUserId,
    setUsers,
    setDmConversations,
    t,
) {
    const toArray = (x) =>
        Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : [];

    useEffect(() => {
        if (!currentUserId) return;

        (async () => {
            try {
                const rawDms = await getDmsById(currentUserId);
                const dms = toArray(rawDms);

                const dataUsers = await getOtherUserByDmId(currentUserId);
                setUsers(toArray(dataUsers));

                const myPublicKey = await SecureStore.getItemAsync('myPublicKey');

                const convs = await Promise.all(
                    dms.map(async (dm) => {
                        const rawMsgs = await getMessageByDmId(dm.id);
                        const msgs = toArray(rawMsgs);

                        const messages = await Promise.all(
                            msgs.map(async (m) => {
                                let decryptedContent = m.contenu;

                                const sameKey =
                                    m.public_key &&
                                    myPublicKey &&
                                    m.public_key.trim() === myPublicKey.trim();

                                const looksEncrypted =
                                    typeof m.contenu === 'string' &&
                                    m.contenu.startsWith('ENC:');

                                if (sameKey && looksEncrypted) {
                                    try {
                                        decryptedContent = await decryptMessage(m.contenu);
                                    } catch (e) {
                                        console.error(
                                            '[decryptMessage bootstrap] fail pour message',
                                            { id: m.id },
                                            e
                                        );
                                        decryptedContent = '[Unable to decrypt message]';
                                    }
                                }

                                return {
                                    id: m.id,
                                    userId: m.user_id,
                                    content: decryptedContent || "[Unable to decrypt message]",
                                    date: m.date,
                                    dm_id: dm.id,
                                };
                            })
                        );

                        return {
                            id: dm.id,
                            userId1: dm.user_id1,
                            userId2: dm.user_id2,
                            dm_id: dm.id,
                            messages,
                        };
                    })
                );


                convs.forEach((c) =>
                    c.messages.sort(
                        (a, b) => new Date(a.date) - new Date(b.date)
                    )
                );
                setDmConversations(convs);

                if (!selectedUserId && convs.length) {
                    const first = convs[0];
                    setSelectedUserId(
                        first.userId1 === currentUserId
                            ? first.userId2
                            : first.userId1
                    );
                }
            } catch (e) {
                Alert.alert(
                    '[BOOT] load error',
                    String(e?.message ?? t('erreur'))
                );
                setDmConversations([]);
            }
        })();
    }, [
        currentUserId,
        dmAdded,
        selectedUserId,
        setSelectedUserId,
        setUsers,
        setDmConversations,
        t,
    ]);
}

function useAllUsers(currentUserId, dmConversations) {
    const [allUsers, setAllUsers] = useState([]);

    useEffect(() => {
        if (!currentUserId) return;

        (async () => {
            try {
                const res = await getUsers();
                const all = res.data;

                const existingDmUserIds = new Set(
                    dmConversations.map((dm) =>
                        dm.userId1 === currentUserId
                            ? dm.userId2
                            : dm.userId1
                    )
                );

                const others = all.filter(
                    (u) =>
                        u.id !== currentUserId &&
                        !existingDmUserIds.has(u.id)
                );

                setAllUsers(others);
            } catch (e) {
                console.error(
                    'Erreur lors du chargement des utilisateurs:',
                    e
                );
            }
        })();
    }, [currentUserId, dmConversations]);

    return allUsers;
}

export default function DmPage() {
    const {t} = useTranslation();

    const [users, setUsers] = useState([]);
    const [dmConversations, setDmConversations] = useState([]);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [selectedUser, setSelectedUser] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [typingUser, setTypingUser] = useState(null);
    const [text, setText] = useState('');
    const [dmAdded, setDmAdded] = useState(false);

    const seenIdsRef = useRef(new Set());
    const listRef = useRef(null);
    const messagesEndRef = useRef(null);
    const listeMessageOffline = useRef([]);

    const userId = useSecureUserId();
    const myPublicKey = useSecurePublicKey()
    const currentUserId = userId ? parseInt(userId, 10) : null;

    const {isConnected} = useContext(ConnectionContext);

    const colorScheme = useColorScheme();
    const themeColors = Colors[colorScheme ?? 'light'];

    useDmBootstrap(
        currentUserId,
        dmAdded,
        selectedUserId,
        setSelectedUserId,
        setUsers,
        setDmConversations,
        t,
        myPublicKey
    );

    const allUsers = useAllUsers(currentUserId, dmConversations);

    useEffect(() => {
        registerForNotifications();
    }, []);

    const handleNotif = async (
        title = 'Nouveau message',
        body = 'Le message recu'
    ) => {
        const userGetNotif = await SecureStore.getItemAsync('userId');

        if (userGetNotif !== 'true') {
            await Notifications.scheduleNotificationAsync({
                content: {title, body},
                trigger: null,
            });
        }
    };

    const getUserById = (id) => users.find((u) => u.id === id);

    const currentDM = useMemo(() => {
        return dmConversations.find(
            (dm) =>
                (dm.userId1 === currentUserId &&
                    dm.userId2 === selectedUserId) ||
                (dm.userId1 === selectedUserId &&
                    dm.userId2 === currentUserId)
        );
    }, [dmConversations, currentUserId, selectedUserId]);

    const getDmId = (userIdParam, otherUserId) => {
        const dm = dmConversations.find(
            (d) =>
                (d.userId1 === userIdParam &&
                    d.userId2 === otherUserId) ||
                (d.userId1 === otherUserId &&
                    d.userId2 === userIdParam)
        );
        return dm?.dm_id ?? null;
    };

    const channelId = getDmId(currentUserId, selectedUserId);
    const channelName = channelId ? 'dm.' + channelId : null;

    // Abonnement au channel
    useChannel(
        channelName,
        async (event) => {
            if (!currentUserId) return;

            const payload = event;

            switch (payload.type) {
                case 'typing': {
                    const fromId = payload.user_id ?? payload.userId;
                    const isTypingFlag = !!payload.isTyping;

                    console.log('[WS typing handler]', {
                        fromId,
                        isTypingFlag,
                    });

                    if (fromId && fromId !== currentUserId) {
                        setTypingUser(isTypingFlag ? fromId : null);
                    }
                    return;
                }

                case 'presence': {
                    const uid = payload.user_id ?? payload.userId;
                    const present = !!payload.estPresent;

                    if (uid && uid !== currentUserId) {
                        setUsers((prev) =>
                            prev.map((u) =>
                                String(u.id) === String(uid)
                                    ? {...u, estOnline: present}
                                    : u
                            )
                        );
                    }
                    console.log('[presence]', payload);
                    return;
                }

                case 'message': {
                    if (!selectedUserId) return;

                    if (payload.public_key !== (window.localStorage.getItem("publicKey"))) {
                        console.warn("Clé publique du message ne correspond pas à la clé locale. Message ignoré.");
                        return;
                    }

                    console.log(payload.public_key)

                    const serverId = payload.id ?? null;
                    if (serverId) seenIdsRef.current.add(serverId);

                    //const dmKey = await getOrCreateDmKey(payload.dm_id);
                    //const decrypted = await decryptMessage(payload.contenu ?? '', dmKey);

                    const newMsg = {
                        id: serverId ?? Date.now(),
                        userId: payload.user_id,
                        content: payload.contenu,
                        date: payload.date,
                        userId1: currentUserId,
                        userId2: selectedUserId,
                        dm_id: payload.dm_id,
                    };

                    setDmConversations((prev) => {
                        const idx = prev.findIndex(
                            (dm) => dm.dm_id === payload.dm_id
                        );
                        if (idx !== -1) {
                            const copy = [...prev];
                            copy[idx] = {
                                ...copy[idx],
                                dm_id:
                                    copy[idx].dm_id ??
                                    newMsg.dm_id,
                                messages: [
                                    ...copy[idx].messages,
                                    newMsg,
                                ],
                            };
                            return copy;
                        }
                        return [
                            ...prev,
                            {
                                id: channelId,
                                userId1: currentUserId,
                                userId2: selectedUserId,
                                messages: [newMsg],
                            },
                        ];
                    });
                    return;
                }

                default:
                    console.warn(
                        '[WS] event sans type connu',
                        payload
                    );
                    return;
            }
        },
        ['.message.sent', '.presence.updated', '.typing.updated']
    );

    // Envoie message du client
    const sendMessage = async (msgText) => {
        if (!msgText.trim() || !selectedUserId) return;


        const dmId = getDmId(currentUserId, selectedUserId);
        if (!dmId) {
            console.warn('[sendMessage] Aucun dmId pour ce pair');
            return;
        }

        const myPublicKey = await SecureStore.getItemAsync("myPublicKey");
        //const dmKey = await getOrCreateDmKey(dmId);
        //const encrypted = await encryptMessage(msgText, dmKey);

        if (isConnected) {
            console.log('online dmid:', dmId);

            await createMessage({
                dm_id: dmId,
                salon_id: null,
                user_id: currentUserId,
                contenu: msgText,
                channel_id: channelId,
                publicKey: myPublicKey
            });
            console.info('[Client] message créé');

            setText('');
            setTimeout(
                () =>
                    listRef.current?.scrollToEnd({animated: true}),
                100
            );
        } else {
            Alert.alert(t('connexionPerdue'));

            const offlineMessage = {
                dm_id: dmId,
                content: msgText,
            };
            listeMessageOffline.current.push(offlineMessage);

            setText('');
        }
    };

    const userDms = dmConversations
        .map((dm) => {
            const otherId =
                dm.userId1 === currentUserId
                    ? dm.userId2
                    : dm.userId1;
            const otherUser = users.find((u) => u.id === otherId);
            return {
                ...dm,
                otherUser,
                messages: dm.messages || [],
                lastMessage: (dm.messages || []).at(-1),
            };
        })
        .filter((dm) => dm.otherUser);

    const currentDMView = currentDM || {messages: []};

    const popUpSelectUsername = () => setShowModal(true);

    const handleCreateDm = async () => {
        if (!selectedUser) {
            Alert.alert(
                t('erreur'),
                t('selectionnerUtilisateur')
            );
            return;
        }

        const alreadyExists = dmConversations.some(
            (dm) =>
                (dm.userId1 === currentUserId &&
                    dm.userId2 === selectedUser) ||
                (dm.userId1 === selectedUser &&
                    dm.userId2 === currentUserId)
        );

        if (alreadyExists) {
            Alert.alert(t('dmExisteDeja'));
            setShowModal(false);
            return;
        }

        try {
            const response = await createDm({
                user_id1: currentUserId,
                user_id2: selectedUser,
            });
            const newDm = response.data;

            setDmConversations((prev) => [
                ...prev,
                {
                    ...newDm,
                    messages: [],
                },
            ]);

            setSelectedUserId(selectedUser);
            setShowModal(false);
            Alert.alert(t('succes'), t('dmCree'));

            setDmAdded((prev) => !prev);
        } catch (e) {
            console.error(e);
            Alert.alert(
                t('erreur'),
                e?.message || t('errCreationDm')
            );
        }
    };

    const envoieMessageOffline = async () => {
        console.log('{Envoi des messages offline...}');
        if (listeMessageOffline.current.length === 0) return;
        Alert.alert(t('connexionRecup'));

        while (listeMessageOffline.current.length > 0) {
            const message = listeMessageOffline.current.shift();

            //const dmKey = await getOrCreateDmKey(message.dm_id);

            //const encrypted = await encryptMessage(message.content, dmKey);

            try {
                await createMessage({
                    dm_id: message.dm_id,
                    salon_id: null,
                    user_id: currentUserId,
                    contenu: message,
                    channel_id: channelId,
                    publicKey: "abcdefghijklmnopqrst"
                });

                console.info(
                    '[Offline] Message sent:',
                    message.content
                );
            } catch (error) {
                console.error(
                    "Erreur lors de l'envoi du message offline:",
                    error
                );
            }
        }
    };

    useEffect(() => {
        if (isConnected) {
            envoieMessageOffline();
        }
    }, [isConnected]);

    useEffect(() => {
        if (!currentUserId || !channelName) return;

        const payloadOn = {
            id: Date.now(),
            user_id: currentUserId,
            estPresent: true,
            channel: channelName,
        };

        updatePresence(currentUserId, payloadOn);

        return () => {
            const payloadOff = {
                ...payloadOn,
                id: Date.now() + 1,
                estPresent: false,
            };

            updatePresence(currentUserId, payloadOff);
        };
    }, [currentUserId, channelName]);

    const typingTimeoutRef = useRef(null);
    const [isTyping, setIsTyping] = useState(false);

    function notifyTyping(isTypingFlag) {
        if (!channelId || !channelName) return;
        const payload = {
            channel: channelName,
            user_id: currentUserId,
            isTyping: isTypingFlag,
        };
        sendTyping(channelId, payload).catch((err) =>
            console.warn('[typing] send failed', err)
        );
    }

    return (
        <SafeAreaView
            style={{flex: 1, backgroundColor: themeColors.background}}
        >
            <View
                style={[
                    styles.container,
                    {backgroundColor: themeColors.background},
                ]}
            >
                <View
                    style={[
                        styles.sidebar,
                        {backgroundColor: themeColors.background},
                    ]}
                >
                    <Text style={{color: themeColors.text}}>
                        {t('contacts')}
                    </Text>

                    <FlatList
                        data={userDms}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={({item}) => (
                            <TouchableOpacity
                                onPress={() =>
                                    setSelectedUserId(item.otherUser.id)
                                }
                            >
                                <View>
                                    <Text>
                                        <View
                                            style={[
                                                styles.statusDot,
                                                {
                                                    backgroundColor:
                                                        item.otherUser
                                                            .estOnline
                                                            ? 'green'
                                                            : 'gray',
                                                },
                                            ]}
                                        />
                                        <Text
                                            style={[
                                                styles.contactName,
                                                {color: themeColors.text},
                                            ]}
                                        >
                                            {' '}
                                            {item.otherUser.name}
                                        </Text>
                                    </Text>

                                    <Text style={styles.lastMessage}>
                                        {item.lastMessage
                                            ? item.lastMessage.content
                                            : 'Aucun message'}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        )}
                    />

                    <TouchableOpacity
                        style={styles.addButton}
                        onPress={popUpSelectUsername}
                    >
                        <Text style={{color: 'white'}}>
                            {t('ajouter')}
                        </Text>
                    </TouchableOpacity>

                    <Modal
                        visible={showModal}
                        transparent
                        animationType="slide"
                    >
                        <View style={styles.modalOverlay}>
                            <View style={styles.modalContainer}>
                                <Text style={styles.modalTitle}>
                                    {t('selectionnerUtilisateur')}
                                </Text>

                                <RNPickerSelect
                                    onValueChange={(value) =>
                                        setSelectedUser(value)
                                    }
                                    items={allUsers.map((u) => ({
                                        label: u.name,
                                        value: u.id,
                                    }))}
                                    placeholder={{
                                        label: t('choisirUtilisateur'),
                                        value: null,
                                    }}
                                    style={pickerSelectStyles}
                                    value={selectedUser}
                                />

                                <View style={styles.modalActions}>
                                    <TouchableOpacity
                                        onPress={() => setShowModal(false)}
                                    >
                                        <Text style={{marginRight: 15}}>
                                            {t('annuler')}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={handleCreateDm}
                                    >
                                        <Text
                                            style={{
                                                fontWeight: 'bold',
                                            }}
                                        >
                                            {t('confirmer')}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </Modal>
                </View>

                {/* Main Chat */}
                <View style={styles.main}>
                    <View style={styles.header}>
                        <Text
                            style={[
                                styles.contactName,
                                {color: themeColors.text},
                            ]}
                        >
                            {getUserById(selectedUserId)?.name}{' '}
                            {getUserById(selectedUserId)?.estOnline
                                ? '🟢'
                                : '⚪'}
                        </Text>
                    </View>

                    <View style={styles.messages} ref={messagesEndRef}>
                        <FlatList
                            ref={listRef}
                            data={currentDMView.messages}
                            keyExtractor={(item) =>
                                item.id.toString()
                            }
                            renderItem={({item}) => (
                                <View
                                    key={item.id}
                                    style={[
                                        styles.messageContainer,
                                        {
                                            justifyContent:
                                                item.userId ===
                                                currentUserId
                                                    ? 'flex-end'
                                                    : 'flex-start',
                                        },
                                    ]}
                                >
                                    <View
                                        style={styles.messageBubble}
                                    >
                                        <Text
                                            style={[
                                                styles.contactName,
                                                {
                                                    color:
                                                    themeColors.text,
                                                },
                                            ]}
                                        >
                                            {item.content}
                                        </Text>
                                        <Text
                                            style={[
                                                styles.messageDate,
                                                {
                                                    color:
                                                    themeColors.text,
                                                },
                                            ]}
                                        >
                                            {item.date
                                                ? new Date(
                                                    item.date
                                                ).toLocaleTimeString(
                                                    [],
                                                    {
                                                        hour: '2-digit',
                                                        minute:
                                                            '2-digit',
                                                    }
                                                )
                                                : ''}
                                        </Text>
                                    </View>
                                </View>
                            )}
                            onContentSizeChange={() =>
                                listRef.current?.scrollToEnd({
                                    animated: true,
                                })
                            }
                        />

                        {typingUser &&
                            String(typingUser) ===
                            String(selectedUserId) && (
                                <Text
                                    style={[
                                        styles.typingIndicator,
                                        {
                                            color:
                                            themeColors.text,
                                        },
                                    ]}
                                >
                                    {getUserById(typingUser)?.name}{' '}
                                    {t('enTraitDeTaper')}
                                </Text>
                            )}
                    </View>

                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.textInput}
                            value={text}
                            onChangeText={(e) => {
                                const newText = e;
                                setText(newText);

                                const nowTyping =
                                    newText.trim().length > 0;

                                if (nowTyping && !isTyping) {
                                    setIsTyping(true);
                                    notifyTyping(true);
                                }

                                if (!nowTyping && isTyping) {
                                    setIsTyping(false);
                                    notifyTyping(false);
                                }

                                if (typingTimeoutRef.current) {
                                    clearTimeout(
                                        typingTimeoutRef.current
                                    );
                                }
                                if (nowTyping) {
                                    typingTimeoutRef.current =
                                        setTimeout(() => {
                                            setIsTyping(false);
                                            notifyTyping(false);
                                        }, 3000);
                                }
                            }}
                            onSubmitEditing={() => {
                                sendMessage(text);
                                setIsTyping(false);
                                notifyTyping(false);
                            }}
                            placeholder={t('écrireMessage')}
                        />
                        <TouchableOpacity
                            style={styles.sendButton}
                            onPress={() => sendMessage(text)}
                        >
                            <Text>{t('envoyer')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </SafeAreaView>
    );
}

async function registerForNotifications() {
    if (!Device.isDevice) {
        Alert.alert(
            'Les notifications nécessitent un appareil physique!'
        );
        return;
    }
    const {status: existingStatus} =
        await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
        const {status} =
            await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }
    if (finalStatus !== 'granted') {
        Alert.alert('Permission refusée pour les notifications !');
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
    },
    sidebar: {
        width: 150,
        borderRightWidth: 1,
        borderRightColor: '#ccc',
        padding: 16,
    },
    sidebarTitle: {
        fontSize: 20,
        marginBottom: 16,
    },
    contactName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: 'white',
    },
    dmItem: {
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    selectedDmItem: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 4,
    },
    statusDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 10,
    },
    lastMessage: {
        marginBottom: 10,
        fontSize: 12,
        color: 'gray',
    },
    main: {
        flex: 1,
        flexDirection: 'column',
    },
    header: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#ccc',
    },
    messages: {
        flex: 1,
        padding: 16,
    },
    messageContainer: {
        marginBottom: 8,
        flexDirection: 'row',
    },
    messageBubble: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 16,
        maxWidth: '60%',
    },
    messageDate: {
        fontSize: 10,
        color: 'gray',
        textAlign: 'right',
        marginTop: 4,
    },
    typingIndicator: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        color: 'gray',
    },
    inputContainer: {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: '#ccc',
        padding: 8,
        alignItems: 'center',
    },
    textInput: {
        flex: 1,
        borderWidth: 1,
        borderColor: '#ccc',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 6,
        color: 'white',
    },
    sendButton: {
        marginLeft: 8,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#e0e0e0',
        borderRadius: 6,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalContainer: {
        backgroundColor: 'white',
        padding: 20,
        borderRadius: 10,
        width: 300,
    },
    modalTitle: {
        fontSize: 18,
        marginBottom: 10,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    addButton: {
        marginTop: 10,
        padding: 10,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        alignItems: 'center',
    },
});

const pickerSelectStyles = StyleSheet.create({
    inputIOS: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 10,
        marginBottom: 15,
        fontSize: 16,
        color: '#000',
    },
    inputAndroid: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 10,
        marginBottom: 15,
        fontSize: 16,
        color: '#000',
    },
});